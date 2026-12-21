import { flood } from '../build/arena.mjs'
import { visible } from '../recurrent/env.mjs'
import { routes, prep, world } from './world.mjs'
import { dist, wrap, grip, plans } from './plan.mjs'
export function drive(a, p, gain = 4) {
  const k = Math.min(gain, 5.4 / (dist(a, p) || 1))
  return { x: (p.x - a.x) * k, z: (p.z - a.z) * k }
}
export function builder(sim, id, { jobs, seat }) {
  const { w } = sim,
    a = w.actors[id]
  let waypoint
  return () => {
    const job = jobs.find((j) => !j.p.lock)
    if (!job) return drive(a, seat)
    const { p } = job
    if (!a.held) {
      const q = grip(job)
      if (dist(a, q) < 0.28 && sim.nearest(a) === p) return { op: 'grab' }
      if (dist(a, q) > 1.1) {
        if (!waypoint || sim.tick % 3 === 0 || dist(a, waypoint) < 0.35) {
          const paths = flood({ ...w, actors: [...w.actors.slice(0, 2), a] }, 0.4, false)
          waypoint = paths.waypoint(q, w.quad)
        }
        if (waypoint && dist(a, waypoint) > 0.32) return drive(a, waypoint, 7)
      }
      return drive(a, q)
    }
    const theta = wrap(job.yaw - p.yaw)
    const v = sim.motion(p)
    if (dist(p, job) < 0.14 && Math.abs(theta) < 0.025 && Math.hypot(v.x, v.z) < 0.06)
      return { op: 'lock' }
    if (dist(p, job) < 0.035 && Math.abs(theta) < 0.008) return { op: 'lock' }
    return { ...drive(p, job, 3), angular: 3 * theta }
  }
}

export function builders(sim, teams) {
  return teams.map(({ jobs, seat }, i) =>
    builder(sim, i, { seat, jobs: jobs.map((j) => ({ ...j, p: sim.w.pieces[j.index] })) }),
  )
}
export function measure(w) {
  const locks = w.pieces.filter((p) => p.lock).length
  const closed = [2, 3].every((i) => routes(w, i).closed)
  const seen = w.actors.slice(2).some((s) => w.actors.slice(0, 2).some((a) => visible(w, s, a)))
  return { locks, closed, seen }
}
// Budgeted model-based search. Roll out the same continuous controller and
// collision engine used in play. No simulated pose is copied into the live world.
export function choose(seed, scatter = true, budget = 16) {
  const candidates = plans(world(seed, scatter).w)
  const tried = new Set()
  let best,
    attempts = 0
  for (const candidate of candidates) {
    const teams = candidate.teams.map(({ jobs, seat }) => ({
      jobs: attempts % 2 ? [...jobs].reverse() : jobs,
      seat,
    }))
    const key = teams
      .map((t) => t.jobs.map((j) => [j.index, j.x.toFixed(1), j.z.toFixed(1)]).join())
      .join()
    if (tried.has(key)) continue
    tried.add(key)
    const sim = world(seed, scatter),
      bots = builders(sim, teams)
    for (let t = 0; t < prep; t++) sim.step(bots.map((f) => f()))
    const { locks, closed, seen } = measure(sim.w)
    const score = locks + 5 * closed - 3 * seen
    if (!best || score > best.score) best = { teams, score }
    attempts++
    if (score === 9 || attempts >= budget) break
  }
  return { ...best, attempts }
}
