import { tile, world } from './grid.mjs'

export const asphalt = tile * 0.4,
  border = asphalt + 0.105

// Clip each strip against the four edges in tile-local coordinates. A full
// diagonal has both edges; a half diagonal contains just one corner wedge.
function clip(poly, axis, sign) {
  const out = []
  const distance = (p) => tile / 2 - sign * p[axis]
  for (let i = 0; i < poly.length; i++) {
    const a = poly.at(i - 1),
      b = poly[i]
    const da = distance(a),
      db = distance(b)
    if (da < 0 !== db < 0) {
      const t = da / (da - db)
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
    }
    if (db >= 0) out.push(b)
  }
  return out
}

// Both physics and rendering use the same uncut polygon boundaries.
export function* roadSections(track) {
  const { spans, pose, length } = track
  for (const [i, span] of spans.entries()) {
    const end = spans[i + 1]?.start ?? length
    // Intersect consecutive tangents at 45-degree intervals. The racing
    // line stays smooth, but every pavement and verge edge is a straight
    // cardinal or diagonal segment. Both sides share the same miter cuts.
    const turns = Math.round(Math.abs((end - span.start) * span.k) / (Math.PI / 4))
    const diagonal = !span.k && Math.abs(Math.sin(2 * span.angle)) > 0.99
    function section(d, miter = false) {
      const { x, z, a } = pose(d)
      return (offset) => {
        const distance = miter ? 1 / span.k + (offset - 1 / span.k) / Math.cos(Math.PI / 8) : offset
        return [x - distance * Math.sin(a), z + distance * Math.cos(a)]
      }
    }
    let a = section(span.start)
    for (let j = 0; j <= turns; j++) {
      const b =
        j === turns
          ? section(end)
          : section(span.start + ((end - span.start) * (j + 0.5)) / turns, true)
      yield { a, b, span, diagonal }
      a = b
    }
  }
}

export function surfaces(track) {
  const result = new Map(track.cells.map((c) => [c, { road: [], edge: [], diagonal: null }]))
  for (const { a, b, span, diagonal } of roadSections(track)) {
    function strip(key, lo, hi) {
      const poly = [a(lo), a(hi), b(hi), b(lo)]
      const xs = poly.map((p) => p[0]),
        zs = poly.map((p) => p[1])
      const left = Math.min(...xs) - tile / 2,
        right = Math.max(...xs) + tile / 2
      const back = Math.min(...zs) - tile / 2,
        front = Math.max(...zs) + tile / 2
      for (const [cell, patch] of result) {
        const x = world(cell.x),
          z = world(cell.z)
        if (x < left || x > right || z < back || z > front) continue
        let face = poly.map(([u, v]) => [u - x, v - z])
        for (const axis of [0, 1]) for (const sign of [-1, 1]) face = clip(face, axis, sign)
        if (face.length < 3) continue
        if (diagonal && key === 'road') {
          const lateral = (z - span.z) * Math.cos(span.angle) - (x - span.x) * Math.sin(span.angle)
          if (Math.abs(lateral) < 0.001) patch.diagonal = 'full'
          else patch.diagonal ??= 'half'
        }
        for (let k = 2; k < face.length; k++)
          for (const [u, v] of [face[0], face[k - 1], face[k]]) patch[key].push(u, 0, v)
      }
    }
    strip('road', -asphalt, asphalt)
    strip('edge', -border, -asphalt)
    strip('edge', asphalt, border)
  }
  return result
}
