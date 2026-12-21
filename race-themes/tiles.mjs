import { tile, world } from './grid.mjs'

export const asphalt = tile * 0.4,
  border = asphalt + 0.105

export const carWidth = 0.92
// Leave room for two karts without pushing the inside bevel past its miter.
export const bridgeAsphalt = carWidth + 0.04
export const bridgeRail = bridgeAsphalt + 0.1
export const halfSpan = tile * 1.5
// A 45° cut removes one triangle on each side in the last ~1/10 tile.
export const bridgeCut = asphalt - bridgeAsphalt
const railWidth = (offset) => (Math.abs(offset) === border ? bridgeRail : bridgeAsphalt)
function bridgeOffset(track, distance) {
  if (track.bridge == null) return Infinity
  const delta = distance - track.bridge
  return delta - track.length * Math.round(delta / track.length)
}

export function roadWidth(track, distance) {
  const delta = bridgeOffset(track, distance)
  const gap = Math.abs(delta) - halfSpan
  if (gap <= 0) return bridgeAsphalt
  if (gap >= tile / 2) return asphalt
  const end = track.bridge + Math.sign(delta) * (halfSpan + bridgeCut)
  if (!track.pose(end).k) return Math.min(asphalt, bridgeAsphalt + gap)
  // On an immediate bend the outside edge stays in line with the rail.
  // Measure the remaining clearance perpendicular to the racing line.
  const p = track.pose(distance)
  const deck = track.pose(track.bridge)
  return Math.min(asphalt, (bridgeAsphalt + Math.abs(p.x - deck.x)) / Math.sin(p.a))
}

