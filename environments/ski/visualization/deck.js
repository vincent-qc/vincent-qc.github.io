import * as T from 'three'
import { size, cellSize } from '../../lib/sim/grid.mjs'
import { terrain, bankLip, bankCut, compass } from '../../lib/sim/terrain.mjs'
import { channel, opening } from '../sim/course.mjs'
import { snowHeight, bankDepth, bankWidth, divisions } from './snow.mjs'

export function* buildDeck(course, s, joinIce, deck) {
  const vertices = [],
    colors = [],
    snowFaces = []
  function tri(a, b, c, tint) {
    const color = new T.Color(tint)
    for (const v of [a, b, c]) {
      vertices.push(...v)
      colors.push(color.r, color.g, color.b)
    }
  }
  function face(a, b, low, color) {
    const c = [b[0], low, b[2]],
      d = [a[0], low, a[2]]
    tri(a, b, c, color)
    tri(a, c, d, color)
  }
  const point = (i, j) => [
    (i - size / 2) * cellSize,
    0.05 + terrain(s, (i - size / 2) * cellSize, (j - size / 2) * cellSize).y,
    (j - size / 2) * cellSize,
  ]
  // Continue the snow bevel at the same angle to the lip, then drop to the water.
  const profileLayers = (toe) => [
    [0, -bankDepth, 0],
    [bankLip, -bankDepth * (1 + bankLip / bankWidth), 0],
    [toe, 0, 1],
  ]
  const layers = profileLayers(0.87)
  const channelLayers = profileLayers(0.36)
  function strip(left, right) {
    for (let n = 0; n < layers.length - 1; n++) {
      tri(left[n], left[n + 1], right[n], '#f7fbff')
      tri(right[n], left[n + 1], right[n + 1], '#f7fbff')
    }
  }
  function snowBank(cell) {
    const { x, z, r, edges, corners } = cell
    function profile(i, j, corner) {
      const [dx, dz] = compass[i],
        [ex, ez] = compass[j]
      const along = r - (corner === 1 ? bankCut : 0)
      const X = x + r * dx + along * ex,
        Z = z + r * dz + along * ez
      const h = 0.05 + terrain(s, X, Z).y
      return layers.map(([depth, rise, fade]) => {
        // Pin both banks at the shared grid vertex.
        if (corner === 3) depth = 0
        const shift = corner === 1 ? depth * (Math.SQRT2 - 1) : 0
        return [
          X - depth * dx - shift * ex,
          (h + rise) * (1 - fade) - 0.96 * fade,
          Z - depth * dz - shift * ez,
        ]
      })
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        prev = (i + 3) % 4
      if (edges[i]) strip(profile(i, prev, corners[prev]), profile(i, j, corners[i]))
      if (!corners[i] || corners[i] >= 2) continue
      const clip = corners[i] === 1
      const a = profile(i, j, corners[i]),
        b = profile(j, i, corners[i])
      if (clip) {
        const X = x + r * (compass[i][0] + compass[j][0]),
          Z = z + r * (compass[i][1] + compass[j][1])
        tri([X, 0.05 + snowHeight(s, X, Z), Z], a[0], b[0], '#f7fbff')
      }
      strip(a, b)
    }
  }
  for (let k = 0; k < s.cells.length; k++) {
    if (k % size === 0) yield
    if (s.cells[k].type === 'hole') {
      snowBank(s.cells[k])
      continue
    }
    const i = k % size,
      j = Math.floor(k / size)
    const cuts = s.cells[k].cuts ?? []
    // Subdivide before cutting, preserving the ramp diagonal and shared vertices.
    for (let u = 0; u < divisions; u++)
      for (let v = 0; v < divisions; v++) {
        const at = (du, dv) => point(i + (u + du) / divisions, j + (v + dv) / divisions)
        const a = at(0, 0),
          b = at(1, 0),
          c = at(0, 1),
          d = at(1, 1)
        for (let polygon of [
          [a, c, b],
          [b, c, d],
        ]) {
          const ys = polygon.map((p) => terrain(s, p[0], p[2]).y)
          const slope = Math.max(...ys) - Math.min(...ys)
          const center = (axis) => (polygon[0][axis] + polygon[1][axis] + polygon[2][axis]) / 3
          const { gx, gz } = terrain(s, center(0), center(2))
          const tint = slope > 0.001 ? '#c9e2f4' : '#f7fbff'
          for (const { x, z, sx, sz } of cuts) {
            const distance = (p) => (p[0] - x) * sx + (p[2] - z) * sz - channel
            const clipped = []
            polygon.forEach((p, n) => {
              const q = polygon[(n + 1) % polygon.length],
                u = distance(p),
                v = distance(q)
              if (u >= 0) clipped.push(p)
              if (u < 0 !== v < 0) clipped.push(p.map((val, m) => val + ((q[m] - val) * u) / (u - v)))
            })
            polygon = clipped
          }
          if (polygon.length < 3) continue
          snowFaces.push([vertices.length / 3, (polygon.length - 2) * 3, gx, gz])
          for (const p of polygon) p[1] = 0.05 + snowHeight(s, p[0], p[2])
          for (let n = 2; n < polygon.length; n++) tri(polygon[0], polygon[n - 1], polygon[n], tint)
        }
        if (!j && !v) face(a, b, -0.99, '#94bcda')
        if (i === size - 1 && u === divisions - 1) face(b, d, -0.99, '#94bcda')
        if (j === size - 1 && v === divisions - 1) face(d, c, -0.99, '#94bcda')
        if (!i && !u) face(c, a, -0.99, '#94bcda')
      }
    for (const { x, z, sx, sz } of cuts) {
      // Join the two opposing banks, leaving a continuous diagonal channel.
      const section = (t) => {
        const X = x + sx * channel * (1 - t),
          Z = z + sz * channel * t
        const h = 0.05 + terrain(s, X, Z).y
        return channelLayers.map(([depth, rise, fade]) => [
          X - sx * depth * Math.SQRT1_2 * Math.sin(Math.PI * t),
          (h + rise) * (1 - fade) - 0.96 * fade,
          Z - sz * depth * Math.SQRT1_2 * Math.sin(Math.PI * t),
        ])
      }
      const middle = section(0.5)
      strip(section(0), middle)
      strip(middle, section(1))
    }
  }
  // A continuous, mitred ice rim. Recede toward the water at exposed
  // edges, blending back to full height beside the snow.
  const half = (size * cellSize) / 2
  function rim(axis, side, index) {
    const t = (2 * index) / (size * 12) - 1
    const point = (inset, y) => {
      const u = t * (half + inset),
        v = side * (half + inset)
      return axis ? [u, y, v] : [v, y, u]
    }
    const [x, , z] = point(0, 0)
    // Fade over roughly a tile beside water. Keep both ends of a corner
    // identical by measuring distance to snow along the entire boundary.
    let top = 0.34 + 0.28 * terrain(s, x, z).y
    for (let i = 0; i <= size * 12; i++) {
      const q = (2 * i) / (size * 12) - 1
      const u = axis ? half * q : side * half,
        v = axis ? side * half : half * q
      if (opening(s, u, v)) continue
      const d = Math.hypot(x - u, z - v)
      top = Math.max(top, terrain(s, u, v).y + 0.78 - 0.78 * d)
    }
    const cx = Math.sign(x) * half,
      cz = Math.sign(z) * half
    const corner =
      terrain(s, cx, cz).y * (opening(s, cx, cz) ? 0.28 : 1) + (opening(s, cx, cz) ? 0.34 : 0.78)
    top = T.MathUtils.lerp(top, corner, T.MathUtils.smoothstep(Math.abs(t), 0.76, 1))
    return [
      point(0, -1),
      point(0.04, top - 0.18),
      point(0.16, top - 0.025),
      point(0.29, top + 0.018),
      point(0.47, top + 0.018),
    ]
  }
  const ice = ['#deeffa', ...Array(5).fill('#f7fbff'), ...Array(3).fill('#9ecbeb')]
  for (const side of [-1, 1])
    for (const axis of [0, 1]) {
      yield
      let prev = rim(axis, side, 0)
      const edge = [prev.at(-1)]
      for (let i = 1; i <= size * 12; i++) {
        const next = rim(axis, side, i)
        for (let j = 0; j < prev.length - 1; j++) {
          tri(prev[j], prev[j + 1], next[j], ice[j])
          tri(next[j], prev[j + 1], next[j + 1], ice[j])
        }
        edge.push(next.at(-1))
        prev = next
      }
      joinIce(axis, side, edge, tri)
    }
  yield
  if (deck) {
    course.remove(deck)
    deck.geometry.dispose()
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  // Keep one lighting normal across each original ramp, even where the snow dips.
  for (const [start, count, gx, gz] of snowFaces) {
    const length = Math.hypot(gx, 1, gz)
    for (let i = start; i < start + count; i++)
      geo.attributes.normal.setXYZ(i, -gx / length, 1 / length, -gz / length)
  }
  if (!deck) deck = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }))
  deck.geometry = geo
  course.add(deck)
  return deck
}
