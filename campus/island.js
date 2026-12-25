import * as T from 'three'
import { earth } from '../little-worlds/island.js'
import { batch } from '../little-worlds/batch.js'
import { group } from '../little-worlds/models.js'
import { random } from '../ski/env.mjs'
import { boardWidth, tile } from '../race-themes/grid.mjs'
import { lawn } from '../race-themes/grass.js'
import { tree, put } from '../race-themes/scenery.js'
import {
  canopy,
  cornerTreeSites,
  fineArts,
  flights,
  groundHeight,
  trees,
  underpass,
} from './layout.mjs'

// Keep the entire border outside the playable square. Its inside face is
// the same line as the solid barrier in the layout and the training map.
const inner = boardWidth / 2
const outer = inner + 0.74
const rockRadius = outer - 0.6
const rockTop = -0.65
const turf = '#acca76'

function foundation(scene) {
  // Use the same bare, tapered rock mesh as Ski Mountain and SF Circuit.
  const rock = group(scene)
  earth(rock, true)
  const scale = rockRadius / 11.74
  rock.position.y = rockTop + 0.18 * scale
  rock.scale.setScalar(scale)
  const { color, position } = rock.children[0].geometry.attributes
  const earthTone = new T.Color()
  const deep = new T.Color('#5c4036')
  const clay = new T.Color('#b5774d')
  for (let i = 0; i < color.count; i += 3) {
    const y =
      (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3
    const shade = 0.83 + color.getY(i) * 0.5
    earthTone
      .copy(clay)
      .lerp(deep, Math.min(1, -y / 10))
      .multiplyScalar(shade)
    for (let j = i; j < i + 3; j++)
      color.setXYZ(j, earthTone.r, earthTone.g, earthTone.b)
  }
}

// Inset three planar panels at the exact breaks used by the simulator.
// The same surface is used for the layout grid and textured island.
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

// One green surface from the inside face over the crown and down to
// the rock. Only the outside varies so the playable edge stays straight.
function perimeter(scene) {
  const positions = [],
    indices = []
  const rand = random(810)
  const sections = 14
  let stride
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < sections; i++) {
      const t = (2 * i) / sections - 1
      function point(r, y, offset = 0) {
        const x = t * r + (i === 0 ? 0 : offset)
        if (side === 0) return [x, y, r]
        if (side === 1) return [r, y, -x]
        if (side === 2) return [-x, y, -r]
        return [-r, y, x]
      }
      // Stagger the outer folds so the triangles reach the crown without
      // forming a horizontal ledge. Keep the same 10% taper at the crest.
      const bottom = i % 2 ? -1.67 - rand() * 0.24 : -2.65 - rand() * 1.02
      const top = 1.1 + rand() * 0.32
      const base = outer + (rand() - 0.5) * 0.25
      const inset = (base - inner) * 0.05
      const fold = i % 2 ? -0.13 - rand() * 0.44 : -0.72 - rand() * 0.58
      const section = [
        point(rockRadius, rockTop),
        point(outer - rand() * 0.42, bottom, (rand() - 0.5) * 0.95),
        point(base + 0.06 + rand() * 0.42, fold, (rand() - 0.5) * 1.12),
        point(base - inset, top),
        point(inner + inset, top),
        point(inner, 0),
      ]
      stride = section.length
      for (const p of section) positions.push(...p)
    }
  }
  // Wrap the last section back to the first, sharing every corner.
  const count = positions.length / 3
  for (let a = 0; a < count; a += stride) {
    const b = (a + stride) % count
    for (let j = 0; j < stride - 1; j++) {
      const u = a + j,
        v = b + j
      indices.push(u, v, u + 1, u + 1, v, v + 1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const hedge = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ color: '#72a850', flatShading: true }),
  )
  hedge.castShadow = hedge.receiveShadow = true
  scene.add(hedge)
}

export function campusIsland(scene, row) {
  foundation(scene)
  grounds(scene)
  perimeter(scene)
  // Quarter turns keep the square trunks parallel to the hedge.
  const plant = (parent, site, i) =>
    put(parent, tree(), site.x, site.z, site.scale, 0, (i * Math.PI) / 2)
  trees.forEach((site, i) => plant(row, site, i))
  batch(row)
  return cornerTreeSites.map((site, i) => {
    const model = plant(scene, site, i)
    batch(model)
    return { site, model }
  })
}
