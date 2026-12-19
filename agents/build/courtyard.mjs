import { teamBrain } from './tactics_net.mjs'
import { constructionOptions, defend, attacks, useful, exposure } from './tactics_options.mjs'
// Legacy linear actors and the recurrent self-play pair share the same physics.
import { create, height } from '../../little-worlds/fort.mjs'
import { physics } from '../../little-worlds/physics.mjs'
import { visible } from '../recurrent/env.mjs'
import { rng } from '../game.mjs'
import { flood, layout } from './arena.mjs'
import { construction } from './construction.mjs'
import { yawError } from './placement.mjs'
import { maxGap } from './relative.mjs'
import { joinGoal } from './quad_joins.mjs'
import { progressWatch, escapes, route, quarry, recovery } from './quad_skills.mjs'
import { shelter } from './search.mjs'

const D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const motor = (a, b, s = 4.4) => {
  const k = Math.min(6, s / (D(a, b) || 1))
  return { x: (b.x - a.x) * k, z: (b.z - a.z) * k }
}
const maxPrep = 150
export const initial = () => [Array(12).fill(0), Array(12).fill(0)]

function garden(rand, stage) {
  const w = create(),
    side = rand() < 0.5 ? -1 : 1
  const x = side * (5.7 + rand() * 0.65),
    z = -4.95
  const wall = (x, z, width, yaw = 0) => ({ x, z, width, depth: 0.95, yaw, fixed: true })
  const goals = [
    { x, z: z + 2.7, yaw: 0, slot: 0 },
    { x: x - side * 2.75, z, yaw: Math.PI / 2, slot: 1 },
  ]
  w.limit = 12.5
  w.stones = [
    wall(x, z - 2.7, 6.45),
    wall(x + side * 2.75, z, 4.55, Math.PI / 2),
    wall(-side * 6, -7.55, 4),
    wall(-side * 8, -5.1, 4, Math.PI / 2),
    wall(-side * 6, 7.55, 4),
    wall(side * 8.5, 7.55, 3),
  ]
  w.pieces = goals.map((g, i) => {
    const offset = stage === 0 ? 0.45 : 0.95 + rand() * 1.55
    const width = i ? 4.62 : 6.45
    return {
      x: g.x - (i ? side * offset : 0),
      z: g.z + (i ? 0 : offset),
      yaw: g.yaw + (rand() - 0.5) * (stage === 0 ? 0.04 : 0.23),
      width,
      w: width,
      depth: 0.95,
      d: 0.95,
      angle: 0,
      lock: null,
      lightweight: true,
      held: null,
      stair: false,
    }
  })
  w.ramps = [
    {
      x: x + (rand() - 0.5) * 2,
      z: 3.1 + rand() * 1.6,
      width: height,
      depth: height,
      w: height,
      d: height,
      yaw: 0,
      angle: 0,
      held: null,
      lock: null,
      wedge: true,
      stair: true,
    },
  ]
  ;[
    [x + 0.55 * side, z + 1],
    [x - 1.05 * side, z - 1.05],
    [-1.4 * side, 2.9],
    [1.4 * side, 2.9],
  ].forEach(([x, z], i) => {
    Object.assign(w.actors[i], { x, z })
  })
  return { w, goals, center: { x, z }, side }
}

// Use the full Quad generator, including remote hedges and all four ramp sites.
function randomQuad(seed) {
  const { w, center } = layout(seed, 11)
  const side = Math.sign(center.x)
  w.actors[2].x = -1.4
  w.actors.push({ ...w.actors[2], x: 1.4, id: 3 })
  const corner = w.stones.filter((p) => p.x * side > 0 && p.z < 0)
  const x = side * 5.45
  const goals = [
    { x, z: -2.65, yaw: 0, slot: 0 },
    { x: side * 2.9, z: -5.1, yaw: Math.PI / 2, slot: 1 },
  ]
  if (!corner.some((p) => !p.yaw)) goals.push({ x, z: -7.55, yaw: 0, slot: 2 })
  if (!corner.some((p) => p.yaw)) goals.push({ x: side * 8, z: -5.1, yaw: Math.PI / 2, slot: 3 })
  return { w, goals, center, side }
}