// The straight span can end almost at the rails when the next tile is a
// corner. Meet the cross street directly on the inside of that bend.
export function bridgeApproach(track, dir) {
  const end = track.bridge + dir * halfSpan
  const { x, z } = track.pose(end)
  const turn = track.pose(end + dir * bridgeCut).k
  const deck = (offset) => [x - Math.sign(offset) * railWidth(offset), z]
  function shoulder(offset) {
    const inside = turn * offset > 0
    const run = inside ? tile / 2 - Math.abs(offset) : bridgeCut
    const reach = turn ? railWidth(offset) + (inside ? run : 0) : Math.abs(offset)
    return [x - Math.sign(offset) * reach, z + dir * run]
  }
  return { deck, shoulder, turn }
}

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
  const bridge = track.bridge == null ? null : pose(track.bridge)
  const approaches = bridge && [bridgeApproach(track, -1), bridgeApproach(track, 1)]
  for (const [i, span] of spans.entries()) {
    const end = spans[i + 1]?.start ?? length
    // Intersect consecutive tangents at 45-degree intervals. The racing
    // line stays smooth. Both sides of the polygon road share miter cuts.
    const turns = Math.round(Math.abs((end - span.start) * span.k) / (Math.PI / 4))
    const diagonal = !span.k && Math.abs(Math.sin(2 * span.angle)) > 0.99
    function section(d, miter = false) {
      const delta = bridgeOffset(track, d)
      const gap = Math.abs(delta) - halfSpan
      if (!miter && gap <= bridgeCut + 1e-6) {
        const approach = approaches[delta < 0 ? 0 : 1]
        return gap < 1e-6 ? approach.deck : approach.shoulder
      }
      const { x, z, a } = pose(d)
      return (offset) => {
        const distance = miter ? 1 / span.k + (offset - 1 / span.k) / Math.cos(Math.PI / 8) : offset
        let u = x - distance * Math.sin(a)
        let v = z + distance * Math.cos(a)
        if (miter && gap < tile / 2 && span.k * offset < 0 && approaches[delta < 0 ? 0 : 1].turn) {
          // Continue the rail line to the middle of the connecting tile.
          // The curb's outer corner extends past the asphalt by its miter.
          const run = tile / 2 + (Math.abs(offset) - asphalt) * (Math.SQRT2 - 1)
          u = bridge.x - Math.sign(offset) * railWidth(offset)
          v = bridge.z + Math.sign(delta) * (halfSpan + run)
        }
        if (miter && gap < tile / 2 && span.k * offset > 0) {
          // Keep the first inside miter flush with the horizontal road.
          const dir = Math.sign(delta)
          const run = Math.max(dir * (v - bridge.z) - halfSpan, tile / 2 - Math.abs(offset))
          v = bridge.z + dir * (halfSpan + run)
        }
        return [u, v]
      }
    }
    let a = section(span.start)
    // Split the bridge straight at the rail ends and the two short cuts.
    if (!span.k && track.bridge != null) {
      for (const delta of [-halfSpan - bridgeCut, -halfSpan, halfSpan, halfSpan + bridgeCut]) {
        const d = (track.bridge + delta + length) % length
        if (d <= span.start + 1e-6 || d >= end - 1e-6) continue
        const b = section(d)
        yield { a, b, span, diagonal }
        a = b
      }
    }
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

// Follow the pavement's straight sections, including the 45° cuts at bends.
// Measure once around the polygon so a dash can cross a bend or a tile seam.
function markings(track, startLine, addPolygon) {
  const start = track.pose(startLine)
  const square = (2 * asphalt) / 10
  const half = square + 0.04 // Leave a small gap before the center dashes.
  const c = Math.cos(start.a),
    s = Math.sin(start.a)
  const point = (u, v) => [start.x + u * c - v * s, start.z + u * s + v * c]
  function white(back, front, left, right) {
    addPolygon(
      'white',
      [point(back, left), point(back, right), point(front, right), point(front, left)],
      0.003,
    )
  }
  for (let col = 0; col < 10; col++) {
    const left = col * square - asphalt
    const back = col % 2 ? -square : 0
    white(back, back + square, left, left + square)
  }

  const grid = track.spans.findLast((span) => span.start <= startLine)
  const runs = []
  let length = 0,
    origin = 0
  for (const { a, b, span } of roadSections(track)) {
    const [x, z] = a(0),
      [u, v] = b(0)
    const size = Math.hypot(u - x, v - z)
    if (size < 1e-8) continue
    if (span === grid) origin = length + (start.x - x) * c + (start.z - z) * s
    runs.push({ x, z, dx: (u - x) / size, dz: (v - z) / size, size, at: length })
    length += size
  }
  // The two edges share a miter when a dash straddles a corner.
  const edges = runs.map(({ x, z, dx, dz }, i) => {
    const prev = runs.at(i - 1)
    const scale = 0.045 / (1 + prev.dx * dx + prev.dz * dz)
    const u = -(prev.dz + dz) * scale,
      v = (prev.dx + dx) * scale
    return [
      [x - u, z - v],
      [x + u, z + v],
    ]
  })
  const available = length - 2 * half
  const step = available / Math.round(available / (tile / 3))
  for (const [i, { size, at }] of runs.entries()) {
    const a = edges[i],
      b = edges[(i + 1) % edges.length]
    function edge(side, t) {
      const [x, z] = a[side],
        [u, v] = b[side]
      return [x + ((u - x) * t) / size, z + ((v - z) * t) / size]
    }
    // The start straight is split into the first and last parts of the lap.
    for (const offset of [origin + half, origin + half - length]) {
      const first = Math.max(0, Math.floor((at - offset) / step))
      for (let d = first * step; d < available - 1e-8 && d + offset < at + size; d += step) {
        const lo = Math.max(0, d + offset + step * 0.27 - at)
        const hi = Math.min(size, d + offset + step * 0.73 - at)
        if (hi > lo)
          addPolygon('dashes', [edge(0, lo), edge(1, lo), edge(1, hi), edge(0, hi)], 0.003)
      }
    }
  }
}

export function surfaces(track, startLine) {
  const result = new Map(track.cells.map((c) => [c, { road: [], edge: [], diagonal: null }]))
  function addPolygon(key, poly, height, diagonalSpan) {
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
      if (diagonalSpan) {
        const span = diagonalSpan
        const lateral = (z - span.z) * Math.cos(span.angle) - (x - span.x) * Math.sin(span.angle)
        if (Math.abs(lateral) < 0.001) patch.diagonal = 'full'
        else patch.diagonal ??= 'half'
      }
      for (let k = 2; k < face.length; k++)
        for (const [u, v] of [face[0], face[k - 1], face[k]]) patch[key].push(u, height, v)
    }
  }
  for (const { a, b, span, diagonal } of roadSections(track)) {
    function strip(key, lo, hi) {
      addPolygon(key, [a(lo), a(hi), b(hi), b(lo)], 0, diagonal && key === 'road' && span)
    }
    strip('road', -asphalt, asphalt)
    strip('edge', -border, -asphalt)
    strip('edge', asphalt, border)
  }
  // Keep paint out of collision meshes and course generation.
  if (startLine != null) {
    for (const patch of result.values()) Object.assign(patch, { dashes: [], white: [] })
    markings(track, startLine, addPolygon)
  }
  return result
}
