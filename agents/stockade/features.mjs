import { plans, grip, wrap, dist } from './plan.mjs'
import { flood } from '../build/arena.mjs'

export function options(w) {
  return plans(w)
    .slice(0, 8)
    .map(({ teams, cost }) => {
      const features = [cost / 50]
      for (const [{ jobs }, a] of teams.map((team, i) => [team, w.actors[i]])) {
        features.push(dist(a, grip(jobs[0])) / 10)
        for (const j of jobs) {
          const q = grip(j)
          features.push(
            dist(j.p, j) / 10,
            Math.abs(wrap(j.p.yaw - j.yaw)),
            j.cost / 20,
            Math.max(Math.abs(q.x), Math.abs(q.z)) / 10,
            dist(a, q) / 10,
          )
        }
      }
      return { teams, features }
    })
}
// Geometric observations use only the selected job and the current physical state.
export function sensor(sim, i, team) {
  const { w } = sim,
    a = w.actors[i]
  let waypoint
  return () => {
    const job = team.jobs.find((j) => !j.p.lock)
    const p = job?.p,
      holding = !!a.held
    let q = job ? grip(job) : team.seat
    let route = 0
    if (job && !holding && dist(a, q) > 1.1) {
      if (!waypoint || sim.tick % 3 === 0 || dist(a, waypoint) < 0.35) {
        waypoint = flood({ ...w, actors: [...w.actors.slice(0, 2), a] }, 0.4, false).waypoint(
          q,
          w.quad,
        )
      }
      if (waypoint && dist(a, waypoint) > 0.32) {
        q = waypoint
        route = 1
      }
    }
    const origin = holding ? p : a,
      target = holding ? job : q
    const v = holding ? sim.motion(p) : null
    return [
      target.x - origin.x,
      target.z - origin.z,
      holding ? wrap(job.yaw - p.yaw) : 0,
      +holding,
      route,
      job && !holding && sim.nearest(a) === p ? 1 : 0,
      v ? Math.hypot(v.x, v.z) : 0,
    ]
  }
}
