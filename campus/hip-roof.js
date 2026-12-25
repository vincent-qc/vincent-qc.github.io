import * as T from 'three'

// Center the ridge along the longer axis of the eaves.
export function hipRoof(width, depth, h) {
  const w = Math.max(width, depth)
  const d = Math.min(width, depth)
  const p = [
    [-w / 2, 0, -d / 2],
    [w / 2, 0, -d / 2],
    [w / 2, 0, d / 2],
    [-w / 2, 0, d / 2],
    [(d - w) / 2, h, 0],
    [(w - d) / 2, h, 0],
  ]
  const geo = new T.BufferGeometry()
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 3, 5, 4, 3, 4, 0].flatMap(
        (i) => p[i],
      ),
      3,
    ),
  )
  geo.computeVertexNormals()
  if (depth > width) geo.rotateY(Math.PI / 2)
  return geo
}

// Both halls open toward local +Z. Purnell's stair slot can be off-center.
export function uFloor({ x, z, leftEdge, rightEdge, back, front = z }, height) {
  const shape = new T.Shape()
  shape.moveTo(-x, -front)
  shape.lineTo(leftEdge, -front)
  shape.lineTo(leftEdge, back)
  shape.lineTo(rightEdge, back)
  shape.lineTo(rightEdge, -front)
  shape.lineTo(x, -front)
  shape.lineTo(x, z)
  shape.lineTo(-x, z)
  shape.closePath()
  return new T.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
  }).rotateX(-Math.PI / 2)
}

export function uRoof(
  { x, z, leftEdge, rightEdge, back },
  rise,
  { cut = rise, hipped = false } = {},
) {
  const b = (z + back) / 2
  const vertices = []
  // The rear ridge meets both wing ridges above each wing.
  const L = [(leftEdge - x) / 2, rise, -b],
    R = [(rightEdge + x) / 2, rise, -b]
  const left = [-x, 0, -z],
    right = [x, 0, -z]
  function face(...points) {
    for (let j = 2; j < points.length; j++)
      vertices.push(...points[0], ...points[j - 1], ...points[j])
  }
  // Intersect each eave-to-ridge edge with the horizontal cut. Flatten
  // only the area above it, keeping the original slope below it.
  const edgeAtCut = ([x, , z], [X, , Z]) => [
    x + (X - x) * (cut / rise),
    cut,
    z + (Z - z) * (cut / rise),
  ]
  function slope(a, b, c, d = c) {
    if (cut >= rise) return c === d ? face(a, b, c) : face(a, b, c, d)
    const u = edgeAtCut(b, c),
      v = edgeAtCut(a, d)
    face(a, b, u, v)
    const peak = [c[0], cut, c[2]]
    if (c !== d) face(v, u, peak, [d[0], cut, d[2]])
    else if (hipped) face(v, u, peak)
  }
  slope(right, left, L, R)
  slope([leftEdge, 0, -back], [rightEdge, 0, -back], R, L)
  // Both ends follow the wider wing's pitch, even when the stair slot moves.
  const setback = hipped ? Math.max(x + leftEdge, x - rightEdge) / 2 : 0
  for (const side of [-1, 1]) {
    const corner = side < 0 ? L : R
    const edge = side < 0 ? leftEdge : rightEdge
    const tip = [corner[0], rise, z - setback]
    const end = [side * x, 0, z]
    const inner = [edge, 0, z]
    const panel = (a, b, c, d = c) =>
      side < 0 ? slope(a, b, c, d) : slope(b, a, d, c)
    panel([side * x, 0, -z], end, tip, corner)
    panel(end, inner, tip)
    panel(inner, [edge, 0, -back], corner, tip)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.computeVertexNormals()
  return g
}
