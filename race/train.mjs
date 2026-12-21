import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { readFileSync, writeFileSync } from 'node:fs'
import { course } from './env.mjs'
import { maxSpeed, handling } from './physics.mjs'
import { random } from '../ski/env.mjs'
import { pairedRace, rollout, timePenalty, wallPenalty, grassPenalty, centerPenalty } from './rollout.mjs'

const file = (name) => new URL('./' + name + '.json', import.meta.url)
const save = (name, value) => writeFileSync(file(name), JSON.stringify(value, null, 2) + '\n')
const read = (name) => JSON.parse(readFileSync(file(name)))
// A target above the limiter lets the policy use full throttle up to the cap.
const cruiseTarget = 20
const initial = [cruiseTarget, 7, 0, 0.03, 16, 1, 0.16, 2, 0.05, 0.3, 0.08]
const traffic = [5.8, 4.2, 0.26, 0.59, 0.75, 2.5, 1.75, 0.14, 0.05, 3.4, 8, 0.62, 5.2, 0.6]
const sigma = [
  2, 0.75, 0.32, 0.062, 3, 0.26, 0.04, 0.32, 0.035, 0.085, 0.09, 1.5, 0.6, 0.06, 0.045, 0.5, 0.6, 0.4,
  0.04, 0.045, 0.6, 1.4, 0.055, 1, 0.4,
]
const low = [
  19, 3.6, -0.4, 0, 5, 0.55, 0.025, 0.85, -0.05, 0.06, 0.04, 4, 2.6, 0.21, 0.52, 0.1, 1, 1.45, 0.075,
  0.025, 1, 4, 0.49, 2, 0,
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
      const others = Array.from({ length: field - 1 }, () => league[Math.floor(rand() * league.length)])
      return { seed: first + i, seat: i % field, others }
    })
  }
  const outcomes = ['blueInsideBlueWin', 'blueInsideRedWin', 'redInsideBlueWin', 'redInsideRedWin']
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
    const cost = (r) => 1 - r.finish + Math.max(...outcomes.map((key) => Math.abs(r[key] - 0.25)))
    const best = results.reduce((i, r, j) => (cost(r) < cost(results[i]) ? j : i), 0)
    console.log('Recommended limits', candidates[best].setup, results[best])
  }

  async function balance(weights, seeds) {
    const [result] = await evaluate([{ weights, setup: handling }], pairedGames(seeds))
    const races = 2 * seeds.length
    const counts = Object.fromEntries(outcomes.map((key) => [key, Math.round(result[key] * races)]))
    return {
      maps: seeds.length,
      races,
      counts,
      unresolved: races - Object.values(counts).reduce((a, b) => a + b, 0),
      bothFinished: Math.round(result.finish * races),
      leadChange: result.leadChange,
      carContact: result.carContact,
      wallContact: result.wallContact,
    }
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
      for (const [i, m] of checks.entries())
        if (m.score > metrics.score) {
          best = candidates[i].slice()
          metrics = m
        }
      if (multi) league.push(best.slice(), mean.slice(), null, null)
      history.push({ round: g + 1, train: elite[0].score, validation: metrics })
      save(name, {
        stage: name,
        maxSpeed,
        timePenalty,
        wallPenalty,
        grassPenalty,
        centerPenalty,
        handling,
        weights: best,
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
    const base = ['all', 'base'].includes(stage) ? await train(false, initial) : read('base').weights
    if (stage !== 'base') {
      if (stage === 'all' || stage === 'selfplay') await train(true, base)
      const champion = read('selfplay').weights
      if (stage === 'calibrate') {
        await calibrate(champion)
      } else {
        const report = {
          handling,
          existing: await balance(champion, range(730000, 250)),
          sampled: await balance(champion, sampleSeeds(3927081, 1750)),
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
        save('evaluation', report)
      }
    }
  } finally {
    for (const w of workers) await w.terminate()
  }
}
