// Body dimensions were fitted at 0.81. Keep the mesh, contact volumes and
// navigation probes at a single scale across the site and the Python worker.
export const dragonScale = 0.87
export const sizeRatio = dragonScale / 0.81
export const dragonHeight = 1.15 * sizeRatio

// The torso includes folded wings. Smaller lobes follow the snout and tail.
// The model faces +Z at heading zero. Cosmetic tips are free to animate.
export const parts = [
  { offset: 0, radius: 0.58 },
  { offset: 0.44, radius: 0.5 },
  { offset: -0.68, radius: 0.36 },
].map(({ offset, radius }) => ({
  offset: offset * sizeRatio,
  radius: radius * sizeRatio,
}))
export const reach = Math.max(
  ...parts.map((b) => Math.abs(b.offset) + b.radius),
)
// On stairs an offset in height reduces the required horizontal separation.
// At a full floor of separation even the largest lobes clear each other.
const verticalScale = 0.75
const height = (2 * parts[0].radius) / verticalScale

// Return the deepest contact, with the normal pointing from b toward a.
// Height separates the deck from the underpass and allows staggered stair poses.
export function bodyContact(a, b) {
  const x = a.x - b.x,
    z = a.z - b.z
  if (x * x + z * z >= 4 * reach * reach || Math.abs(a.y - b.y) >= height)
    return null
  const sa = Math.sin(a.heading ?? 0),
    ca = Math.cos(a.heading ?? 0)
  const sb = Math.sin(b.heading ?? 0),
    cb = Math.cos(b.heading ?? 0)
  const dy = verticalScale * (a.y - b.y)
  let best = null
  for (const u of parts)
    for (const v of parts) {
      const dx = x + sa * u.offset - sb * v.offset,
        dz = z + ca * u.offset - cb * v.offset
      const r = u.radius + v.radius
      const horizontal = r * r - dy * dy
      const d2 = dx * dx + dz * dz
      if (d2 >= horizontal) continue
      const d = Math.sqrt(d2),
        depth = Math.sqrt(horizontal) - d
      if (!best || depth > best.depth)
        best = { nx: d ? dx / d : 1, nz: d ? dz / d : 0, depth }
    }
  return best
}

// Minimum clearance along a segment for a moving dragon's center. Reserve
// turning room around the same stationary lobes used by the contact solver.
export function bodyClearance(a, b, other) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    dy = (b.y - a.y) * verticalScale
  const length2 = dx * dx + dz * dz + dy * dy
  const sin = Math.sin(other.heading ?? 0),
    cos = Math.cos(other.heading ?? 0)
  let gap = Infinity
  for (const { offset, radius } of parts) {
    const x = other.x + offset * sin - a.x,
      z = other.z + offset * cos - a.z,
      y = (other.y - a.y) * verticalScale
    const t = length2
      ? Math.max(0, Math.min(1, (x * dx + z * dz + y * dy) / length2))
      : 0
    gap = Math.min(
      gap,
      Math.hypot(x - t * dx, z - t * dz, y - t * dy) - radius - parts[0].radius,
    )
  }
  return gap
}
