// Two shared, linear option policies. Only the low-level motors are scripted.
import { create, height } from '../../little-worlds/fort.mjs'
import { physics } from '../../little-worlds/physics.mjs'
import { visible } from '../recurrent/env.mjs'
import { rng } from '../game.mjs'
import { flood } from './arena.mjs'
import { construction } from './construction.mjs'
import { yawError } from './placement.mjs'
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

function decide(options, weights, random, temperature, log, t) {
  const scores = options.map((o) => o.f.reduce((v, x, i) => v + weights[i] * x, 0) / temperature)
  const max = Math.max(...scores),
    mass = scores.map((v) => Math.exp(v - max))
  const sum = mass.reduce((a, b) => a + b)
  let n = random() * sum
  const pick = mass.findIndex((v) => (n -= v) <= 0)
  const chosen = options[pick]
  if (log)
    log.push({
      t,
      grad: chosen.f.map(
        (x, j) => (x - mass.reduce((s, v, i) => s + (v * options[i].f[j]) / sum, 0)) / temperature,
      ),
    })
  return chosen
}

export function duel(seed, weights, stage = 3, training = false) {
  const rand = rng(Math.imul(seed, 2654435761))
  const { w, goals, center, side } = garden(rand, stage)
  const engine = physics(w, 1.15),
    tools = construction(w, center, engine)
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
  let t = 0,
    quality = 0,
    highest = 0,
    prep = maxPrep
  const error = (p, g) => D(p, g) + 1.5 * Math.abs(yawError(p.yaw, g.yaw))
  const temp = training ? 1 : 0.55
  function build(a) {
    const peer = jobs[1 - a.id],
      list = []
    for (const [j, p] of w.pieces.entries()) {
      if (p.lock || p === peer?.p) continue
      for (const [slot, goal] of goals.entries()) {
        if (peer?.goal === goal || w.pieces.some((q) => q.lock && error(q, goal) < 0.65)) continue
        const e = error(p, goal)
        list.push({
          p,
          goal,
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
      list.push({
        p,
        goal: p,
        action: 0,
        f: [0, 0, 0, 0, 0, 0, 0, 0, 1, +(error(p, goals[j]) < 0.65), D(a, p) / 10, t / maxPrep],
      })
    }
    list.push({ idle: true, f: Array(12).fill(0) })
    return { ...decide(list, weights[0], rand, temp, logs[0], t), until: t + 55 }
  }
  function builder(a) {
    let j = jobs[a.id]
    if (!j || j.until <= t) {
      if (a.held) engine.release(a, undefined, false)
      j = jobs[a.id] = build(a)
    }
    if (j.idle)
      return motor(a, { x: center.x + (a.id ? -1.2 : 1.2) * side, z: center.z + (a.id ? -0.6 : 0.6) })
    if (j.action && a.held && error(j.p, j.goal) < 0.42) {
      engine.action(a, 'place', j.goal, j.p)
      jobs[a.id] = null
      return {}
    }
    const result = tools.move(
      a,
      j,
      (actor, p, s) => motor(actor, p, Math.min(s, actor.held ? 1.75 : 3.1)),
      false,
      t * 2,
    )
    if (typeof result === 'string') {
      jobs[a.id] = null
      return {}
    }
    return result
  }
  // Each seeker receives an intermittent bearing, never a hidden target position.
  function attack(a) {
    const peer = jobs[5 - a.id],
      x = center.x,
      z = center.z
    const target = blue.find((b) => !b.found)
    const hint = Math.atan2(target.x - a.x, target.z - a.z) + (rand() - 0.5) * 0.4
    const points = [{ x, z: z + 4.8 }, { x: x - side * 4.7, z }, { x: x + side * 4.7, z }, { x, z }, r]
    const options = []
    points.forEach((p, k) => {
      if (k === 4 && (peer?.k === 4 || a.y > 0.1)) return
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
    const j = decide(options, weights[1], rand, temp, logs[1], t)
    return { ...j, until: t + (j.k === 4 ? 95 : 36), phase: 0 }
  }
  function ramp(a, j) {
    const p = w.pieces[0],
      goal = { x: center.x, z: p.z + (p.depth + r.depth) / 2 }
    if (j.phase === 0 && D(r, goal) < 0.12) j.phase = 2
    if (j.phase === 0) {
      const start = { x: r.x, z: r.z + 2.17 }
      if (a.z < r.z + 0.65) return motor(a, { x: r.x - side * 2.45, z: r.z + 1.5 })
      if (D(a, start) > 0.17) return motor(a, start)
      if (engine.action(a, 'grab', undefined, r) !== 'Holding') return {}
      j.phase = 1
      score.ramps++
    }
    if (j.phase === 1) {
      if (D(r, goal) > 0.07) {
        return {
          ...motor(a, { x: a.x + goal.x - r.x, z: a.z + goal.z - r.z }, 3.6),
          angular: Math.max(-1, Math.min(1, -3 * r.yaw)),
        }
      }
      engine.release(a, undefined, false)
      j.phase = 2
    }
    return motor(a, { x: r.x, z: center.z })
  }
  function seek(a) {
    let j = jobs[a.id]
    if (!j || t >= j.until || (j.k !== 4 && D(a, j.p) < 0.8)) {
      if (a.held) engine.release(a, undefined, false)
      j = jobs[a.id] = attack(a)
    }
    if (j.k === 4) return ramp(a, j)
    if (t % 5 === 0 || !j.waypoint) {
      const map = { ...w, actors: [...blue, a] }
      j.waypoint = flood(map, 0.55, false).waypoint(j.p) ?? j.p
    }
    return motor(a, j.waypoint)
  }
  function step() {
    if (t >= prep + 350 || score.found === 2) return
    const inputs = {}
    if (t < prep) {
      for (const a of blue) inputs[a.id] = builder(a)
    } else {
      for (const a of blue)
        if (!a.found) {
          const nearest = D(a, red[0]) < D(a, red[1]) ? red[0] : red[1]
          if (!jobs[a.id] || t % 8 === 0)
            jobs[a.id] = shelter({ ...w, actors: [...blue, nearest, red[3 - nearest.id]] }, center, a)
          inputs[a.id] = motor(a, jobs[a.id], 3.9)
        }
      for (const a of red) inputs[a.id] = seek(a)
    }
    engine.step(0.1, inputs)
    t++
    if (t < prep && w.pieces.every((p) => p.lock)) prep = Math.min(prep, t + 14)
    if (t === prep) {
      for (const a of blue) engine.release(a, undefined, false)
      jobs.fill(null)
      score.closed = +flood(w, 0.2).closed
      score.locks = w.pieces.filter((p) => p.lock).length
      score.fit = w.pieces.reduce((v, p, i) => v + Number(!!p.lock) * Math.exp(-error(p, goals[i])), 0)
      quality = score.fit * 2 + score.closed * 2
    }
    if (t <= prep) return
    red.forEach((a, i) => {
      highest = Math.max(highest, a.y)
      if (a.y >= height * 0.9) score.breach = 1
      const aim = Math.atan2(center.x - a.x, center.z - a.z)
      if (!a.held) a.heading = aim + 0.36 * Math.sin(t * 0.15 + i)
      blue.forEach((b, k) => {
        if (b.found) return
        const angle = Math.atan2(b.x - a.x, b.z - a.z) - a.heading
        streak[i][k] = Math.cos(angle) > 0.5 && visible(w, a, b, 10) ? streak[i][k] + 1 : 0
        if (streak[i][k] >= 6) {
          engine.freeze(b)
          score.found++
          jobs[a.id].until = t
        }
      })
    })
    score.hidden += (2 - score.found) / 700
  }
  return {
    w,
    step,
    logs,
    score,
    get t() {
      return t
    },
    get prep() {
      return prep
    },
    get done() {
      return t >= prep + 350 || score.found === 2
    },
    rewards: () => [
      quality + (stage >= 2 ? score.hidden * 3 - score.found : 0),
      3 * score.found + 2 * (score.found === 2) + 2 * score.breach + highest - 2 * score.hidden,
    ],
  }
}

// Keep inference and physics on the training clock and interpolate for display.
export function courtyardRound(seed, weights) {
  const g = duel(seed, weights),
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
      if (q.team) {
        o.found = !!q.found
        o.speed = g.done ? 0 : D(p, q) * 10
        o.heading = q.heading
      }
    })
    const count = g.score.found
    if (g.done)
      return count === 2 ? 'Seekers win · both found' : 'Hiders win · ' + (2 - count) + ' hidden'
    if (g.t < g.prep) return 'Building · ' + view.pieces.filter((p) => p.lock).length + '/2 locked'
    return (
      (count ? 'One left' : view.ramps[0].held ? 'Moving ramp' : 'Searching') +
      ' · ' +
      Math.ceil((g.prep + 350 - g.t) / 10) +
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
