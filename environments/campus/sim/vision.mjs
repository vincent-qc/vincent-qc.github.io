import { tile } from '../../lib/sim/grid.mjs'
import { benchFront, eye, half, layoutFor, radius } from './layout.mjs'

export const fieldOfView = (role) => (role === 'hider' ? 160 : 120)
export const rayCount = 129
export const seekerRange = 3 * tile
function circleDistance(p, dx, dz, center, r) {
  const x = center.x - p.x,
    z = center.z - p.z
  const along = x * dx + z * dz,
    cross = x * dz - z * dx
  if (along <= 0 || Math.abs(cross) > r + 1e-9) return Infinity
  return Math.max(0, along - Math.sqrt(Math.max(0, r * r - cross * cross)))
}
function wallDistance(p, dx, dz, b) {
  // Parallel rays on an edge should not produce 0/0.
  if (!dx && (p.x < b.x || p.x > b.X)) return Infinity
  if (!dz && (p.z < b.z || p.z > b.Z)) return Infinity
  const x0 = dx ? (b.x - p.x) / dx : -Infinity,
    x1 = dx ? (b.X - p.x) / dx : Infinity
  const z0 = dz ? (b.z - p.z) / dz : -Infinity,
    z1 = dz ? (b.Z - p.z) / dz : Infinity
  const near = Math.max(Math.min(x0, x1), Math.min(z0, z1))
  return near >= 0 && near <= Math.min(Math.max(x0, x1), Math.max(z0, z1))
    ? near
    : Infinity
}

export function visibility(p, heading, role = 'seeker') {
  const { cover, withRails, trees } = layoutFor(p)
  const walls = p.y > 0 ? withRails : cover
  const bench = p.cornerProps?.some((t) => t.kind === 'bench')
  const y = p.y + eye
  const arc = (fieldOfView(role) * Math.PI) / 180
  return Array.from({ length: rayCount }, (_, i) => {
    const a = heading + (0.5 - i / (rayCount - 1)) * arc
    const dx = Math.sin(a),
      dz = Math.cos(a)
    let dist = Math.min(
      role === 'hider' ? Infinity : seekerRange,
      dx ? (Math.sign(dx) * half - p.x) / dx : Infinity,
      dz ? (Math.sign(dz) * half - p.z) / dz : Infinity,
    )
    if (bench && dx + dz > 0)
      dist = Math.min(dist, (benchFront - p.x - p.z) / (dx + dz))
    for (const t of trees)
      dist = Math.min(dist, circleDistance(p, dx, dz, t, t.crownRadius))
    for (const b of walls) dist = Math.min(dist, wallDistance(p, dx, dz, b))
    return [p.x + dx * dist, y, p.z + dz * dist]
  })
}

// Both roles receive only line-of-sight hits, ordered by ray.
export function observe(
  p,
  heading,
  role,
  opponents = [],
  points = visibility(p, heading, role),
  hitIds,
) {
  const { rails } = layoutFor(p)
  const distances = new Float32Array(points.length)
  const opponentHits = new Uint8Array(points.length)
  // Optional one-based body indices for associating a sighting across decisions.
  hitIds?.fill(0)
  const sleeperProximity = new Float32Array(3)
  points.forEach(([x, , z], i) => {
    let distance = Math.hypot(x - p.x, z - p.z)
    const dx = (x - p.x) / distance,
      dz = (z - p.z) / distance
    let sleeper = false
    for (let j = 0; j < opponents.length; j++) {
      const other = opponents[j]
      const hit = circleDistance(p, dx, dz, other, radius)
      if (hit < distance) {
        // A ground ray can pass under a parapet to a ground target, but
        // cannot see a dragon on the deck through the same parapet.
        if (
          p.y <= 0 &&
          other.y > 0 &&
          rails.some((b) => wallDistance(p, dx, dz, b) <= hit)
        )
          continue
        distance = hit
        sleeper = !!other.caught
        opponentHits[i] = sleeper ? 0 : 1
        if (hitIds) hitIds[i] = sleeper ? 0 : j + 1
      }
    }
    if (sleeper) {
      // Pool only the closest visible surface in each third of the field of view.
      const sector = Math.floor((i * 3) / points.length)
      sleeperProximity[sector] = Math.max(
        sleeperProximity[sector],
        tile / (tile + distance),
      )
    }
    distances[i] = distance
  })
  return { distances, opponentHits, sleeperProximity }
}
