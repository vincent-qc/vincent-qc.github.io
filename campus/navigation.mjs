import { bodyClearance, dragonHeight } from './bodies.mjs'
import { tile } from '../race-themes/grid.mjs'
import {
  flights,
  groundHeight,
  half,
  level,
  radius,
  layouts,
  layoutIndex,
} from './layout.mjs'

// Rasterize once, in world coordinates. The two planes overlap at the bridge.
// Stair treads connect both planes and retain their actual surface heights.
const resolution = 32
const pitch = tile / resolution
const side = Math.round((2 * half) / pitch)
const contains = (b, x, z, r = 0) =>
  x >= b.x - r && x <= b.X + r && z >= b.z - r && z <= b.Z + r
const rise = flights[0][0].top
function plane(upper, { solids, flights, trees }) {
  const steps = flights.flat()
  const walls = solids.filter((b) => b.kind !== 'step')
  const heights = new Float32Array(side * side).fill(-1)
  const clearance = new Float32Array(side * side)
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const k = j * side + i,
        x = (i + 0.5) * pitch - half,
        z = (j + 0.5) * pitch - half
      const stair = steps.find((b) => contains(b, x, z))
      if (
        upper &&
        !stair &&
        !walls.some((b) => b.top === level && contains(b, x, z))
      )
        continue
      const y = stair?.top ?? (upper ? level : groundHeight(x, z))
      if (
        !upper &&
        !stair &&
        steps.some((b) => b.top > 2 * rise && contains(b, x, z, radius))
      )
        continue
      if (
        walls.some(
          (b) =>
            b.top > y + (b.top === level ? 2 * rise + 0.001 : 0.2) &&
            b.bottom < y + dragonHeight &&
            contains(b, x, z, radius),
        )
      )
        continue
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < radius + t.radius))
        continue
      heights[k] = y
      clearance[k] = Math.min(i, j, side - 1 - i, side - 1 - j, 16)
    }
  // Two distance-transform passes measure free space after accounting for body width.
  for (const d of [1, -1]) {
    for (
      let k = d > 0 ? side + 1 : heights.length - side - 2;
      k >= side + 1 && k < heights.length - side - 1;
      k += d
    ) {
      if (!clearance[k]) continue
      const prev = k - d * side
      clearance[k] = Math.min(
        clearance[k],
        clearance[k - d] + 1,
        clearance[prev] + 1,
        clearance[prev - 1] + Math.SQRT2,
        clearance[prev + 1] + Math.SQRT2,
      )
    }
  }
  return { heights, clearance }
}
const ground = layouts.map((map) => plane(false, map))
const elevated = layouts.map((map) => plane(true, map))
function index(x, z) {
  if (Math.abs(x) >= half || Math.abs(z) >= half) return -1
  return Math.floor((z + half) / pitch) * side + Math.floor((x + half) / pitch)
}
export function surface(x, z, upper = false, variant = 0) {
  const { heights, clearance } = (upper ? elevated : ground)[variant]
  const k = index(x, z)
  const height = heights[k] ?? -1
  return {
    height: clearance[k] && height <= 0 ? groundHeight(x, z) : height,
    clearance: (clearance[k] ?? 0) * pitch,
  }
}
const landings = layouts.map(({ flights }) =>
  flights.flatMap((flight) => {
    const a = flight[0],
      b = flight.at(-1)
    const x = (a.x + a.X) / 2,
      z = (a.z + a.Z) / 2
    return a.Z === b.Z
      ? [
          [a.x, z],
          [b.X, z],
        ]
      : [
          [x, a.Z],
          [x, b.z],
        ]
  }),
)
// Body-frame top-down patch. Sample the immediate approach more densely than
// distant cover. Rows run from behind the dragon to two tiles ahead.
const rows = [-0.35, 0, 0.15, 0.32, 0.58, 1, 2].map((v) => v * tile)
const cols = [-0.85, -0.32, -0.14, 0, 0.14, 0.32, 0.85].map((v) => v * tile)
export function mapPreview(p, hiders, out, visit) {
  const sin = Math.sin(p.heading),
    cos = Math.cos(p.heading)
  const variant = layoutIndex(p)
  const entrances = landings[variant]
  const { heights, clearance } = (p.y >= level / 2 ? elevated : ground)[variant]
  const sleeper = hiders.find((h) => h.caught && h !== p)
  let n = 0,
    depth = 49
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 7; i++) {
      const x = p.x + rows[j] * sin + cols[i] * cos,
        z = p.z + rows[j] * cos - cols[i] * sin
      const k = index(x, z)
      const y = heights[k] ?? -1
      let room = (clearance[k] ?? 0) * pitch
      if (sleeper)
        room = Math.min(
          room,
          Math.max(0, bodyClearance({ x, y, z }, { x, y, z }, sleeper)),
        )
      out[n++] = !room ? -1 : Math.min(1, room / (0.4 * tile))
      if (visit) visit(n - 1, x, y, z, out[n - 1])
      if (j >= 2 && j <= 4 && i >= 2 && i <= 4)
        out[depth++] = clearance[k] ? (y - p.y) / level : 0
    }
  for (const [tx, tz] of entrances) {
    const dx = tx - p.x,
      dz = tz - p.z,
      scale = tile + Math.hypot(dx, dz)
    out[depth++] = (dx * cos - dz * sin) / scale
    out[depth++] = (dx * sin + dz * cos) / scale
  }
  if (sleeper) {
    const dx = sleeper.x - p.x,
      dz = sleeper.z - p.z,
      scale = radius + Math.hypot(dx, dz)
    out[73] = (dx * cos - dz * sin) / scale
    out[74] = (dx * sin + dz * cos) / scale
    out[75] = (sleeper.y - p.y) / level
  }
}
