import { local } from '../../little-worlds/physics.mjs'
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const wrap = (t) => Math.atan2(Math.sin(2 * t), Math.cos(2 * t)) / 2
export function grip({ p, yaw, inward }) {
  const side = inward * Math.sign(Math.cos(p.yaw - yaw))
  return { x: p.x + side * 1.66 * Math.sin(p.yaw), z: p.z + side * 1.66 * Math.cos(p.yaw) }
}
// Score candidate work sites by estimated drag, turning and access to the inside face.
export function plans(w) {
  if (!w.quad) return rectanglePlans(w, w.pieces)
  const all = []
  // Try every four-piece subset. Longer pieces form the crossbars.
  for (let i = 0; i < w.pieces.length; i++)
    for (let j = i + 1; j < w.pieces.length; j++)
      for (let k = j + 1; k < w.pieces.length; k++)
        for (let l = k + 1; l < w.pieces.length; l++) {
          const pieces = [i, j, k, l].map((n) => w.pieces[n]).sort((a, b) => b.width - a.width)
          all.push(...rectanglePlans(w, pieces).slice(0, 8))
        }
  return all.sort((a, b) => a.cost - b.cost)
}
function rectanglePlans(w, pieces) {
  const [a0, a1, b0, b1] = pieces
  const out = []
  // The shorter crossbar must cover both ends. Side panels fit between them.
  const halfX = Math.min(a0.width, a1.width) / 2 - 0.5
  const halfZ = (b0.width + b1.width) / 4 + 0.405
  for (let k = -6; k < 6; k += w.quad ? 3 : 1) {
    const yaw = (k * Math.PI) / 12,
      c = Math.cos(yaw),
      s = Math.sin(yaw)
    for (const x of [-2, 0, 2])
      for (const z of w.quad ? [-2, 0, 2] : [-0.5, 1.5, 3.5]) {
        const at = (u, v) => ({ x: x + u * c + v * s, z: z + v * c - u * s })
        for (const swap of [0, 1])
          for (const flip of [0, 1]) {
            const jobs = pieces.map((p, i) => {
              const long = i < 2,
                sign = (i % 2) ^ (long ? swap : flip) ? 1 : -1
              const j = {
                index: w.pieces.indexOf(p),
                p,
                ...(long ? at(0, sign * halfZ) : at(sign * halfX, 0)),
                yaw: long ? yaw : yaw + Math.PI / 2,
                inward: -sign,
              }
              const q = grip(j)
              const length = dist(p, j)
              const offset = local(j, p)
              j.cost =
                length +
                2 * Math.abs(wrap(j.yaw - p.yaw)) +
                Math.abs(offset.x) * 0.6 +
                Math.max(0, offset.z * j.inward) * 3
              if (w.pieces.some((other) => other !== p && local(other, q).gap < 1.2)) j.cost += 8
              if (w.quad) {
                for (const wall of [...w.stones, ...w.ramps]) {
                  for (let u = -p.width / 2; u <= p.width / 2; u += 0.4) {
                    if (
                      local(wall, { x: j.x + u * Math.cos(j.yaw), z: j.z - u * Math.sin(j.yaw) })
                        .gap < 0.55
                    ) {
                      j.cost += 20
                      break
                    }
                  }
                }
              }
              return j
            })
            for (const a of [0, 1])
              for (const b of [2, 3]) {
                const teams = [a, 1 - a].map((i, id) => {
                  const j = id ? 5 - b : b
                  return { jobs: [jobs[i], jobs[j]], seat: at(-jobs[j].inward * 1.3, 0) }
                })
                const costs = teams.map(
                  ({ jobs: [l, r] }, id) =>
                    dist(w.actors[id], grip(l)) +
                    l.cost +
                    r.cost +
                    dist(at(0, -l.inward * 1.65), grip(r)),
                )
                out.push({ teams, cost: Math.max(...costs) + 0.4 * Math.min(...costs) })
              }
          }
      }
  }
  return out.sort((a, b) => a.cost - b.cost)
}
