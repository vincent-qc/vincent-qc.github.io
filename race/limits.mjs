import { banks } from './banks.mjs'
import { paved, tile, world } from './env.mjs'
import { border, roadSections, surfaces } from './tiles.mjs'

// Cache the same geometry for repeated training runs on one map.
const cache = new WeakMap()

export function limits(track) {
  if (cache.has(track)) return cache.get(track)
  const patches = surfaces(track)
  const { shore } = banks(track, patches, -2)
  const segments = []
  const half = tile / 2
  // Each road cell includes its grass shoulders. Include the borrowed
  // triangular portions of neighboring cells on diagonals.
  const drivable = (cell) =>
    cell && (paved(cell) || patches.get(cell).edge.length || patches.get(cell).road.length)
  for (const c of track.cells) {
    if (!drivable(c) || c.kind === 'bridge') continue
    const i = track.tiles.indexOf(c)
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      const other = track.at(c.x + dx, c.z + dz)
      if (other?.kind === 'bridge') continue
      if (drivable(other)) {
        // Two parallel arms may touch without being connected. Keep
        // one divider down their shared side, ending at the hairpin.
        const j = track.tiles.indexOf(other)
        if (i < 0 || j < 0 || i >= j || j - i === 1 || j - i === track.tiles.length - 1) continue
      } else if (other?.kind === 'water') continue // exact coastline below
      const x = world(c.x) + dx * half,
        z = world(c.z) + dz * half
      segments.push([x - dz * half, z + dx * half, x + dz * half, z - dx * half])
    }
  }
  // The bay banks run through some of the diagonal half tiles. Merge
  // collinear samples, leaving the opening across each bridge approach.
  const { x, z } = track.pose(track.bridge)
  const end = 1.5 * tile,
    rail = 1.22
  const coast = []
  function bank(x1, z1, x2, z2) {
    const last = coast.at(-1)
    if (
      last &&
      last[2] === x1 &&
      last[3] === z1 &&
      Math.abs((last[2] - last[0]) * (z2 - z1) - (last[3] - last[1]) * (x2 - x1)) < 1e-7
    ) {
      last[2] = x2
      last[3] = z2
    } else coast.push([x1, z1, x2, z2])
  }
  for (let i = 1; i < shore.length; i++) {
    const [u, , v] = shore[i - 1],
      [s, , t] = shore[i]
    if (
      Math.abs(v - z) <= end + 1e-6 &&
      Math.abs(t - v) < 1e-6 &&
      Math.max(u, s) > x - rail &&
      Math.min(u, s) < x + rail
    ) {
      if (Math.abs(u - x) > rail) bank(u, v, x + Math.sign(u - x) * rail, v)
      if (Math.abs(s - x) > rail) bank(x + Math.sign(s - x) * rail, t, s, t)
    } else bank(u, v, s, t)
  }
  segments.push(...coast)
  for (const side of [x - rail, x + rail]) segments.push([side, z - end, side, z + end])

  // Test wheel contact patches against the actual polygon strips including
  // the gray curb.
  const strips = Array.from(roadSections(track), ({ a, b }) => {
    const points = [a(-border), a(border), b(border), b(-border)]
    return points.map(([u, v], i) => {
      const [s, t] = points[(i + 1) % 4]
      return [v - t, s - u, u * t - v * s]
    })
  })
  function onRoad(x, z) {
    for (const edges of strips) {
      let inside = true
      for (const e of edges)
        if (e[0] * x + e[1] * z + e[2] > 1e-8) {
          inside = false
          break
        }
      if (inside) return true
    }
    return false
  }
  const result = { segments, onRoad }
  cache.set(track, result)
  return result
}
