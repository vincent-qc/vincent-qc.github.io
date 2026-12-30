import * as T from 'three'
import { earth } from './earth.js'
import { random } from '../util/random.mjs'
import { boardWidth } from '../sim/grid.mjs'

// Keep the entire border outside the playable square. Its inside face is
// the same line as the solid barrier in the layout and the training map.
const inner = boardWidth / 2
const outer = inner + 0.74
const rockRadius = outer - 0.6
const rockTop = -0.65
const sectionsPerSide = 14

// A level playing field uses the whole ring. Sloped islands can assemble
// the same rock and panels separately to meet their terrain and water.
export function addFoundation(scene, { wall, rock, tip }) {
  addRock(scene, rock, tip)
  addBorder(scene, borderColumns(), wall)
}

// All three islands start with this exact silhouette in world space.
// The original ice palette is already suited to Ski Mountain.
export function addWinterRock(scene) {
  const rock = new T.Group()
  scene.add(rock)
  earth(rock)
  const scale = rockRadius / 11.74
  rock.position.y = rockTop + 0.18 * scale
  rock.scale.setScalar(scale)
  return rock
}

export function addRock(scene, topColor, tipColor, ceiling) {
  const rock = addWinterRock(scene)
  const scale = rock.scale.x
  const { color, position } = rock.children[0].geometry.attributes
  const earthTone = new T.Color()
  const deep = new T.Color(tipColor)
  const top = new T.Color(topColor)
  for (let i = 0; i < color.count; i += 3) {
    const y =
      (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3
    const shade = 0.83 + color.getY(i) * 0.5
    earthTone
      .copy(top)
      .lerp(deep, Math.min(1, -y / 10))
      .multiplyScalar(shade)
    for (let j = i; j < i + 3; j++)
      color.setXYZ(j, earthTone.r, earthTone.g, earthTone.b)
  }
  if (ceiling) {
    for (let i = 0; i < position.count; i++) {
      const limit = ceiling(position.getX(i) * scale, position.getZ(i) * scale)
      const local = (limit - rock.position.y) / scale
      if (position.getY(i) > local) position.setY(i, local)
    }
  }
}

// Traverse the four sides in order, starting at the front left. Each column
// runs from the rock through the pointed skirt and crown to the playing field.
export function borderColumns() {
  const columns = []
  const rand = random(810)
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < sectionsPerSide; i++) {
      const t = (2 * i) / sectionsPerSide - 1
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
      columns.push(section)
    }
  }
  return columns
}

// Connect a broad cliff panel to a more finely sampled terrain edge.
// Keep every bend in the slope, but skip extra points on level stretches.
export function stitchEdge(left, right, start, end, sample, triangle) {
  triangle(left, right, sample(start))
  let from = start
  for (let j = start + 1; j <= end; j++) {
    if (j < end && sample(j - 1)[1] === sample(j)[1] && sample(j)[1] === sample(j + 1)[1]) continue
    triangle(sample(from), right, sample(j))
    from = j
  }
}

// Both solid and layered rims use the same diagonal across each panel.
// Leave the last gap open for islands with a shoreline.
export function stitchBorder(columns, closed, triangle) {
  const count = closed ? columns.length : columns.length - 1
  for (let i = 0; i < count; i++) {
    const a = columns[i], b = columns[(i + 1) % columns.length]
    for (let j = 0; j < a.length - 1; j++) {
      triangle(a[j], b[j], a[j + 1], j)
      triangle(a[j + 1], b[j], b[j + 1], j)
    }
  }
}

function addBorder(scene, columns, color) {
  const positions = [], indices = []
  const rows = columns.map(column => column.map(point => {
    positions.push(...point)
    return positions.length / 3 - 1
  }))
  stitchBorder(rows, true, (a, b, c) => indices.push(a, b, c))
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const wall = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, flatShading: true }))
  wall.castShadow = wall.receiveShadow = true
  scene.add(wall)
}