// Keep the full 25-unit Quad, with enough material at home for a two-dragon defense.
function suppliedQuad(seed, rand) {
  const board = garden(rand, 3),
    { w, side, center } = board
  const remote = layout(seed, 11).w
  // Mirror the approach within either garden. The two loose hedge
  // dimensions fit the actual stone endpoints in either orientation.
  if (rand() < 0.5) {
    const reflect = (p) => (p.x = 2 * center.x - p.x)
    for (const obj of [w.stones[1], w.pieces[1], board.goals[1], ...w.actors.slice(0, 2)]) reflect(obj)
    board.side *= -1
  }
  const wing = rand() < 0.52 ? side : -side
  const other = (p) => (p.z < 0 ? p.x * side < 0 : p.x * wing < 0)
  w.stones = [...w.stones.slice(0, 2), ...remote.stones.filter(other)]
  w.pieces.push(...remote.pieces.filter(other))
  const ramp = w.ramps[0]
  ramp.z = 3.8 + rand() * 3.3
  ramp.x = wing * (4.35 + rand() * 2.65)
  w.pieces.push({
    x: wing * 9.3,
    z: 5.25,
    width: 4.1,
    w: 4.1,
    depth: 0.95,
    d: 0.95,
    yaw: Math.PI / 2,
    angle: 0,
    lock: null,
    held: null,
    lightweight: true,
    stair: false,
  })
  return board
}

function decide(options, weights, random, temperature, log, t) {
  const scores = options.map((o) => o.f.reduce((v, x, i) => v + (weights[i] ?? 0) * x, 0) / temperature)
  const max = Math.max(...scores),
    mass = scores.map((v) => Math.exp(v - max))
  const sum = mass.reduce((a, b) => a + b)
  let n = random() * sum
  const pick = mass.findIndex((v) => (n -= v) <= 0)
  const chosen = options[pick]
  if (log)
    log.push({
      t,
      grad: weights.map(
        (_, j) =>
          ((chosen.f[j] ?? 0) - mass.reduce((s, v, i) => s + (v * (options[i].f[j] ?? 0)) / sum, 0)) /
          temperature,
      ),
    })
  return chosen
}

