import * as T from 'three'
import { addFoundation } from '../../lib/visualization/foundation.js'
import { batch } from '../../lib/visualization/batch.js'
import { box, group } from '../../lib/visualization/models.js'
import { random } from '../../lib/util/random.mjs'
import { boardWidth, tile } from '../../lib/sim/grid.mjs'
import { lawn } from '../../lib/visualization/grass.js'
import { tree, put } from '../../lib/visualization/trees.js'
import {
  canopy,
  cornerBench,
  cornerTreeSites,
  fineArts,
  flights,
  groundHeight,
  trees,
  underpass,
} from '../sim/layout.mjs'

const inner = boardWidth / 2
const turf = '#acca76'

// Inset three planar panels at the exact breaks used by the simulator.
export function groundPanels(endZ, minX = -inner) {
  const u = underpass
  const out = []
  function panel(x, z, X, Z, left = 0, right = 0) {
    out.push(
      x,
      left,
      z,
      x,
      left,
      Z,
      X,
      right,
      Z,
      x,
      left,
      z,
      X,
      right,
      Z,
      X,
      right,
      z,
    )
  }
  panel(minX, -inner, inner, u.z)
  panel(minX, u.z, u.x, u.Z)
  panel(u.X, u.z, inner, u.Z)
  const xs = [u.x, u.left, u.right, u.X]
  for (let i = 1; i < xs.length; i++) {
    const x = xs[i - 1],
      X = xs[i]
    panel(x, u.z, X, u.Z, groundHeight(x, u.z), groundHeight(X, u.z))
  }
  panel(minX, u.Z, inner, endZ)
  return out
}

function grounds(scene) {
  const foot = flights[0][0]
  const bricks = [],
    colors = []
  const h = inner
  function patch(out, x, z, X, Z) {
    out.push(x, 0, z, x, 0, Z, X, 0, Z, x, 0, z, X, 0, Z, X, 0, z)
  }
  const { x, X, z } = canopy
  const Z = canopy.Z + 0.42
  // Facing Purnell from CFA, the wing wall forms the opening's left edge.
  const pathWidth = tile / 2
  const course = pathWidth / 4
  const start = z
  const end = start + pathWidth
  const center = (fineArts.x + fineArts.X) / 2
  const left = center - pathWidth / 2
  const right = center + pathWidth / 2
  // Run to CFA's threshold on either end. Hamerschlag's deeper entrance
  // covers the last fraction of the path in whichever slot it occupies.
  const entrance = -fineArts.z
  const grass = groundPanels(foot.Z, right)
  patch(grass, -h, -h, left, fineArts.z)
  patch(grass, left, -h, right, entrance)
  patch(grass, right, foot.Z, x, start)
  patch(grass, X, foot.Z, h, z)
  patch(grass, right, end, x, fineArts.z)
  patch(grass, -h, fineArts.z, x, Z)
  patch(grass, X, z, h, Z)
  patch(grass, -h, Z, h, h)
  scene.add(lawn(grass, turf))

  // Broad staggered pavers and a single darker course at the entry.
  const palette = ['#d9c5a2', '#decbaa', '#d6bf9a', '#e2cdab'].map(
    (c) => new T.Color(c),
  )
  const rand = random(221)
  function pave(left, back, right, front, rows, cols) {
    const width = (right - left) / cols,
      depth = (front - back) / rows
    for (let j = 0; j < rows; j++) {
      for (let i = -(j % 2) / 2; i < cols; i++) {
        patch(
          bricks,
          Math.max(left, left + i * width),
          back + j * depth,
          Math.min(right, left + (i + 1) * width),
          back + (j + 1) * depth,
        )
        const c = palette[Math.floor(rand() * palette.length)]
        for (let k = 0; k < 6; k++) colors.push(c.r, c.g, c.b)
      }
    }
  }
  // Both stair positions expose the same strip of paving beneath Purnell.
  pave(x, foot.Z, X, start, 2, 10)
  pave(left, start, X, end, 4, 24)
  pave(x, end, X, canopy.Z, 4, 10)
  pave(left, end, right, fineArts.z, 4, 2)
  pave(left, entrance, right, start, Math.round((start - entrance) / course), 2)
  patch(bricks, x, canopy.Z, X, Z)
  const trim = new T.Color('#bca785')
  for (let i = 0; i < 6; i++) colors.push(trim.r, trim.g, trim.b)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(bricks, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const path = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true }),
  )
  path.receiveShadow = true
  scene.add(path)
}

function bench(scene) {
  const seat = group(scene, cornerBench.x, 0, cornerBench.z)
  // Backrest on local +Z, looking diagonally toward the northwest corner.
  seat.rotation.y = Math.PI / 4
  const wood = '#ca9262',
    iron = '#394953'
  const width = 0.6 * Math.SQRT2 * tile
  for (const x of [-width * 0.36, width * 0.36]) {
    // The rear leg continues up behind the backrest.
    box(seat, iron, x, 0.52, 0.35, 0.11, 1.04, 0.1, 0.015)
    box(seat, iron, x, 0.37, 0, 0.11, 0.1, 0.6, 0.015)
    box(seat, iron, x, 0.16, -0.25, 0.11, 0.32, 0.1, 0.015)
  }
  box(seat, wood, 0, 0.48, -0.015, width, 0.12, 0.62, 0.02)
  box(seat, wood, 0, 0.9, 0.24, width, 0.36, 0.12, 0.025)
  batch(seat)
  return seat
}

export function campusIsland(scene, row) {
  addFoundation(scene, { wall: '#72a850', rock: '#b5774d', tip: '#5c4036' })
  grounds(scene)
  // Quarter turns keep the square trunks parallel to the hedge.
  const plant = (parent, site, i) =>
    put(parent, tree(), site.x, site.z, site.scale, 0, (i * Math.PI) / 2)
  trees.forEach((site, i) => plant(row, site, i))
  batch(row)
  const models = cornerTreeSites.map((site, i) => {
    const model = plant(scene, site, i)
    batch(model)
    return { site, model }
  })
  models.push({ site: cornerBench, model: bench(scene) })
  return models
}
