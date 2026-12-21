import { bankCut, compass } from '../ski/env.mjs'
import { divisions } from '../ski/snow.mjs'
import { size, tile, boardWidth } from './env.mjs'

export const landHeight = 0.55
export const lawnY = -0.035
const half = tile / 2,
  steps = divisions * 2,
  pitch = tile / steps
const n = size * steps
const wet = (c) => c?.kind === 'water' || c?.kind === 'bridge'

// The outer rim meets the two ends of the bay at these same heights.
export const turfY = lawnY - 0.38
export const bankStep = pitch

// Shared samples across cell boundaries prevent cracks. Each piece of
// land contributes its nearest distance, just as in ski's snowHeight.
export function banks(track, patches, bottom) {
  const field = new Float64Array((n + 1) ** 2).fill(Infinity)
  const index = (i, j) => j * (n + 1) + i
  function stamp(cell, dist) {
    const pad = steps / 2
    for (let j = Math.max(0, cell.z * steps - pad); j <= Math.min(n, (cell.z + 1) * steps + pad); j++) {
      const z = (j - cell.z * steps) * pitch - half
      for (
        let i = Math.max(0, cell.x * steps - pad);
        i <= Math.min(n, (cell.x + 1) * steps + pad);
        i++
      ) {
        const x = (i - cell.x * steps) * pitch - half
        const k = index(i, j)
        field[k] = Math.min(field[k], dist(x, z))
      }
    }
  }
  for (const cell of track.cells) {
    const { x, z } = cell
    const water = wet(cell)
    const cuts = []
    for (let i = 0; i < 4; i++) {
      const [dx, dz] = compass[i],
        [ex, ez] = compass[(i + 1) % 4]
      const a = track.at(x + dx, z + dz),
        b = track.at(x + ex, z + ez)
      if (a && b && wet(a) !== water && wet(b) !== water) cuts.push([dx + ex, dz + ez])
    }
    if (!water) {
      stamp(cell, (u, v) => {
        const a = Math.abs(u) - half,
          b = Math.abs(v) - half
        let d = Math.max(a, b, (a + b) * Math.SQRT1_2)
        for (const [sx, sz] of cuts) d = Math.max(d, (u * sx + v * sz - tile + bankCut) * Math.SQRT1_2)
        return d
      })
    } else {
      for (const [sx, sz] of cuts) {
        stamp(cell, (u, v) =>
          Math.max(
            Math.abs(u) - half,
            Math.abs(v) - half,
            (tile - bankCut - u * sx - v * sz) * Math.SQRT1_2,
          ),
        )
      }
    }
    if (cell.kind === 'bridge') continue
    // Protect the actual road footprint, including the triangular portions
    // of diagonals extending into water cells. The deck needs no support.
    const { road, edge } = patches.get(cell)
    for (const mesh of [road, edge]) {
      for (let k = 0; k < mesh.length; k += 9) {
        const edges = []
        for (let j = 0; j < 3; j++) {
          const a = k + 3 * j,
            b = k + 3 * ((j + 1) % 3)
          const x = mesh[a],
            z = mesh[a + 2],
            dx = mesh[b] - x,
            dz = mesh[b + 2] - z
          const len2 = dx * dx + dz * dz
          if (len2 < 1e-12) break
          edges.push({ x, z, dx, dz, len2 })
        }
        if (
          edges.length !== 3 ||
          Math.abs(edges[0].dx * edges[1].dz - edges[1].dx * edges[0].dz) < 1e-10
        )
          continue
        stamp(cell, (u, v) => {
          let inside = true,
            d2 = Infinity
          for (const { x, z, dx, dz, len2 } of edges) {
            const a = u - x,
              b = v - z
            if (dx * b > dz * a) inside = false
            const t = Math.max(0, Math.min(1, (a * dx + b * dz) / len2))
            d2 = Math.min(d2, (a - dx * t) ** 2 + (b - dz * t) ** 2)
          }
          return inside ? 0 : Math.sqrt(d2) - pitch * Math.SQRT2
        })
      }
    }
  }
  const vertices = []
  const shoreline = new Map()
  // Adjacent triangles and the outer rim share vertex identities.
  const points = new Array(field.length)
  function point(i, j) {
    const k = index(i, j)
    const d = field[k]
    return (points[k] ??= [
      i * pitch - boardWidth / 2,
      d <= 0 ? lawnY : d < 1.5 * pitch ? turfY : bottom,
      j * pitch - boardWidth / 2,
    ])
  }
  function tri(a, b, c) {
    // Keep the level triangles and trace their perimeter from the wet
    // side. This preserves the clipped corners and diagonal road margins.
    if (a[1] === lawnY && b[1] === lawnY && c[1] === lawnY) vertices.push(...a, ...b, ...c)
    else if (a[1] === lawnY && b[1] === lawnY) shoreline.set(a, b)
    else if (b[1] === lawnY && c[1] === lawnY) shoreline.set(b, c)
    else if (c[1] === lawnY && a[1] === lawnY) shoreline.set(c, a)
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = point(i, j),
        b = point(i + 1, j),
        c = point(i, j + 1),
        d = point(i + 1, j + 1)
      // Split along the flatter diagonal to preserve the clipped corners.
      if (Math.abs(a[1] - d[1]) < Math.abs(b[1] - c[1])) {
        tri(a, c, d)
        tri(a, d, b)
      } else {
        tri(a, c, b)
        tri(b, c, d)
      }
    }
  // Walk the actual bank heights, including both slopes into the channel.
  const rim = []
  for (let i = 0; i < n; i++) rim.push(point(i, 0))
  for (let i = 0; i < n; i++) rim.push(point(n, i))
  for (let i = 0; i < n; i++) rim.push(point(n - i, n))
  for (let i = 0; i < n; i++) rim.push(point(0, n - i))
  // The bay is one connected opening, from one side of the bridge
  // channel to the other. Walk the edges in their original winding.
  const shore = [rim.find((p, i) => i >= n && i < 2 * n && p[1] === lawnY && rim[i + 1][1] < lawnY)]
  while (shoreline.has(shore.at(-1))) {
    const k = shore.at(-1)
    shore.push(shoreline.get(k))
    shoreline.delete(k)
  }
  return { vertices, rim, shore }
}
