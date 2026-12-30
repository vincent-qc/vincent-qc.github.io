import * as T from 'three'
import { batch } from '../../lib/visualization/batch.js'
import { bridgeRail, halfSpan as end } from '../sim/tiles.mjs'

const red = new T.MeshStandardMaterial({ color: '#dd4325' })
const cube = new T.BoxGeometry()
const clearance = 1.74,
  beam = 0.2,
  opening = 0.46,
  capRise = 0.1,
  height = clearance + 3 * beam + 2 * opening + capRise,
  legWidth = 0.28,
  towerDepth = 0.455,
  hangerDepth = 0.115
const sideX = bridgeRail + legWidth / 2
// Slightly tighten the two openings on the inside of the heavy towers.
const innerRatio = 0.9
const gap = (2 * end - 2 * towerDepth - 4 * hangerDepth) / (5 + 2 * innerRatio)
const innerZ = (gap + hangerDepth) / 2
const towerZ = innerZ + hangerDepth / 2 + gap * innerRatio + towerDepth / 2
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

// A few chords per span keep the sweep visible at island scale. Sample
// the hanger positions explicitly so every upright meets the solid cable.
function cables(g) {
  const low = 0.9,
    high = height - 0.18,
    anchor = 0.11
  function cable(z) {
    const t = Math.abs(z) / towerZ
    if (t <= 1) return low + (high - low) * t * t
    const u = (end - Math.abs(z)) / (end - towerZ)
    return anchor + (high - anchor) * u * (0.4 + 0.6 * u)
  }
  const half = [
    innerZ / 2,
    innerZ,
    (innerZ + towerZ) / 2,
    towerZ,
    (towerZ + outerZ) / 2,
    outerZ,
    (outerZ + end) / 2,
    end,
  ]
  const line = [...half.map((z) => -z).reverse(), 0, ...half].map((z) => {
    // Compensate for steep chords so the cable keeps its visual weight.
    const slope = (cable(z + 0.001) - cable(z - 0.001)) / 0.002
    const radius = Math.abs(z) === towerZ ? 0.16 : 0.084 * Math.hypot(1, slope)
    return { z, y: cable(z), radius }
  })
  const geo = plate(
    [
      ...line.map(({ z, y, radius }) => [z, y + radius]),
      ...line.reverse().map(({ z, y, radius }) => [z, y - radius]),
    ],
    0.155,
  )
  geo.rotateY(-Math.PI / 2)
  for (const x of [-sideX, sideX]) {
    part(g, geo, x, 0, 0)
    for (const z of [-outerZ, -innerZ, innerZ, outerZ]) {
      const h = cable(z)
      box(g, x, h / 2, z, hangerDepth, h, hangerDepth)
    }
  }
}

function towers(g) {
  const w = bridgeRail + legWidth,
    inside = bridgeRail,
    cap = inside - 0.018,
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
  const window = (y) => [[-inside, y], [inside, y], ...lintel(y + opening, 0.08)]
  const tower = plate(
    [
      [-w, foot],
      [-w, height],
      [-cap, height],
      [-cap, height - capRise],
      [cap, height - capRise],
      [cap, height],
      [w, height],
      [w, foot],
      [inside, foot],
      ...lintel(clearance, 0.16),
      [-inside, foot],
    ],
    towerDepth,
    [window(clearance + beam), window(clearance + 2 * beam + opening)],
  )

  // One recessed X per tower. A single outline keeps the crossing seamless.
  const x = inside + 0.03,
    y = 0.49
  const brace = plate(
    [
      [-x, y],
      [-x + 0.3, y],
      [0, 0.07],
      [x - 0.3, y],
      [x, y],
      [x, y - 0.05],
      [0.16, 0],
      [x, -y + 0.05],
      [x, -y],
      [x - 0.3, -y],
      [0, -0.07],
      [-x + 0.3, -y],
      [-x, -y],
      [-x, -y + 0.05],
      [-0.16, 0],
      [-x, y - 0.05],
    ],
    0.16,
  )
  for (const z of [-towerZ, towerZ]) {
    part(g, tower, 0, 0, z)
    part(g, brace, 0, -0.82, z)
    box(g, 0, -1.32, z, 2 * x, 0.12, 0.21)
  }
}

export function goldenGate() {
  const g = new T.Group()
  box(g, 0, -0.118, 0, 2 * (sideX + 0.13), 0.22, 2 * end)
  for (const x of [-sideX, sideX]) box(g, x, 0.055, 0, 0.11, 0.14, 2 * end)
  towers(g)
  cables(g)
  batch(g)
  return g
}
