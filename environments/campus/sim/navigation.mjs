import { dragonHeight } from './bodies.mjs'
import { tile } from '../../lib/sim/grid.mjs'
import {
  flights,
  groundHeight,
  half,
  level,
  radius,
  layouts,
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
// Only rasterize floors for layouts that have actually been visited.
const ground = [], elevated = []
function floorFor(variant, upper) {
  const floors = upper ? elevated : ground
  return floors[variant] ??= plane(upper, layouts[variant])
}
function index(x, z) {
  if (Math.abs(x) >= half || Math.abs(z) >= half) return -1
  return Math.floor((z + half) / pitch) * side + Math.floor((x + half) / pitch)
}
export function surface(x, z, upper = false, variant = 0) {
  const { heights, clearance } = floorFor(variant, upper)
  const k = index(x, z)
  const height = heights[k] ?? -1
  return {
    height: clearance[k] && height <= 0 ? groundHeight(x, z) : height,
    clearance: (clearance[k] ?? 0) * pitch,
  }
}