export function duel(seed, weights, stage = 3, training = false, randomMap = false) {
  const rand = rng(Math.imul(seed, 2654435761))
  const { w, goals, center, side } = weights.supplied
    ? suppliedQuad(seed, rand)
    : randomMap
      ? randomQuad(seed)
      : garden(rand, stage)
  if (weights.plant) for (const p of w.pieces) p.lowWhenLoose = true
  const horizon = weights.searchTicks ?? 350
  const brain = weights.models ? teamBrain(w, center, weights, rng(seed ^ 0xbeef)) : null
  const engine = physics(w, brain ? 1.18 : 1.15),
    tools = construction(w, center, engine)
  const recover = randomMap ? recovery(w, engine) : (a, t, phase, jobs, drive) => drive(a)
  const blue = w.actors.slice(0, 2),
    red = w.actors.slice(2),
    r = w.ramps[0]
  const jobs = [null, null, null, null],
    streak = [
      [0, 0],
      [0, 0],
    ],
    logs = training ? [[], []] : []
  const score = { closed: 0, found: 0, locks: 0, breach: 0, hidden: 0, fit: 0, ramps: 0 }
  const watches = w.actors.map(() => progressWatch())
  score.replans = 0
  const claims = new Map()
  const key = (p, slot) => 'build:' + w.pieces.indexOf(p) + ':' + slot
  let t = 0,
    quality = 0,
    highest = 0,
    prep = maxPrep
  const error = (p, g) => D(p, g) + 1.5 * Math.abs(yawError(p.yaw, g.yaw))
  const fitError = (p, i) =>
    randomMap ? Math.min(...goals.map((g) => error(p, g))) : error(p, goals[i])
  const origins = w.pieces.map((p) => ({ ...p }))
  const builders = new Set()
  const movements = w.actors.map((a) => ({ ...a }))
  score.travel = score.carries = score.cover = score.coordinated = 0
  const events = []
  score.defended = score.useful = score.protected = 0
  const baseExposure = brain ? exposure({ stones: w.stones, pieces: [] }, center) : 0
  const temp = training ? 1 : 0.55
  function build(a) {
    const peer = jobs[1 - a.id],
      list = []
    for (const [j, p] of w.pieces.entries()) {
      if (
        p.lock ||
        p === peer?.p ||
        (weights.supplied && j > 1 && w.pieces.slice(0, 2).some((q) => !q.lock))
      )
        continue
      if (
        randomMap &&
        D(p, center) > 9 &&
        w.pieces.some((q) => !q.lock && q !== peer?.p && D(q, center) < 7)
      )
        continue
      for (const [slot, goal] of goals.entries()) {
        if (
          peer?.goal?.slot === goal.slot ||
          claims.has(goal.slot) ||
          watches[a.id].blocked(key(p, goal.slot), t) ||
          w.pieces.some((q) => q.lock && error(q, goal) < 0.65)
        )
          continue
        const resolved = randomMap && !weights.supplied ? joinGoal(w, center, p, goal) : goal
        const e = error(p, resolved)
        list.push({
          p,
          goal: resolved,
          face: goal,
          action: slot + 2,
          f: [
            1,
            D(a, p) / 10,
            e / 10,
            Math.abs(yawError(p.yaw, goal.yaw)),
            +!!peer,
            +(D(a, p) < D(blue[1 - a.id], p)),
            +(slot === 0),
            +(e < 0.7),
            0,
            0,
            0,
            0,
          ],
        })
      }
      if (randomMap && (fitError(p, j) > 0.35 || watches[a.id].blocked(key(p, -1), t))) continue
      list.push({
        p,
        goal: p,
        action: 0,
        f: [0, 0, 0, 0, 0, 0, 0, 0, 1, +(fitError(p, j) < 0.65), D(a, p) / 10, t / maxPrep],
      })
    }
    list.push({ idle: true, f: Array(12).fill(0) })
    // Prefer a bridge. Otherwise shortlist attachments by how much of
    // the largest remaining opening the proposed placement covers.
    let choices = list
    if (randomMap) {
      const attachments = list.filter((o) => o.goal?.contacts && D(o.p, a) < 14 && D(o.p, o.goal) < 13)
      if (attachments.length) {
        const most = Math.max(...attachments.map((o) => o.goal.contacts))
        const best = attachments.filter((o) => o.goal.contacts === most)
        for (const o of best) {
          const pieces = w.pieces.map((p) => (p === o.p ? { ...p, ...o.goal, lock: 'blue' } : p))
          o.gap =
            maxGap({ ...w, pieces }, center) +
            0.22 * D(a, o.p) +
            0.26 * D(o.p, o.goal) +
            1.2 * Math.abs(yawError(o.p.yaw, o.goal.yaw))
        }
        const limit = Math.min(...best.map((o) => o.gap)) + 1.3
        choices = best.filter((o) => o.gap <= limit)
      }
    }
    const j = brain
      ? brain.choose(a, t, 0, constructionOptions(w, center, a, list, t))
      : decide(choices, weights[0], rand, temp, logs[0], t)
    if (randomMap && j.action) j.version = claims.size
    return { ...j, until: t + (brain && j.idle ? 20 : 55) }
  }
  function builder(a) {
    if (brain && weights.stoneOnly) {
      const wall = w.stones[a.id]
      const sign = Math.sign(wall.x)
      const dest = a.id
        ? { x: wall.x + sign * 1.9, z: wall.z }
        : { x: wall.x + sign * 1.7, z: wall.z - 1.9 }
      return motor(a, route(w, a, dest))
    }
    if (brain && (weights.noBuild || (t >= 125 && !a.held) || (weights.supplied && claims.size === 2))) {
      jobs[a.id] = null
      const goal = { x: center.x + (a.id ? -1.2 : 1.2) * side, z: center.z + (a.id ? -0.55 : 0.55) }
      return motor(a, route(w, a, goal))
    }
    let j = jobs[a.id]
    if (!j || j.until <= t) {
      if (a.held) engine.release(a, undefined, false)
      j = jobs[a.id] = build(a)
    }
    if (j.idle)
      return motor(a, { x: center.x + (a.id ? -1.2 : 1.2) * side, z: center.z + (a.id ? -0.6 : 0.6) })
    if (!weights.supplied && randomMap && j.action && j.version !== claims.size) {
      j.goal = joinGoal(w, center, j.p, j.face)
      j.version = claims.size
    }
    if (
      randomMap &&
      watches[a.id].update(
        key(j.p, j.goal.slot ?? -1),
        t,
        a.held ? error(j.p, j.goal) : D(a, j.p),
        +!!a.held,
      )
    ) {
      if (a.held) engine.release(a, undefined, false)
      jobs[a.id] = null
      score.replans++
      return {}
    }
    if (randomMap && !weights.supplied && j.action && !a.held && D(a, j.p) > 3.6) {
      if (!j.via || t % 5 === 0) {
        const p = j.p
        const k = Math.sign((a.x - p.x) * Math.sin(p.yaw) + (a.z - p.z) * Math.cos(p.yaw)) || 1
        j.via = route(w, a, { x: p.x + 1.85 * k * Math.sin(p.yaw), z: p.z + 1.85 * k * Math.cos(p.yaw) })
      }
      return motor(a, j.via)
    }
    if (j.action && a.held && error(j.p, j.goal) < (randomMap && !weights.supplied ? 0.58 : 0.42)) {
      if (engine.action(a, 'place', j.goal, j.p) === 'Locked') {
        builders.add(a.id)
        if (randomMap) claims.set(j.goal.slot, j.p)
      }
      jobs[a.id] = null
      return {}
    }
    const result = tools.move(
      a,
      j,
      (actor, p, s) =>
        motor(
          actor,
          p,
          Math.min(
            s,
            randomMap && !weights.supplied ? (actor.held ? 3.3 : 4.4) : actor.held ? 1.75 : 3.1,
          ),
        ),
      false,
      t * 2,
    )
    if (typeof result === 'string') {
      jobs[a.id] = null
      return {}
    }
    return result
  }
  // Full Quad uses current actor coordinates. Keep legacy corner checkpoints reproducible.
  const rampTarget = () =>
    randomMap
      ? w.pieces
          .filter((q) => Math.abs(Math.cos(q.yaw)) > 0.8 && D(q, goals[0]) < 2)
          .sort((u, v) => D(u, goals[0]) - D(v, goals[0]))[0]
      : w.pieces[0]
  function attack(a) {
    if (brain) {
      const options = attacks(w, a, jobs[5 - a.id], watches[a.id], t)
      if (!options.length) {
        const target = quarry(a, blue, red)
        return { target, p: target, k: 3, phase: 0, until: t + 4 }
      }
      const j = brain.choose(a, t, 2, options)
      return { ...j, phase: 0, until: t + (j.k === 4 ? 160 : 20) }
    }
    const peer = jobs[5 - a.id],
      x = center.x,
      z = center.z
    const target = randomMap ? quarry(a, blue, red) : blue.find((b) => !b.found)
    const hint = Math.atan2(target.x - a.x, target.z - a.z) + (randomMap ? 0 : (rand() - 0.5) * 0.4)
    const points = [{ x, z: z + 4.8 }, { x: x - side * 4.7, z }, { x: x + side * 4.7, z }, { x, z }, r]
    if (randomMap) {
      points[3] = target
    }
    const options = []
    points.forEach((p, k) => {
      if (watches[a.id].blocked(k, t)) return
      if (k === 4 && (peer?.k === 4 || a.y > 0.1 || !rampTarget())) return
      const bearing = Math.cos(hint - Math.atan2(p.x - a.x, p.z - a.z))
      options.push({
        p,
        k,
        f: [0, 1, 2, 3, 4]
          .map((i) => +(i === k))
          .concat([
            D(a, p) / 12,
            bearing,
            +(peer?.k === k),
            peer ? D(peer.p, p) / 12 : 0,
            +(k === 4 && score.closed),
            +(k === 4 && D(a, r) < D(red[3 - a.id], r)),
            +(k === 3 && score.closed),
          ]),
      })
    })
    if (!options.length) return { k: 3, p: target, until: t + 5, phase: 0 }
    const j = decide(options, weights[1], rand, temp, logs[1], t)
    return { ...j, until: t + (j.k === 4 ? 95 : 36), phase: 0 }
  }
  function ramp(a, j) {
    const p = brain ? j.barrier : rampTarget()
    if (!p) {
      j.until = t
      return motor(a, center)
    }
    const goal = { x: randomMap ? p.x : center.x, z: p.z + (p.depth + r.depth) / 2 }
    if (j.phase === 0 && D(r, goal) < 0.12) j.phase = 2
    if (j.phase === 0) {
      const start = { x: r.x, z: r.z + 2.17 }
      if (randomMap && (!weights.supplied || D(a, start) > 8) && D(a, start) > 2.6) {
        if (!j.via || t % 5 === 0) j.via = route(w, a, start)
        return motor(a, j.via)
      }
      if (a.z < r.z + 0.65)
        return motor(a, { x: r.x - (brain ? Math.sign(r.x) : side) * 2.45, z: r.z + 1.5 })
      if (D(a, start) > 0.17) return motor(a, start)
      if (engine.action(a, 'grab', undefined, r) !== 'Holding') return {}
      j.phase = 1
      score.ramps++
    }
    if (j.phase === 1) {
      if (D(r, goal) > 0.07 || (randomMap && Math.abs(Math.sin(r.yaw / 2)) > 0.05)) {
        return {
          ...motor(
            a,
            {
              x: a.x + goal.x - r.x,
              z: a.z + (brain && Math.abs(goal.x - r.x) > 3 ? Math.max(goal.z, 1.45) : goal.z) - r.z,
            },
            weights.plant ? 1.85 : 3.6,
          ),
          angular: Math.max(
            -1,
            Math.min(1, -3 * (randomMap ? Math.atan2(Math.sin(r.yaw), Math.cos(r.yaw)) : r.yaw)),
          ),
        }
      }
      engine.release(a, undefined, false)
      j.phase = 2
    }
    return motor(a, { x: r.x, z: center.z })
  }
  function seek(a) {
    let j = jobs[a.id]
    if (
      !j ||
      j.target?.found ||
      (brain && j.k === 4 && !useful(w, j.barrier, j.target)) ||
      j.p.found ||
      t >= j.until ||
      (j.k !== 4 && D(a, j.p) < 0.8)
    ) {
      if (a.held) engine.release(a, undefined, false)
      j = jobs[a.id] = attack(a)
    }
    if (randomMap) {
      const target = j.target ?? quarry(a, blue, red)
      const remaining =
        j.k !== 4
          ? D(a, target)
          : j.phase === 0
            ? D(a, r)
            : j.phase === 1
              ? D(r, j.barrier ?? rampTarget() ?? center)
              : -a.y
      if (watches[a.id].update(j.key ?? j.k, t, remaining, j.phase)) {
        if (a.held) engine.release(a, undefined, false)
        jobs[a.id] = null
        score.replans++
        return {}
      }
    }
    if (j.k === 4) return ramp(a, j)
    if (brain && visible(w, a, j.target, 10) && D(a, j.target) < 5) return motor(a, j.target, 1.5)
    if (t % 5 === 0 || !j.waypoint) {
      const map = { ...w, actors: [...blue, a] }
      j.waypoint = flood(map, 0.55, false).waypoint(j.p) ?? j.p
    }
    return motor(a, j.waypoint)
  }
  function step() {
    if (t >= prep + horizon || score.found === 2) return
    const inputs = {}
    if (t < prep) {
      for (const a of blue) inputs[a.id] = recover(a, t, 0, jobs, builder)
    } else {
      for (const a of blue)
        if (!a.found) {
          const nearest = D(a, red[0]) < D(a, red[1]) ? red[0] : red[1]
          if (!jobs[a.id] || t % 8 === 0)
            jobs[a.id] = brain
              ? brain.choose(a, t, 1, defend(w, center, a, red))
              : randomMap && weights[0].length > 12
                ? decide(escapes(w, a, red, center, blue[1 - a.id]), weights[0], rand, temp, logs[0], t)
                : shelter({ ...w, actors: [...blue, nearest, red[3 - nearest.id]] }, center, a)
          inputs[a.id] = recover(a, t, 1, jobs, () => motor(a, jobs[a.id], 3.9))
        }
      for (const a of red) inputs[a.id] = recover(a, t, 1, jobs, seek)
    }
    engine.step(0.1, inputs)
    t++
    if (
      t < prep &&
      (w.pieces.every((p) => p.lock) ||
        (randomMap &&
          goals.every((g) => claims.has(g.slot) || w.pieces.some((p) => p.lock && error(p, g) < 0.65))))
    )
      prep = Math.min(prep, t + 14)
    if (t === prep) {
      for (const a of blue) engine.release(a, undefined, false)
      jobs.fill(null)
      score.closed = +flood(w, 0.2).closed
      score.locks = w.pieces.filter((p) => p.lock).length
      score.fit = w.pieces.reduce((v, p, i) => v + Number(!!p.lock) * Math.exp(-fitError(p, i)), 0)
      quality = score.fit * 2 + score.closed * 2
      if (randomMap) {
        score.carries = w.pieces.filter(
          (p, i) => p.lock && D(p, origins[i]) > 1.2 && fitError(p, i) < 0.85,
        ).length
        score.coordinated = +(builders.size === 2)
        score.cover = blue.reduce((s, b) => s + red.filter((a) => !visible(w, a, b, 25)).length, 0) / 4
        quality += score.carries * 1.6 + score.coordinated * 2 + score.cover
      }
    }
    if (brain && t === prep) {
      const cover = { stones: w.stones, pieces: w.pieces.filter((p) => p.lock) }
      score.defended = baseExposure - exposure(cover, center)
      const inside = blue.filter((b) => D(b, center) < 3.5).length / 2
      events.push([t, weights.shaping * (3 * score.defended * inside + score.closed * 1.5), 0])
    }
    if (t <= prep) return
    if (randomMap && t % 10 === 0)
      for (const a of blue) {
        if (!a.found) score.travel += Math.min(3, D(a, movements[a.id]))
        movements[a.id] = { x: a.x, z: a.z }
      }
    red.forEach((a, i) => {
      highest = Math.max(highest, a.y)
      if (a.y >= height * 0.9) score.breach = 1
      const job = jobs[a.id]
      // Knowledge guides navigation; vision still follows the chosen maneuver.
      const gaze = brain
        ? (job?.target ?? quarry(a, blue, red) ?? center)
        : randomMap && job?.k === 3
          ? (quarry(a, blue, red) ?? center)
          : center
      const aim = Math.atan2(gaze.x - a.x, gaze.z - a.z)
      if (!a.held) {
        if (randomMap) {
          const delta = Math.atan2(Math.sin(aim - a.heading), Math.cos(aim - a.heading))
          a.heading += Math.max(-0.36, Math.min(0.36, delta))
        } else a.heading = aim + 0.36 * Math.sin(t * 0.15 + i)
      }
      blue.forEach((b, k) => {
        if (b.found) return
        const angle = Math.atan2(b.x - a.x, b.z - a.z) - a.heading
        streak[i][k] = Math.cos(angle) > 0.5 && visible(w, a, b, 10) ? streak[i][k] + 1 : 0
        if (
          brain &&
          a.y >= height * 0.9 &&
          streak[i][k] === 1 &&
          job?.k === 4 &&
          job.target === b &&
          !job.credited
        ) {
          score.useful++
          job.credited = true
          events.push([t, 0, weights.shaping * 0.75])
        }
        if (streak[i][k] >= 6) {
          if (brain) events.push([t, -2, 2])
          engine.freeze(b)
          score.found++
          if (jobs[a.id]) jobs[a.id].until = t
        }
      })
    })
    if (brain) {
      const alive = blue.filter((b) => !b.found)
      const behind = alive.filter(
        (b) =>
          D(b, center) < 4 &&
          red.every((a) => !visible(w, a, b, 10)) &&
          red.some((a) => visible({ ...w, pieces: w.pieces.filter((p) => !p.lock) }, a, b, 10)),
      )
      score.protected += behind.length / (2 * horizon)
      if (t % 5 === 0)
        events.push([
          t,
          ((alive.length + weights.shaping * behind.length) * 5) / horizon,
          (-alive.length * 5) / horizon,
        ])
    }
    score.hidden += (2 - score.found) / (2 * horizon)
  }
  return {
    w,
    step,
    logs: brain?.logs ?? logs,
    events,
    score,
    get t() {
      return t
    },
    get prep() {
      return prep
    },
    get done() {
      return t >= prep + horizon || score.found === 2
    },
    rewards: () => [
      quality + (stage >= 2 ? score.hidden * 3 - score.found + Math.min(1.5, score.travel / 20) : 0),
      3 * score.found +
        2 * (score.found === 2) +
        (randomMap ? 4 : 2) * score.breach +
        highest -
        2 * score.hidden,
    ],
  }
}

