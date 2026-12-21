import { lane } from './env.mjs'
import { limits } from './limits.mjs'
import { race, laps, dt } from './physics.mjs'
import { observe, policy, decisionTicks } from './agent.mjs'

export const timePenalty = 2.4
// Each separate strike costs as much as 0.75 seconds of racing.
export const wallPenalty = 0.75 * timePenalty
// A second with just one wheel off costs three seconds of race time.
export const grassPenalty = 12 * timePenalty
export const centerPenalty = 0.06
export const steeringPenalty = 0.18

// Penalize large changes between decisions, especially sudden reversals.
// Holding full lock in a hairpin and small adjustments cost nothing.
export function steeringCorrection(previous, next) {
  return Math.max(0, Math.abs(next - previous) - 0.25) ** 2
}

// Apply a small continuous cost for straddling both lanes. Neither
// side is preferred and there is no extra credit for hugging an edge.
export function centerWeight(offset) {
  return Math.max(0, 1 - Math.abs(offset) / (0.75 * lane))
}

// Count the fraction of the kart off the paved surface, including partial excursions.
function offRoadFraction(c, onRoad) {
  const cos = Math.cos(c.a),
    sin = Math.sin(c.a)
  let off = 0
  for (const w of c.wheels) {
    if (!onRoad(c.x + w.forward * cos - w.side * sin, c.z + w.forward * sin + w.side * cos)) off++
  }
  return off / c.wheels.length
}

export function rollout(track, weights, seat = 0) {
  const sim = race(track, weights.length)
  const c = sim.cars[seat]
  const { onRoad } = limits(track)
  let grassSeconds = 0,
    centerSeconds = 0,
    peakSpeed = 0
  let corrections = 0,
    walls = 0,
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
        const action = weights[i] === 'parked' ? [0, 0, 1] : policy(obs, weights[i])
        if (r === c && actions) corrections += steeringCorrection(actions[i][0], action[0])
        return action
      })
    }
    sim.step(...actions)
    peakSpeed = Math.max(peakSpeed, Math.hypot(c.vx, c.vz))
    grassSeconds += dt * offRoadFraction(c, onRoad)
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
    corrections * steeringPenalty -
    dt * contactTicks * 5
  return {
    score,
    time,
    progress,
    peakSpeed,
    grassSeconds,
    centerSeconds,
    corrections,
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
  const { onRoad } = limits(track)
  const lastWall = [-100, -100]
  let corrections = 0,
    contacts = 0,
    lastContact = -100,
    wallStrikes = 0,
    grassSeconds = 0
  let actions,
    leader,
    firstLapLeader,
    passes = 0,
    latePasses = 0
  for (let tick = 0; (!a.finished || !b.finished) && tick < 60 / dt; tick++) {
    if (tick % decisionTicks === 0)
      actions = sim.cars.map((c, i) => {
        if (c.finished) return null
        const action = policy(observe(track, sim.cars, c), weights)
        if (actions) corrections += steeringCorrection(actions[i][0], action[0])
        return action
      })
    sim.step(...actions)
    if (a.contact || b.contact) {
      if (tick - lastContact > 0.25 / dt) contacts++
      lastContact = tick
    }
    for (let i = 0; i < 2; i++) {
      const c = sim.cars[i]
      if (c.finished && c.finished <= tick * dt) continue
      if (c.wall) {
        if (tick - lastWall[i] > 0.2 / dt) wallStrikes++
        lastWall[i] = tick
      }
      grassSeconds += dt * offRoadFraction(c, onRoad)
    }
    if (!a.finished && !b.finished && Math.abs(a.progress - b.progress) > 0.75) {
      const next = a.progress > b.progress ? a : b
      if (leader && next !== leader) {
        passes++
        if (firstLapLeader) latePasses++
      }
      leader = next
    }
    if (!firstLapLeader && (a.lap || b.lap)) firstLapLeader = a.progress > b.progress ? a : b
  }
  const finish = Number(!!a.finished && !!b.finished)
  return {
    finish,
    time: finish ? (a.finished + b.finished) / 2 : sim.time,
    margin: finish * Math.abs(a.finished - b.finished),
    blueWin: finish * Number(a.finished < b.finished),
    redWin: finish * Number(b.finished < a.finished),
    passes,
    leadChange: Number(passes > 0),
    lateChange: Number(latePasses > 0),
    comeback: Number(finish && firstLapLeader.finished > Math.min(a.finished, b.finished)),
    carContact: Number(contacts > 0),
    contacts,
    corrections,
    wallContact: Number(wallStrikes > 0),
    wallStrikes,
    grassSeconds,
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
    margin: mean('margin'),
    passes: mean('passes'),
    leadChange: mean('leadChange'),
    lateChange: mean('lateChange'),
    comeback: mean('comeback'),
    carContact: mean('carContact'),
    contacts: mean('contacts'),
    corrections: mean('corrections'),
    wallContact: mean('wallContact'),
    wallStrikes: mean('wallStrikes'),
    grassSeconds: mean('grassSeconds'),
  }
}
