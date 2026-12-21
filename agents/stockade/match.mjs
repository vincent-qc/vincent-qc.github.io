import { flood } from '../build/arena.mjs'
import { visible } from '../recurrent/env.mjs'
import { local } from '../../little-worlds/physics.mjs'
import { world, prep, end, dt } from './world.mjs'
import { choose, builders, measure, drive } from './control.mjs'
import { dist } from './plan.mjs'

// Shared map of last observation times. No hider coordinates in the search policy.
function patrol(w) {
  const spots = []
  const span = w.quad ? 11 : 9
  for (let x = -span; x <= span; x += 2)
    for (let z = w.quad ? -11 : -7; z <= span; z += 2) spots.push({ x, z, y: 0, last: -100 })
  const goals = []
  return (tick) => {
    const red = w.actors.slice(2)
    for (const p of spots) if (red.some((a) => visible(w, a, p))) p.last = tick
    return red.map((a, i) => {
      const paths = flood({ ...w, actors: [a, a, a] }, 0.4, false)
      if (!goals[i] || tick % 10 === 0 || dist(a, goals[i]) < 1 || !paths.accessible(goals[i])) {
        let best = -Infinity
        for (const p of spots) {
          if (!paths.accessible(p)) continue
          const score = -p.last - 2 * paths.cost(p) + (goals[1 - i] ? dist(p, goals[1 - i]) : 0)
          if (score > best) {
            goals[i] = p
            best = score
          }
        }
      }
      const q = goals[i] && paths.waypoint(goals[i], w.quad)
      return q ? drive(a, q, 7) : {}
    })
  }
}

// Full-state hiders can dodge even when building is disabled.
function evade(w, a) {
  const red = w.actors.slice(2)
  let best = -Infinity,
    move = {}
  for (let i = 0; i <= 16; i++) {
    const x = i === 16 ? 0 : Math.cos((i * Math.PI) / 8),
      z = i === 16 ? 0 : Math.sin((i * Math.PI) / 8)
    const p = { x: a.x + 1.25 * x, z: a.z + 1.25 * z, y: 0 }
    if (
      Math.max(Math.abs(p.x), Math.abs(p.z)) > (w.limit ?? 11) - 1.15 ||
      [...w.pieces, ...w.stones].some((q) => local(q, p).gap < 1.15)
    )
      continue
    const score = Math.min(...red.map((s) => dist(p, s) - (visible(w, s, p) ? 12 : 0)))
    if (score > best) {
      best = score
      move = { x: 5 * x, z: 5 * z }
    }
  }
  return move
}

export function match(seed, { scatter = true, budget = 16, mode = 'build', student } = {}) {
  const sim = world(seed, scatter),
    { w } = sim
  const strategy = student || mode === 'evade' ? null : choose(seed, scatter, budget)
  const blue = student ? student(sim) : strategy ? builders(sim, strategy.teams) : null
  const search = patrol(w)
  const result = { attempts: strategy?.attempts ?? 0, hidden: 0 }
  function step() {
    const t = sim.tick
    if (t >= end) return
    if (t < prep && blue) sim.step(blue.map((bot) => bot()))
    else {
      const commands = w.actors.slice(0, 2).map((a) => (a.found ? {} : evade(w, a)))
      if (t >= prep) commands.push(...search(t))
      sim.step(commands)
    }
    if (sim.tick === prep) {
      Object.assign(result, measure(w))
      if (mode === 'transparent') for (const p of w.pieces) p.transparent = true
    }
    if (t >= prep) {
      const remaining = w.actors.slice(0, 2).filter((a) => !a.found).length
      result.hidden += remaining / (2 * (end - prep))
      result.won = remaining > 0
      result.both = remaining === 2
    }
  }
  return { sim, step, result }
}

export function replay(seed, scatter, student) {
  const { sim, step } = match(seed, { scatter, student }),
    view = structuredClone(sim.w)
  const source = [...sim.w.actors, ...sim.w.pieces, ...sim.w.ramps],
    display = [...view.actors, ...view.pieces, ...view.ramps]
  const previous = source.map(({ x, z, yaw, heading, speed }) => ({ x, z, yaw, heading, speed }))
  return {
    view,
    duration: end * dt + 2,
    sample(time) {
      while (sim.tick < Math.min(end, Math.ceil(time / dt))) {
        source.forEach(({ x, z, yaw, heading, speed }, i) =>
          Object.assign(previous[i], { x, z, yaw, heading, speed }),
        )
        step()
      }
      const blend = Math.min(1, Math.max(0, time / dt - sim.tick + 1))
      source.forEach((p, i) => {
        const old = previous[i],
          q = display[i]
        Object.assign(q, p)
        for (const key of i < 4 ? ['x', 'z'] : ['x', 'z', 'yaw'])
          q[key] = old[key] + (p[key] - old[key]) * blend
        if (i < 4 && view.quad) {
          const turn = p.heading - old.heading
          q.heading = old.heading + blend * Math.atan2(Math.sin(turn), Math.cos(turn))
          q.speed = old.speed + blend * (p.speed - old.speed)
        }
        if (i < 4 && sim.tick === end) q.speed = 0
      })
      const alive = view.actors.slice(0, 2).filter((a) => !a.found).length
      if (sim.tick < prep)
        return `Building · ${view.pieces.filter((p) => p.lock).length}/4 locked · ${Math.ceil((prep - sim.tick) * dt)}s`
      if (sim.tick === end || !alive)
        return alive ? `Hiders win · ${alive} hidden` : 'Seekers win · both found'
      return `Searching · ${alive} hidden · ${Math.ceil((end - sim.tick) * dt)}s`
    },
  }
}
