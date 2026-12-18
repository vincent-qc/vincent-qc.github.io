import { clearance } from './arena.mjs'
import { core } from '../../little-worlds/physics.mjs'
import { targets, endpointGoal } from './relative.mjs'
import { yawError } from './placement.mjs'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const body = (p) => {
  if (p.fixed) return p
  const [width, depth] = core(p)
  return { ...p, width, depth }
}

// A policy option chooses a face. Resolve that face against actual endpoints,
// including corners, straight extensions and bridges between two anchors.
export function joinGoal(w, center, p, face) {
  const anchors = [...w.stones, ...w.pieces.filter((q) => q !== p && q.lock)]
  const candidates = [endpointGoal(w, p, face), ...targets(w, center, p, [face]), face]
  // Pivot around each exposed end. Offset the hinge by the actual face
  // thickness and leave enough room for the solid contact shapes.
  for (const q of anchors) {
    if (distance(q, face) > 6) continue
    const along = { x: Math.cos(q.yaw), z: -Math.sin(q.yaw) }
    for (const sign of [-1, 1]) {
      for (const delta of [0, 0.12, -0.12, 0.24, -0.24]) {
        const yaw = face.yaw + delta
        const dir = { x: Math.cos(yaw), z: -Math.sin(yaw) }
        const parallel = Math.abs(Math.cos(q.yaw - yaw)) > 0.7
        const pivot = (q.width / 2 - (parallel ? 0 : 0.35)) * sign
        const reach = p.width / 2 + (parallel ? -0.12 : q.depth / 2 - 0.12)
        for (const end of [-1, 1]) {
          candidates.push({
            ...face,
            yaw,
            x: q.x + pivot * along.x + end * reach * dir.x,
            z: q.z + pivot * along.z + end * reach * dir.z,
          })
        }
      }
      if (Math.abs(Math.cos(q.yaw - face.yaw)) < 0.3) {
        const edge = sign * ((q.width + p.depth) / 2 - 0.025)
        for (const end of [-1, 1]) {
          const reach = end * (p.width / 2 + 0.1)
          candidates.push({
            ...face,
            x: q.x + edge * along.x + reach * Math.cos(face.yaw),
            z: q.z + edge * along.z - reach * Math.sin(face.yaw),
          })
        }
      }
    }
  }
  let best = face,
    score = -Infinity
  for (const goal of candidates) {
    if (!goal || distance(goal, face) > 1.9 || Math.abs(yawError(goal.yaw, face.yaw)) > 0.46) continue
    const pose = { ...p, ...goal }
    if (distance(goal, center) < 1.65) continue
    if (anchors.some((q) => clearance(body(pose), body(q)) < -0.005)) continue
    const gaps = anchors.map((q) => clearance(pose, q)).sort((a, b) => a - b)
    const contacts = gaps.filter((g) => g <= 0.04).length
    if (contacts === 0) continue
    const value =
      contacts * 4 -
      distance(goal, face) -
      Math.abs(yawError(goal.yaw, face.yaw)) -
      0.35 * Math.min(3, gaps[1] ?? 3)
    if (value > score) {
      score = value
      best = { ...goal, anchored: true, contacts }
    }
  }
  return best
}
