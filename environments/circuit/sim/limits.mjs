import { banks, lagoonShore } from './banks.mjs'
import { obstacles } from './obstacles.mjs'
import { landscape } from './landscape.mjs'
import { boardWidth, paved, size, tile, world } from './env.mjs'
import {
  border,
  bridgeApproach,
  bridgeRail as rail,
  halfSpan as end,
  roadSections,
  surfaces,
} from './tiles.mjs'

// Cache the same geometry for repeated training runs on one map.
const cache = new WeakMap()

export function limits(track, theme = { id: 'sf' }) {
  const cached = cache.get(track)
  if (cached?.theme === theme.id) return cached
  const patches = surfaces(track)
  const { shore } = banks(track, patches, -2)
  // The outside is open all the way to the cliff. Continue the guard
  // across the full board perimeter, including lots with no road in them.
  const r = boardWidth / 2
  const segments = [
    [-r, -r, r, -r],
    [r, -r, r, r],
    [r, r, -r, r],
    [-r, r, -r, -r],
  ]
  const plan = track.sites && landscape(track, patches, theme)
  const lagoon = plan?.lagoon
  const solids = plan ? obstacles(track, plan, theme.id) : []
  if (lagoon) {
    const x = world(lagoon.x),
      z = world(lagoon.z)
    for (const [i, [u, v]] of lagoonShore.entries()) {
      const [a, b] = lagoonShore.at(i - 1)
      segments.push([x + a, z + b, x + u, z + v])
    }
  }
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
      if (!other || other.kind === 'bridge') continue
      if (drivable(other)) {
        // Two parallel arms may touch without being connected. Keep
        // one divider down their shared side, ending at the hairpin.
        const j = track.tiles.indexOf(other)
        if (i < 0 || j < 0 || i >= j || j - i === 1 || j - i === track.tiles.length - 1) continue
      } else {
        if (other.kind === 'water') continue // exact coastline below
        // A dry notch between two arms of a U is still an inside edge.
        // Only keep its divider when another arm faces us across the gap.
        let across = other
        while (across?.kind === 'grass' && !drivable(across))
          across = track.at(across.x + dx, across.z + dz)
        if (!drivable(across)) continue
      }
      const x = world(c.x) + dx * half,
        z = world(c.z) + dz * half
      // Give dry shoulders a little runoff. Taper back to the original
      // endpoints so the wall still joins adjacent dividers and shorelines.
      if (other?.kind === 'grass' && !drivable(other)) {
        const extra = tile * 0.05
        const along = half - 2 * extra
        const u = x + dx * extra,
          v = z + dz * extra
        const a = [u - dz * along, v + dx * along]
        const b = [u + dz * along, v - dx * along]
        segments.push(
          [x - dz * half, z + dx * half, ...a],
          [...a, ...b],
          [...b, x + dz * half, z - dx * half],
        )
      } else segments.push([x - dz * half, z + dx * half, x + dz * half, z - dx * half])
    }
  }
  // The bay banks run through some of the diagonal half tiles. Merge
  // collinear samples, leaving the opening across each bridge approach.
  const { x, z } = track.pose(track.bridge)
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
  // Follow the visible cuts and leave the inside of a turn open.
  const entry = bridgeApproach(track, -1)
  const exit = bridgeApproach(track, 1)
  for (const offset of [-border, border]) {
    segments.push([...entry.deck(offset), ...exit.deck(offset)])
    for (const { deck, shoulder, turn } of [entry, exit]) {
      if (turn * offset > 0) continue
      segments.push([...deck(offset), ...shoulder(offset)])
    }
  }

  // Test wheel contact patches against the actual polygon strips including
  // the gray curb.
  // Index by tile so all four tires can be sampled on every physics tick.
  const bin = (v) => Math.floor((v + r) / tile)
  const strips = Array.from({ length: size * size }, () => [])
  for (const { a, b } of roadSections(track)) {
    const points = [a(-border), a(border), b(border), b(-border)]
    const edges = points.map(([u, v], i) => {
      const [s, t] = points[(i + 1) % 4]
      return [v - t, s - u, u * t - v * s]
    })
    const xs = points.map((p) => p[0]),
      zs = points.map((p) => p[1])
    const x0 = bin(Math.min(...xs) - 1e-7),
      x1 = bin(Math.max(...xs) + 1e-7)
    const z0 = bin(Math.min(...zs) - 1e-7),
      z1 = bin(Math.max(...zs) + 1e-7)
    for (let j = Math.max(0, z0); j <= Math.min(size - 1, z1); j++)
      for (let i = Math.max(0, x0); i <= Math.min(size - 1, x1); i++)
        strips[j * size + i].push(edges)
  }
  function onRoad(x, z) {
    const i = bin(x),
      j = bin(z)
    if (i < 0 || j < 0 || i >= size || j >= size) return false
    for (const edges of strips[j * size + i]) {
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
  const result = { segments, solids, onRoad, theme: theme.id }
  cache.set(track, result)
  return result
}