// Keep inference and physics on the training clock and interpolate for display.
export function courtyardRound(seed, weights, randomMap = false) {
  const g = duel(seed, weights, 3, false, randomMap),
    view = structuredClone(g.w)
  const bodies = (w) => [...w.actors, ...w.pieces, ...w.ramps]
  const from = bodies(g.w),
    to = bodies(view),
    prev = from.map((o) => ({ ...o }))
  function sample(time) {
    const frame = time * 10
    while (!g.done && g.t < Math.ceil(frame)) {
      from.forEach((o, i) => Object.assign(prev[i], o))
      g.step()
    }
    const u = Math.min(1, frame - g.t + 1)
    to.forEach((o, i) => {
      const p = prev[i],
        q = from[i]
      for (const k of ['x', 'z', q.team ? 'y' : 'yaw']) o[k] = p[k] + (q[k] - p[k]) * u
      o.held = !!q.held
      o.lock = q.lock
      if (q.lowWhenLoose) o.heightScale = q.lock ? 1 : 0.44
      if (q.team) {
        o.found = !!q.found
        o.speed = g.done ? 0 : D(p, q) * 10
        o.heading = q.heading
      }
    })
    const count = g.score.found
    if (g.done)
      return count === 2 ? 'Seekers win · both found' : 'Hiders win · ' + (2 - count) + ' hidden'
    if (g.t < g.prep)
      return (
        'Building · ' + view.pieces.filter((p) => p.lock).length + '/' + view.pieces.length + ' locked'
      )
    return (
      (count ? 'One left' : view.ramps[0].held ? 'Moving ramp' : 'Searching') +
      ' · ' +
      Math.ceil((g.prep + (weights.searchTicks ?? 350) - g.t) / 10) +
      's'
    )
  }
  return {
    view,
    sample,
    get duration() {
      return g.done ? g.t / 10 + 2 : Infinity
    },
  }
}
