import { halfSpan } from './tiles.mjs'
import { lineOffset } from './physics.mjs'

export const decisionTicks = 6
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// Measure everything relative to the local road. No absolute map or player
// identifiers. The same policy sees an empty list in solo mode.
export function observe(track, cars, car) {
  const s = track.start + lineOffset + car.progress
  const p = track.pose(s)
  const x = Math.cos(p.a),
    z = Math.sin(p.a)
  const offset = (car.z - p.z) * x - (car.x - p.x) * z
  const speed = car.vx * x + car.vz * z
  const opponents = []
  for (const other of cars) {
    if (other === car) continue
    const d = other.progress - car.progress
    const gap = d - track.length * Math.round(d / track.length)
    const q = track.pose(s + gap),
      u = Math.cos(q.a),
      v = Math.sin(q.a)
    opponents.push({
      gap,
      side: (other.z - q.z) * u - (other.x - q.x) * v - offset,
      closing: speed - other.vx * u - other.vz * v,
    })
  }
  // Tangent changes and centerline points at half-unit intervals.
  const road = []
  for (let i = 0; i <= 22; i++) {
    const q = track.pose(s + i / 2)
    road.push({
      forward: (q.x - p.x) * x + (q.z - p.z) * z,
      side: (q.z - p.z) * x - (q.x - p.x) * z,
      angle: wrap(q.a - p.a),
    })
  }
  const delta = track.bridge - s
  const bridgeEntry = delta - track.length * Math.round(delta / track.length) - halfSpan
  return {
    speed,
    offset,
    heading: wrap(car.a - p.a),
    yaw: car.yaw,
    road,
    opponents,
    bridgeEntry,
  }
}
