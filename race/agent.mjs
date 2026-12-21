import { lineOffset } from './physics.mjs'

export const decisionTicks = 6
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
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
    if (other.finished && !car.finished) continue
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
      curve: q.k,
    })
  }
  return { speed, offset, heading: wrap(car.a - p.a), yaw: car.yaw, road, opponents }
}

// A structured continuous policy. The solo stage learns steering response,
// lookahead, corner speeds, braking distance and throttle from rollouts.
// Self-play optimizes these jointly with symmetric pooling over competitors.
export function policy(obs, w) {
  const { speed, offset, heading, yaw, road, opponents } = obs
  let target = w[0],
    line = 0
  for (let i = 0; i < road.length; i++) {
    const k = Math.abs(road[i].curve)
    if (!k) continue
    const corner = w[1] * Math.sqrt(0.658 / k)
    const d = Math.max(0, i / 2 - w[2] - w[3] * Math.max(0, speed))
    target = Math.min(target, Math.sqrt(corner ** 2 + 2 * w[4] * d))
  }
  if (w.length > 11 && opponents.length) {
    const bend = road.findIndex((q) => Math.abs(q.curve) > 0.1)
    const direction = bend < 0 ? 0 : Math.sign(road[bend].curve)
    const nearTurn = bend < 0 ? 0 : clamp((w[11] - bend / 2) / 2)
    let caution = 0
    for (const { gap, side, closing } of opponents) {
      // A rival behind the rear bumper has no influence on the line.
      const overlap = clamp((gap + 2.25) / 0.65) * clamp((w[12] - gap) / 0.9)
      const otherSpeed = speed - closing
      // At high closing speed, start moving to the clear side well
      // before reaching a slow car. Its lane matters even mid-corner.
      if (otherSpeed < 1.4 && (gap > 0.5 || speed > 1.5) && gap > -2 && gap < w[21]) {
        line = -Math.sign(side + offset || side || 1) * w[22] * clamp((w[21] - gap) / 1.5)
        target = Math.min(target, w[23] + Math.max(0, gap - 3) * w[24])
        continue
      }
      // Set up on the inside while closing on a centered car. Once
      // alongside, commit to the current side until the pass is clear.
      const beside =
        gap > 1.65 && Math.abs(side) < 0.32
          ? direction || Math.sign(offset) || 1
          : Math.sign(-side || offset || direction || 1)
      const passing = clamp((closing - w[15]) * 0.5) + clamp((2 - otherSpeed) * 0.5)
      const outside = direction * beside < 0
      const adjacent = clamp((2.4 - gap) / 0.8)
      const avoid = overlap * Math.max(adjacent, clamp(passing))
      if (avoid > 0) {
        line += beside * w[14] * avoid
        // The tighter inside arc needs a lower corner speed. Let the
        // outside car carry speed while both cars leave passing room.
        caution = Math.max(caution, nearTurn * avoid * (outside ? w[18] : w[13]))
      }
      if (gap > 0.25 && gap < w[12]) {
        const trail = clamp((gap - 1.3) / 0.65 + (1 - Math.abs(side)) * 0.8)
        const headway = w[17] + Math.max(0, speed) * w[19]
        const follow = otherSpeed + w[16] * (gap - headway)
        const risk = trail * overlap * (1 - clamp((Math.abs(side) - 0.55) / 0.5))
        target = Math.min(target, Math.max(follow, w[20]) + (1 - risk) * w[0])
      }
    }
    target *= 1 - caution
  }
  // A long sight line cuts across the inside lane. Shorten the
  // steering preview while sharing a corner with another car.
  const preview = (w[5] + w[6] * Math.max(0, speed)) * (1 - 0.36 * Math.abs(line))
  const look = clamp(preview, 0.5, 4) * 2
  const i = Math.floor(look),
    t = look - i,
    a = road[i],
    b = road[i + 1]
  const ang = a.angle + t * wrap(b.angle - a.angle)
  const dx = a.forward + t * (b.forward - a.forward) - line * Math.sin(ang)
  const dz = a.side + t * (b.side - a.side) + line * Math.cos(ang) - offset
  const error = wrap(Math.atan2(dz, dx) - heading)
  const steering = clamp(w[7] * error - w[8] * yaw, -1, 1)
  return [steering, clamp(w[9] * (target - speed)), clamp(w[10] * (speed - target))]
}
