import * as T from 'three'
import { batch } from '../../little-worlds/batch.js'
import { tile } from '../env.mjs'

const red = new T.MeshStandardMaterial({ color: '#dd4325' })
const cube = new T.BoxGeometry()
const end = tile * 1.5,
  sideX = tile / 2 - 0.15
const clearance = 1.74,
  height = clearance + 1.96,
  towerDepth = 0.4,
  hangerDepth = 0.21
// Slightly tighten the two openings on the inside of the heavy towers.
const innerRatio = 0.9
const gap = (2 * end - 2 * towerDepth - 4 * hangerDepth) / (5 + 2 * innerRatio)
const knee = (gap + hangerDepth) / 2
const towerZ = knee + hangerDepth / 2 + gap * innerRatio + towerDepth / 2
const outerZ = end - gap - hangerDepth / 2

function part(g, geometry, x, y, z) {
  const mesh = new T.Mesh(geometry, red)
  mesh.position.set(x, y, z)
  g.add(mesh)
  return mesh
}
function box(g, x, y, z, w, h, d) {
  part(g, cube, x, y, z).scale.set(w, h, d)
}
function plate(path, depth, holes = []) {
  const points = (loop) => loop.map(([a, b]) => new T.Vector2(a, b))
  const shape = new T.Shape(points(path))
  shape.holes = holes.map((loop) => new T.Path(points(loop)))
  const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
  return geo.translate(0, 0, -depth / 2)
}

// C3's flat-bottomed cable is a single solid extrusion on each side.
function cables(g) {
  const halfWidth = 0.19,
    anchor = halfWidth,
    low = 1.52,
    high = height - halfWidth
  const line = [
    [-end, anchor],
    [-towerZ, high],
    [-knee, low],
    [knee, low],
    [towerZ, high],
    [end, anchor],
  ]
  const geo = plate(
    [
      ...line.map(([z, y]) => [z, y + halfWidth]),
      ...line.reverse().map(([z, y]) => [z, y - halfWidth]),
    ],
    0.26,
  )
  geo.rotateY(-Math.PI / 2)
  const outerHeight = T.MathUtils.lerp(high, anchor, (outerZ - towerZ) / (end - towerZ))
  for (const x of [-sideX, sideX]) {
    part(g, geo, x, 0, 0)
    for (const sign of [-1, 1]) {
      box(g, x, low / 2, sign * knee, hangerDepth, low, hangerDepth)
      box(g, x, outerHeight / 2, sign * outerZ, hangerDepth, outerHeight, hangerDepth)
    }
  }
}

function towers(g) {
  const w = tile / 2 - 0.012,
    inside = 1.23,
    foot = -2.05
  // The roadway and both windows have the same clipped upper corners.
  function lintel(y, inset) {
    return [
      [inside, y - inset],
      [inside - inset, y],
      [-inside + inset, y],
      [-inside, y - inset],
    ]
  }
  const window = (y) => [[-inside, y], [inside, y], ...lintel(y + 0.53, 0.11)]
  const tower = plate(
    [
      [-w, foot],
      [-w, height],
      [-1.2, height],
      [-1.2, height - 0.16],
      [1.2, height - 0.16],
      [1.2, height],
      [w, height],
      [w, foot],
      [inside, foot],
      ...lintel(clearance, 0.23),
      [-inside, foot],
    ],
    towerDepth,
    [window(clearance + 0.25), window(clearance + 1.03)],
  )

  // One recessed X per tower. A single outline keeps the crossing seamless.
  const x = inside + 0.03,
    y = 0.49
  const brace = plate(
    [
      [-x, y],
      [-x + 0.39, y],
      [0, 0.09],
      [x - 0.39, y],
      [x, y],
      [x, y - 0.05],
      [0.21, 0],
      [x, -y + 0.05],
      [x, -y],
      [x - 0.39, -y],
      [0, -0.09],
      [-x + 0.39, -y],
      [-x, -y],
      [-x, -y + 0.05],
      [-0.21, 0],
      [-x, y - 0.05],
    ],
    0.21,
  )
  for (const z of [-towerZ, towerZ]) {
    part(g, tower, 0, 0, z)
    part(g, brace, 0, -0.82, z)
    box(g, 0, -1.32, z, 2 * x, 0.15, 0.27)
  }
}

export function goldenGate() {
  const g = new T.Group()
  box(g, 0, -0.178, 0, tile, 0.34, 2 * end)
  for (const x of [-sideX, sideX]) box(g, x, 0.07, 0, 0.16, 0.18, 2 * end)
  towers(g)
  cables(g)
  batch(g)
  return g
}
