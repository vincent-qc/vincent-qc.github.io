import { local } from '../../little-worlds/physics.mjs'
import { visible } from '../recurrent/env.mjs'
import { flood } from './arena.mjs'

const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const routes = Array.from({ length: 12 }, (_, i) => [
  Math.cos((i * Math.PI) / 6),
  Math.sin((i * Math.PI) / 6),
])

// A short, reachable dash, or hold cover. One decision lasts 0.8 seconds.
export function escapes(w, a, red, center, peer) {
  const solids = [...w.pieces, ...w.stones, ...w.ramps]
  const options = []
  for (const [dx, dz] of [[0, 0], ...routes]) {
    const q = { x: a.x + dx * 2.75, z: a.z + dz * 2.75, y: 0 }
    const stay = !dx && !dz
    if (
      !stay &&
      (Math.max(Math.abs(q.x), Math.abs(q.z)) > 11.25 ||
        !visible(w, a, q) ||
        solids.some((p) => local(p, q).gap < 1.12) ||
        w.actors.some((b) => a !== b && d(q, b) < 2.27))
    )
      continue
    const danger = red.filter((s) => visible(w, s, q, 10)).length
    const near = Math.min(...red.map((s) => d(s, a)))
    const far = Math.min(...red.map((s) => d(s, q)))
    const travel = d(q, center)
    options.push({
      ...q,
      f: Array(12)
        .fill(0)
        .concat([
          +stay,
          danger,
          (far - near) / 3,
          travel / 10,
          +(d(q, peer) < 2.5),
          +(stay && near < 5),
        ]),
    })
  }
  return options
}

export function route(w, a, b) {
  const map = { ...w, actors: [w.actors[0], w.actors[1], a] }
  return flood(map, 0.55, false).waypoint(b) ?? b
}
