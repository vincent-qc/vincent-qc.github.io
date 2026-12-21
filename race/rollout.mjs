import { lane } from './env.mjs'
import { limits } from './limits.mjs'
import { race, laps, dt } from './physics.mjs'
import { observe, policy, decisionTicks } from './agent.mjs'

export const timePenalty = 2.4
// Each separate strike costs as much as 0.15 seconds of racing.
export const wallPenalty = 0.15 * timePenalty
export const grassPenalty = 4
export const centerPenalty = 0.06

// Apply a small continuous cost for straddling both lanes. Neither
// side is preferred and there is no extra credit for hugging an edge.
export function centerWeight(offset) {
  return Math.max(0, 1 - Math.abs(offset) / (0.75 * lane))
}

export function rollout(track, weights, seat = 0) {
  const sim = race(track, weights.length)
  const c = sim.cars[seat]
  const { onRoad } = limits(track)
  let grassSeconds = 0,
    centerSeconds = 0,
    peakSpeed = 0
  let walls = 0,
    contacts = 0,
    contactTicks = 0,
    lastWall = -100,
    lastContact = -100
  let best = c.progress,
    moved = 0,
    actions
  for (let tick = 0; !c.finished && tick < 90 / dt; tick++) {
    if (tick % decisionTicks === 0) {
      actions = sim.cars.map((r, i) => {
        if (r.finished) return null
        const obs = observe(track, sim.cars, r)
        if (r === c) centerSeconds += dt * decisionTicks * centerWeight(obs.offset)
        return weights[i] === 'parked' ? [0, 0, 1] : policy(obs, weights[i])
      })
    }
    sim.step(...actions)
    peakSpeed = Math.max(peakSpeed, Math.hypot(c.vx, c.vz))
    if (tick % decisionTicks === 0) {
      const cos = Math.cos(c.a),
        sin = Math.sin(c.a)
      for (const w of c.wheels) {
        if (!onRoad(c.x + w.forward * cos - w.side * sin, c.z + w.forward * sin + w.side * cos))
          grassSeconds += (dt * decisionTicks) / c.wheels.length
      }
    }
    if (c.wall) {
      if (tick - lastWall > 0.2 / dt) walls++
      lastWall = tick
    }
    if (c.contact) {
      if (tick - lastContact > 0.25 / dt) contacts++
      lastContact = tick
      contactTicks++
    }
    if (c.progress > best + 0.4) {
      best = c.progress
      moved = tick
    }
    if (tick - moved > 5 / dt) break
  }
  const progress = Math.min(1, Math.max(0, c.progress / (laps * track.length)))
  const time = c.finished || sim.time
  // No opponent-relative points: delaying anyone else is worth zero.
  // Count a sustained scrape once, even if it spans many physics ticks.
  const score =
    120 * progress +
    (c.finished ? 35 : 0) -
    time * timePenalty -
    walls * wallPenalty -
    contacts * 1.1 -
    grassSeconds * grassPenalty -
    centerSeconds * centerPenalty -
    dt * contactTicks * 5
  return {
    score,
    time,
    progress,
    peakSpeed,
    grassSeconds,
    centerSeconds,
    walls,
    contacts,
    finish: Number(!!c.finished),
    clean: Number(!!c.finished && !walls && !contacts),
  }
}

// Count a pass only after a half-car lead changes hands.
export function duel(track, weights, options) {
  const sim = race(track, 2, options)
  const [a, b] = sim.cars
  let actions,
    leader,
    passes = 0,
    contact = false,
    wall = false
  for (let tick = 0; (!a.finished || !b.finished) && tick < 60 / dt; tick++) {
    if (tick % decisionTicks === 0)
      actions = sim.cars.map((c) => (c.finished ? null : policy(observe(track, sim.cars, c), weights)))
    sim.step(...actions)
    contact ||= a.contact || b.contact
    wall ||= a.wall || b.wall
    if (!a.finished && !b.finished && Math.abs(a.progress - b.progress) > 0.75) {
      const next = a.progress > b.progress ? a : b
      if (leader && next !== leader) passes++
      leader = next
    }
  }
  const finish = Number(!!a.finished && !!b.finished)
  return {
    finish,
    time: finish ? (a.finished + b.finished) / 2 : sim.time,
    blueWin: finish * Number(a.finished < b.finished),
    redWin: finish * Number(b.finished < a.finished),
    leadChange: Number(passes > 0),
    carContact: Number(contact),
    wallContact: Number(wall),
  }
}

// Pair the same seed with both grids, preserving the sampled frequency
// of every layout. Each completed race contributes half of this pair.
export function pairedRace(track, weights, setup) {
  const inside = duel(track, weights, { blueInside: true, setup })
  const outside = duel(track, weights, { blueInside: false, setup })
  const mean = (key) => (inside[key] + outside[key]) / 2
  return {
    blueInsideBlueWin: inside.blueWin / 2,
    blueInsideRedWin: inside.redWin / 2,
    redInsideBlueWin: outside.blueWin / 2,
    redInsideRedWin: outside.redWin / 2,
    finish: mean('finish'),
    time: mean('time'),
    leadChange: mean('leadChange'),
    carContact: mean('carContact'),
    wallContact: mean('wallContact'),
  }
}
