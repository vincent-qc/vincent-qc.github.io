import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { readFileSync, writeFileSync } from 'node:fs'
import { course } from './env.mjs'
import { bridgeAsphalt } from './tiles.mjs'
import { maxSpeed, handling } from './physics.mjs'
import { random } from '../ski/env.mjs'
import {
  pairedRace,
  rollout,
  timePenalty,
  wallPenalty,
  grassPenalty,
  centerPenalty,
  steeringPenalty,
} from './rollout.mjs'

const bridgeWidth = Number((2 * bridgeAsphalt).toFixed(3))
const file = (name) => new URL('./' + name + '.json', import.meta.url)
const save = (name, value) => writeFileSync(file(name), JSON.stringify(value, null, 2) + '\n')
const read = (name) => JSON.parse(readFileSync(file(name)))
// A target above the limiter lets the policy use full throttle up to the cap.
const cruiseTarget = 20
const initial = [cruiseTarget, 7, 0, 0.03, 16, 1, 0.16, 2, 0.05, 0.3, 0.08]
// After the bridge weights, learn steering gain and corner speed as a
// function of lock, and the fraction of current wheel angle to retain.
const traffic = [
  5.8, 4.2, 0.26, 0.59, 0.75, 2.5, 1.75, 0.14, 0.05, 3.4, 8, 0.62, 5.2, 0.6, 12, 2.7, 0, 0.1, 0.12,
]
const sigma = [
  2, 0.75, 0.32, 0.062, 3, 0.26, 0.04, 0.32, 0.035, 0.085, 0.09, 1.5, 0.6, 0.06, 0.045, 0.5, 0.6,
  0.4, 0.04, 0.045, 0.6, 1.4, 0.055, 1, 0.4, 1.4, 0.36, 0.28, 0.16, 0.08,
]
const low = [
  19, 3.6, -0.4, 0, 5, 0.55, 0.025, 0.85, -0.05, 0.06, 0.04, 4, 2.6, 0.21, 0.52, 0.1, 1, 1.45,
  0.075, 0.025, 1, 4, 0.49, 2, 0, 8, 1.65, -0.7, -0.35, 0,
]
const high = [
  cruiseTarget,
  9,
  1,
  0.35,
  29,
  2,
  0.25,
  3,
  0.18,
  0.7,
  0.65,
  10,
  5,
  0.32,
  0.71,
  6,
  5,
  4,
  0.2,
  0.095,
  5,
  11,
  0.74,
  9,
  2,
  14,
  3.4,
  1,
  0.7,
  0.45,
]
const average = (list, fn) => list.reduce((sum, x) => sum + fn(x), 0) / list.length
function summarize(runs) {
  const out = {}
  for (const k of Object.keys(runs[0])) out[k] = average(runs, (r) => r[k])
  out.seconds = runs.filter((r) => r.finish).length
    ? average(
        runs.filter((r) => r.finish),
        (r) => r.time,
      )
    : null
  out.n = runs.length
  return out
}
if (!isMainThread) {
  const maps = new Map()
  parentPort.on('message', ({ w, games }) => {
    const runs = games.map(({ seed, seat, others, paired }) => {
      if (!maps.has(seed)) maps.set(seed, course(seed))
      if (paired) return pairedRace(maps.get(seed), w.weights, w.setup)
      const field = others.map((o) => o ?? w)
      field.splice(seat, 0, w)
      return rollout(maps.get(seed), field, seat)
    })
    parentPort.postMessage(runs)
  })
} else {
  const workers = Array.from({ length: 5 }, () => new Worker(new URL(import.meta.url)))
  async function evaluate(weights, games) {
    const results = weights.map(() => [])
    const jobs = []
    for (const [i, w] of weights.entries())
      for (let j = 0; j < games.length; j += 3) jobs.push({ i, w, j, games: games.slice(j, j + 3) })
    let index = 0
    await Promise.all(
      workers.map(async (worker) => {
        while (index < jobs.length) {
          const { i, w, j, games } = jobs[index++]
          const rows = await new Promise((resolve) => {
            worker.once('message', resolve)
            worker.postMessage({ w, games })
          })
          for (const [k, r] of rows.entries()) results[i][j + k] = r
        }
      }),
    )
    return results.map(summarize)
  }
  let rand = random(842992)
  function games(first, n, count, league = []) {
    return Array.from({ length: n }, (_, i) => {
      const field = count
      const others = Array.from(
        { length: field - 1 },
        () => league[Math.floor(rand() * league.length)],
      )
      return { seed: first + i, seat: i % field, others }
    })
  }
  const outcomes = ['blueInsideBlueWin', 'blueInsideRedWin', 'redInsideBlueWin', 'redInsideRedWin']
  const bias = (r) => Math.max(...outcomes.map((key) => Math.abs(r[key] - 0.25)))
  const pairedGames = (seeds) => seeds.map((seed) => ({ seed, paired: true }))
  const range = (first, count) => Array.from({ length: count }, (_, i) => first + i)

  // Match the preview's uniform map seeds and retain the natural
  // frequency of repeated layouts.
  function sampleSeeds(seed, count) {
    const draw = random(seed)
    return Array.from({ length: count }, () => Math.floor(draw() * 1e7))
  }

  // Compare fixed limits on the same maps with the same policy. Report
  // the recommendation without silently changing physics or checkpoints.
  async function calibrate(weights) {
    const candidates = [
      [handling.blueSpeed, handling.redSpeed, handling.redSteer],
      [15, 16, 0.47],
      [15.5, 20, 0.42],
      [15.5, 17, 0.42],
      [15.5, 16.5, 0.42],
      [15, 16, 0.42],
      [15, 16, 0.425],
      [15, 16, 0.43],
      [15, 16.5, 0.42],
      [14.5, 16, 0.42],
      [14.5, 16, 0.405],
      [14.5, 16, 0.41],
      [14.5, 15.5, 0.42],
      [14.5, 15, 0.42],
    ].map(([blueSpeed, redSpeed, redSteer]) => ({
      weights,
      setup: { ...handling, blueSpeed, redSpeed, redSteer },
    }))
    const results = await evaluate(candidates, pairedGames(sampleSeeds(855055, 420)))
    const cost = (r) => 1 - r.finish + bias(r)
    const best = results.reduce((i, r, j) => (cost(r) < cost(results[i]) ? j : i), 0)
    console.log('Recommended limits', candidates[best].setup, results[best])
  }

  async function balance(weights, seeds, setup = handling) {
    const [result] = await evaluate([{ weights, setup }], pairedGames(seeds))
    const races = 2 * seeds.length
    const counts = Object.fromEntries(outcomes.map((key) => [key, Math.round(result[key] * races)]))
    return {
      maps: seeds.length,
      races,
      counts,
      unresolved: races - Object.values(counts).reduce((a, b) => a + b, 0),
      bothFinished: Math.round(result.finish * races),
      meanFinishGap: result.finish ? result.margin / result.finish : null,
      meanPasses: result.passes,
      leadChange: result.leadChange,
      lateChange: result.lateChange,
      comeback: result.comeback,
      carContact: result.carContact,
      meanContacts: result.contacts,
      meanCorrections: result.corrections,
      wallContact: result.wallContact,
      meanWallStrikes: result.wallStrikes,
      meanGrassSeconds: result.grassSeconds,
    }
  }
  // Paired rollouts record both karts. Charge the mean cost per kart
  // so the final traffic search retains the solo driver's track discipline.
  const trackCost = (r) =>
    (r.wallStrikes * wallPenalty +
      r.grassSeconds * grassPenalty +
      r.corrections * steeringPenalty) /
      2 +
    0.32 * r.contacts
  // Count late lead changes and winning from behind once per race.
  // Swapping the lead repeatedly cannot accumulate extra points.
  // Use both starting lanes to select a shared policy. A fast driver that
  // consistently yields the race to the inside starter is a poor match.
  async function rankDrivers(candidates, first, count) {
    const matches = await evaluate(
      candidates.map(({ w }) => ({ weights: w, setup: handling })),
      pairedGames(sampleSeeds(first, count)),
    )
    // Balance is a checkpoint criterion only. Reward still depends on the
    // individual driver's progress, speed and clean racing during training.
    return candidates
      .map(({ w, validation }, i) => {
        const match = matches[i]
        const score =
          validation.score -
          30 * bias(match) +
          match.leadChange +
          4 * match.lateChange +
          3 * match.comeback -
          100 * (1 - match.finish) -
          trackCost(match) -
          match.wallContact -
          match.margin
        return { w, validation, match, score }
      })
      .sort((a, b) => b.score - a.score)
  }

  // Refine side-by-side corner entry speed and approach distance in
  // mirrored races, leaving the solo line and the kart physics alone.
  async function tuneCorners(driver, validation) {
    const variants = [driver.w]
    for (const inside of [0.24, 0.32, 0.36, 0.39])
      for (const setupDistance of [4.2, 4.9, driver.w[11]]) {
        const w = driver.w.slice()
        w[11] = setupDistance
        w[13] = inside
        w[18] = 0.12
        variants.push(w)
      }
    return selectTraffic(variants, validation, 7138202)
  }

  function draftSetup(driver, lane, caution, buffer) {
    const w = driver.w.slice()
    w[11] = 5.6
    w[12] = 3
    w[13] = caution
    w[14] = lane
    w[15] = 0.18
    w[17] = 1.45 + 0.76 * buffer
    w[19] = 0.01 + 0.08 * buffer
    w[26] = 1.65 + 1.24 * buffer
    return w
  }

  // Compare close drafting with a more conservative following distance.
  // Hold out fresh lane-swapped races for this last selection step.
  async function tuneDraft(driver, validation) {
    const variants = [driver.w]
    for (const lane of [0.7, 0.8])
      for (const caution of [0.21, 0.24, 0.27])
        for (const buffer of [0, 0.5]) {
          variants.push(draftSetup(driver, lane, caution, buffer))
        }
    // Include repeated bumps while drafting. A binary contact flag alone
    // gives one brush with a rival the same cost as a prolonged fight.
    return selectTraffic(variants, validation, 870872, 0.75)
  }

  // Refine corner speed and passing room together. Screen on a small
  // practice set before checking finalists with both starting lanes.
  async function tuneLines(driver, validation) {
    const variants = [driver.w]
    for (const lane of [0.5, 0.6, 0.7, 0.8])
      for (const outside of [0.12, 0.2, 0.26])
        for (const speed of [0.9, 0.95, 1]) {
          const w = driver.w.slice()
          w[1] *= speed
          w[14] = lane
          w[18] = outside
          variants.push(w)
        }
    const trials = await evaluate(
      variants.map((weights) => ({ weights, setup: handling })),
      pairedGames(sampleSeeds(5139083, 42)),
    )
    const score = (r) =>
      100 * (1 - r.finish) +
      r.time +
      2 * trackCost(r) +
      r.wallContact +
      12 * bias(r) -
      r.leadChange -
      4 * r.lateChange -
      3 * r.comeback
    const finalists = variants
      .map((w, i) => ({ w, cost: score(trials[i]) }))
      .sort((a, b) => a.cost - b.cost)
    return selectTraffic(
      [driver.w, ...finalists.slice(0, 8).map(({ w }) => w)],
      validation,
      5719839,
      0.35,
    )
  }

  async function selectTraffic(variants, validation, seed, contactCost = 0) {
    const results = await evaluate(variants, validation)
    const races = await evaluate(
      variants.map((weights) => ({ weights, setup: handling })),
      pairedGames(sampleSeeds(seed, 240)),
    )
    const cost = (i) => {
      const r = races[i]
      return (
        contactCost * results[i].contacts +
        100 * (1 - r.finish) +
        55 * bias(r) +
        r.time +
        trackCost(r) +
        r.wallContact +
        r.carContact +
        r.margin -
        r.leadChange -
        4 * r.lateChange -
        3 * r.comeback
      )
    }
    const best = races.reduce(
      (i, _, j) => (results[j].finish === 1 && cost(j) < cost(i) ? j : i),
      0,
    )
    return { w: variants[best], validation: results[best], match: races[best] }
  }

  // Compare steering response while drafting closely. Keep late passes
  // in the objective so hanging back all race cannot win on safety alone.
  async function tuneSteering(driver, validation) {
    const variants = [driver.w]
    for (const lane of [0.6, 0.67])
      for (const buffer of [0, 0.22])
        for (const corner of [0, 0.12])
          for (const speed of [0.88, 0.94, 1]) {
            const w = draftSetup(driver, lane, 0.27, buffer)
            w[18] = 0.2
            w[28] = corner
            w[29] = 0.17
            // Look a little farther ahead and reduce steering gain in traffic.
            w[1] *= speed
            w[5] += 0.14
            w[7] *= 0.93
            variants.push(w)
          }
    const costs = (r) =>
      100 * (1 - r.finish) +
      2 * trackCost(r) +
      16 * bias(r) +
      r.wallContact +
      3 * r.wallStrikes +
      r.time -
      r.leadChange -
      6 * r.lateChange -
      5 * r.comeback
    return selectFinalists(driver, validation, variants, costs, [299237, 64, 6, 725931, 200])
  }

  // Keep the quicker corner target and committed passing line from the
  // earlier driver. Learn passing room, headway and inside speed around
  // those settings, keeping the softer steering and full grass penalty.
  async function tuneRunoff(driver, validation) {
    const variants = []
    for (const lane of [0.6, 0.64, 0.67, 0.7])
      for (const buffer of [0, 0.22, 0.4])
        for (const caution of [0.27, 0.32, 0.36]) {
          const w = draftSetup(driver, lane, caution, buffer)
          w[1] = 8.411754084541501 // restored corner-speed target
          w[27] = 0 // use the same steering gain on both cars
          w[29] = 0.45 // retain 45% of the actual wheel angle at each decision
          w[30] = 0.65 // distance over which to leave the passing line
          variants.push(w)
        }
    const costs = (r) =>
      1000 * (1 - r.finish) +
      r.time * timePenalty +
      trackCost(r) +
      6 * grassPenalty * r.grassSeconds +
      95 * bias(r) +
      2 * r.wallContact -
      r.leadChange -
      4 * r.lateChange -
      3 * r.comeback
    // A fast entry can pin the outside kart at a rail. Require both
    // starting orders to finish the two known tight bridge approaches.
    const raceBends = async (pool) => {
      const results = await evaluate(
        pool.map((weights) => ({ weights, setup: handling })),
        pairedGames([730113, 730160]),
      )
      return pool.filter((_, i) => results[i].finish === 1)
    }
    const line = await selectFinalists(
      driver,
      validation,
      variants,
      costs,
      [688431, 68, 8, 713935, 320],
      raceBends,
    )
    if (line === driver) throw new Error('No passing line cleared the bridge approaches')

    // Refit merge distance and clearance without changing the corner
    // target or the time spent alongside a rival on the passing line.
    const approaches = []
    for (const lane of [0.6, 0.64, 0.67])
      for (const distance of [line.w[25], 12, 13.5])
        for (const clearance of [1.65, line.w[26], 2.3]) {
          const w = line.w.slice()
          w[14] = lane
          w[25] = distance
          w[26] = clearance
          approaches.push(w)
        }
    const safe = await raceBends(approaches)
    return selectFinalists(line, validation, safe, costs, [314961, 75, 6, 819054, 260], (pool) => [
      line.w,
      ...pool,
    ])
  }

  async function selectFinalists(
    driver,
    validation,
    variants,
    costs,
    [firstSeed, firstCount, keep, secondSeed, secondCount],
    shortlist = (pool) => pool,
  ) {
    async function rank(pool, seed, n) {
      const trials = await evaluate(
        pool.map((weights) => ({ weights, setup: handling })),
        pairedGames(sampleSeeds(seed, n)),
      )
      const ranked = pool
        .map((w, i) => ({ w, match: trials[i], cost: costs(trials[i]) }))
        .sort((a, b) => a.cost - b.cost)
      return ranked
    }
    const first = await rank(variants, firstSeed, firstCount)
    const selected = await shortlist(first.slice(0, keep).map(({ w }) => w))
    if (!selected.length) return driver
    const finalists = await rank(selected, secondSeed, secondCount)
    const checks = await evaluate(
      finalists.map(({ w }) => w),
      validation,
    )
    const i = finalists.findIndex(({ match }, i) => match.finish === 1 && checks[i].finish === 1)
    if (i < 0) return driver
    return { w: finalists[i].w, match: finalists[i].match, validation: checks[i] }
  }

  async function train(multi, base) {
    const name = multi ? 'selfplay' : 'base'
    if (multi) rand = random(741852)
    const league = [base, null, null]
    let mean = multi ? [...base, ...traffic] : initial.slice()
    const spread = mean.map((_, i) => sigma[i] * (multi && i < initial.length ? 0.26 : 1))
    let sd = spread.slice()
    // Null opponents use the candidate itself. Also race against frozen checkpoints.
    const validation = games(40000, multi ? 24 : 12, multi ? 2 : 1, [
      base,
      mean,
      null,
      null,
      null,
      null,
    ])
    if (multi) validation.push(...games(41000, 6, 2, ['parked']))
    let best = mean.slice(),
      [metrics] = await evaluate([mean], validation)
    const start = metrics
    console.log(name, 'initial', metrics)
    const rounds = multi ? 24 : 13
    const history = []
    const finalists = []
    let selection
    for (let g = 0; g < rounds; g++) {
      const batch = games((multi ? 10000 : 0) + g * 32, multi ? 12 : 7, multi ? 2 : 1, league)
      if (multi) batch.push(...games(30000 + g * 32, 3, 2, ['parked']))
      const population = Array.from({ length: 18 }, (_, k) =>
        mean.map((m, i) => {
          const noise = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand())
          return k ? Math.min(high[i], Math.max(low[i], m + noise * sd[i])) : m
        }),
      )
      const training = await evaluate(population, batch)
      const elite = population
        .map((w, i) => ({ w, ...training[i] }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
      mean = mean.map((_, i) => average(elite, (e) => e.w[i]))
      sd = sd.map((s, i) =>
        Math.max(
          spread[i] * 0.13,
          0.3 * s + 0.7 * Math.sqrt(average(elite, (e) => (e.w[i] - mean[i]) ** 2)),
        ),
      )
      const candidates = [mean, elite[0].w]
      const checks = await evaluate(candidates, validation)
      for (const [i, m] of checks.entries()) {
        if (multi && m.finish === 1) finalists.push({ w: candidates[i], validation: m })
        if (m.score > metrics.score) {
          best = candidates[i].slice()
          metrics = m
        }
      }
      if (multi) league.push(best.slice(), mean.slice(), null, null)
      history.push({ round: g + 1, train: elite[0].score, validation: metrics })
      if (multi && g === rounds - 1 && finalists.length) {
        const ranked = await rankDrivers(finalists, 902457, 18)
        const shortlist = await rankDrivers(ranked.slice(0, 8), 617321, 120)
        const corner = await tuneCorners(shortlist[0], validation)
        const draft = await tuneDraft(corner, validation)
        const lines = await tuneLines(draft, validation)
        const steering = await tuneSteering(lines, validation)
        const chosen = await tuneRunoff(steering, validation)
        best = chosen.w
        metrics = chosen.validation
        selection = chosen.match
        history.at(-1).validation = metrics
        console.log('Lane-swapped validation', selection)
      }
      save(name, {
        stage: name,
        bridgeWidth,
        maxSpeed,
        timePenalty,
        wallPenalty,
        grassPenalty,
        centerPenalty,
        steeringPenalty,
        handling,
        weights: best,
        selection,
        start,
        metrics,
        history,
      })
      console.log(
        name,
        g + 1,
        'best',
        metrics.score.toFixed(2),
        'finish',
        metrics.finish.toFixed(2),
        'wall',
        metrics.walls.toFixed(2),
        'contact',
        metrics.contacts.toFixed(2),
        's',
        metrics.seconds?.toFixed(2),
      )
    }
    return best
  }
  try {
    const stage = process.argv[2] || 'all'
    if (!['all', 'base', 'selfplay', 'calibrate', 'evaluate'].includes(stage))
      throw new Error('Use all, base, selfplay, calibrate or evaluate')
    const base = ['all', 'base'].includes(stage)
      ? await train(false, initial)
      : read('base').weights
    if (stage !== 'base') {
      if (stage === 'all' || stage === 'selfplay') await train(true, base)
      const champion = read('selfplay').weights
      if (stage === 'calibrate') {
        await calibrate(champion)
      } else {
        const existingSeeds = range(730000, 250)
        const sampledSeeds = sampleSeeds(3927081, 1750)
        const report = {
          bridgeWidth,
          handling,
          existing: await balance(champion, existingSeeds),
          sampled: await balance(champion, sampledSeeds),
        }
        const { existing, sampled } = report
        const n = existing.races + sampled.races
        const joint = Object.fromEntries(
          outcomes.map((key) => [key, (existing.counts[key] + sampled.counts[key]) / n]),
        )
        report.joint = joint
        console.log('Paired races', report)
        for (const count of [1, 2]) {
          const field = games(115000, 80, count, [champion])
          const [solo, trained] = await evaluate([base, champion], field)
          report[count] = { base: solo, selfplay: trained }
          console.log('held out', count, report[count])
        }
        const [parked] = await evaluate([champion], games(115000, 80, 2, ['parked']))
        report.parked = parked
        console.log('parked', parked)
        // Same trained policy, maps and lane assignments, isolating the speed bonus.
        report.withoutBoost = await balance(champion, [...existingSeeds, ...sampledSeeds], {
          ...handling,
          trailingBoost: 0,
          slipstream: false,
        })
        console.log('No boost', report.withoutBoost)
        save('evaluation', report)
      }
    }
  } finally {
    for (const w of workers) await w.terminate()
  }
}
