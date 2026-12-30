import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { solid } from '../../lib/visualization/trees.js'
import { batch } from '../../lib/visualization/batch.js'
import { campus, block } from './landmarks.js'
import {
  put,
  round,
  group,
  sutro,
  tree,
  skyline,
  palace,
  ferry,
  victorian,
  pastels,
} from './scenery.js'
import { tile, world } from '../../lib/sim/grid.mjs'
import { lawnY } from '../sim/banks.mjs'

const cream = '#fff0d0',
  stone = '#d8cbb4',
  ink = '#344955'

function planter(radius, grass, sides) {
  const g = group()
  round(g, cream, 0, 0.16, 0, radius, 0.16, radius, sides)
  round(g, '#83ad52', 0, 0.245, 0, grass, 0.03, grass, sides)
  return g
}

function palmPlaza() {
  const g = planter(0.74, 0.58, 8)
  round(g, '#a87043', 0, 1.15, 0, 0.15, 1.82, 0.09, 7)

  // One folded blade with a raised spine and a drooping tip.
  const blade = new T.BufferGeometry()
  blade.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, 0, 0.57, 0.15, 0.23, 0.53, 0.32, 0, 0.57, 0.15, -0.23, 1.14, -0.23, 0],
      3,
    ),
  )
  blade.setIndex([0, 1, 2, 0, 2, 3, 2, 1, 4, 2, 4, 3, 0, 3, 1, 1, 3, 4])
  const frond = blade.toNonIndexed()
  frond.computeVertexNormals()
  for (let i = 0; i < 8; i++) {
    const leaf = new T.Mesh(
      frond,
      new T.MeshStandardMaterial({ color: i % 2 ? '#87b845' : '#39834e' }),
    )
    leaf.position.y = 2.02
    leaf.rotation.order = 'YXZ'
    leaf.rotation.y = (i * Math.PI) / 4 + 0.2
    if (i % 2) {
      leaf.rotation.z = 0.46
      leaf.scale.x = 0.83
    }
    g.add(leaf)
  }
  return g
}

// Draw both wings in (x, -z). The long wall runs straight from the
// rectangular end to the bend along Pierpoint Lane.
function mb0Profile(inset) {
  const edge = 1.38 - inset
  const outline = new T.Shape()
  outline.moveTo(-edge, -edge)
  outline.lineTo(-edge, 1.01 - inset)
  outline.bezierCurveTo(-0.94, 1.24 - inset, -0.44, 1.36 - inset, 0.02, 1.36 - inset)
  outline.quadraticCurveTo(0.31 - inset, 1.36 - inset, 0.31 - inset, 1.07)
  outline.lineTo(0.31 - inset, 0.49 + inset)
  outline.lineTo(-0.22 - inset, 0.36 + inset)
  outline.lineTo(-0.22 - inset, -0.2 - inset)
  outline.lineTo(edge, -0.2 - inset)
  outline.lineTo(edge, -edge)
  outline.closePath()
  const geometry = new T.ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false, curveSegments: 8 })
  return geometry.rotateX(-Math.PI / 2)
}

// 550 Terry Francois anchors the corner opposite MB2 on a full block.
function terryFrancois() {
  const g = group()
  const windows = group()
  const frame = '#e3e1d8',
    glass = '#507384'
  // One square plaza, centered half a tile from MB0 in each direction.
  // Both finishes meet at the centerline at exactly the same elevation.
  const half = tile - 0.12
  block(g, stone, (tile - half) / 2, 0.04, -tile / 2, half, 0.08, 2 * half)
  block(g, '#b8bcb6', (tile + half) / 2, 0.04, -tile / 2, half, 0.08, 2 * half)

  // A continuous roof, floor bands and recessed glass around the courtyard.
  const band = mb0Profile(0)
  solid(windows, mb0Profile(0.025), glass, 0, 0.08, 0).scale.y = 1.39
  for (const y of [0.16, 0.59, 1.02, 1.45]) solid(g, band, frame, 0, y - 0.0425, 0).scale.y = 0.085
  // The courtyard face is shorter, so center its divider independently.
  for (const [z, left] of [[1.35, -1.31], [0.23, -0.19]]) {
    for (const x of [left, (left + 1.31) / 2, 1.31])
      block(g, frame, x, 0.81, z, 0.072, 1.32, 0.04)
  }
  block(g, '#b4bec1', 0.26, 1.57, 0.86, 1.8, 0.16, 0.6)

  const courtyard = put(g, planter(0.27, 0.205, 32), 0.98, -0.837)
  put(courtyard, tree(), 0, 0, 0.65, 0.26, Math.PI / 2)
  put(g, palmPlaza(), 0, -tile)

  // Keep the glazing separate from the pale frames.
  batch(g)
  batch(windows).name = 'Mission Bay glass'
  g.add(windows)
  return g
}

function coit() {
  const g = group()
  round(g, stone, 0, 0.04, 0, 0.8, 0.1, 0.79, 10)
  round(g, cream, 0, 0.2, 0, 0.74, 0.25, 0.69, 10)
  // The shaft tapers into the tall arches. The smaller upper arcade
  // steps inward, ending in a narrow parapet around the open lookout.
  const sides = 8, turn = 2 * Math.PI / sides
  round(g, '#ebdbbd', 0, 1.66, 0, 0.535, 2.74, 0.44, sides)
  const baseY = 2.945, stepY = 3.625, top = 3.993
  const ribRadius = 0.483, ribWidth = 0.105, ribDepth = 0.092, tilt = -0.035
  for (let i = 0; i < sides; i++) {
    const a = i * turn
    const s = Math.sin(a), c = Math.cos(a)
    const rib = block(g, cream, ribRadius * s, 1.66, ribRadius * c, ribWidth, 2.74, ribDepth)
    rib.rotation.order = 'YXZ'
    rib.rotation.y = a
    rib.rotation.x = tilt
  }

  // Stack both arcades on the shaft's eight faces. Each rib meets
  // the two adjoining faces at its outer corners.
  const ring = (y, radius) => Array.from({ length: sides }, (_, i) =>
    [radius * Math.sin(i * turn), y, radius * Math.cos(i * turn)])
  const ribEdge = ribRadius + (baseY - 1.66) * Math.tan(tilt) + ribDepth / (2 * Math.cos(tilt))
  const lowerRadius = ribEdge + (ribWidth / 2) * Math.tan(turn / 2)
  const foot = ring(baseY, lowerRadius), shoulder = ring(stepY, lowerRadius)
  const lookoutRadius = 0.44
  const lookout = ring(stepY, lookoutRadius), parapet = ring(top, lookoutRadius)
  // The sloped rim returns down the inside of the open lookout to its floor.
  const innerRadius = lookoutRadius - 0.096
  const rim = ring(top + 0.068, innerRadius), floor = ring(stepY, innerRadius)
  const walls = [], panes = [], deck = []
  function quad(mesh, a, b, c, d) {
    mesh.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  function arcade(bottom, upper, { sill, spring, radius, recess, open = false }) {
    const w = bottom[0][2] * Math.sin(turn / 2)
    const arch = [[-radius, sill], [radius, sill]]
    for (let k = 0; k <= 6; k++) {
      const a = k * Math.PI / 6
      arch.push([radius * Math.cos(a), spring + radius * Math.sin(a)])
    }
    const path = (points) => points.map(([x, y]) => new T.Vector2(x, y))
    function panel(start, end) {
      const half = start[0][2] * Math.sin(turn / 2)
      const low = start[0][1], high = end[0][1]
      const face = [[-half, low], [half, low], [half, high], [-half, high]]
      return T.ShapeUtils.triangulateShape(path(face), [path(arch)])
    }
    const outside = panel(bottom, upper)
    const inside = open && panel(floor, rim)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      const a = bottom[i], b = bottom[j], c = upper[j], d = upper[i]
      // Cut straight through the upper wall and stop at the glass below.
      const dx = (b[0] - a[0]) / (2 * w), dz = (b[2] - a[2]) / (2 * w)
      const cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2
      const inset = ([x, y], depth) => [cx + dx * x + dz * depth, y, cz + dz * x - dx * depth]
      const front = arch.map((p) => inset(p, 0))
      const back = arch.map((p) => inset(p, recess))
      const outer = [a, b, c, d, ...front]
      for (const [u, v, k] of outside) walls.push(...outer[u], ...outer[v], ...outer[k])
      if (open) {
        const inner = [floor[i], floor[j], rim[j], rim[i], ...back]
        for (const [u, v, k] of inside) walls.push(...inner[k], ...inner[v], ...inner[u])
      }
      for (let k = 0; k < front.length; k++) {
        quad(walls, front.at(k - 1), front[k], back[k], back.at(k - 1))
        if (!open && k >= 2) panes.push(...back[0], ...back[k - 1], ...back[k])
      }
    }
  }
  arcade(foot, shoulder, { sill: 3.045, spring: 3.405, radius: 0.12, recess: 0.12 })
  arcade(lookout, parapet, {
    sill: 3.7, spring: 3.825, radius: 0.105, open: true,
    recess: (lookoutRadius - innerRadius) * Math.cos(turn / 2),
  })

  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides
    quad(walls, shoulder[i], shoulder[j], lookout[j], lookout[i])
    quad(walls, parapet[i], parapet[j], rim[j], rim[i])
    deck.push(0, stepY, 0, ...floor[i], ...floor[j])
    walls.push(0, baseY, 0, ...foot[j], ...foot[i])
  }
  for (const [vertices, color] of [[walls, cream], [panes, ink], [deck, '#877e70']]) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.computeVertexNormals()
    solid(g, geometry, color, 0, 0, 0)
  }
  return g
}

export function homes(site, rise) {
  const length = Math.max(site.w, site.d)
  const count = 2 * length
  const width = (length * tile - 1.32) / count
  const vertical = site.d > site.w
  // The projecting bay faces local -Z. Choose the inward normal of the row.
  const angle = vertical
    ? (Math.sign(world(site.x)) * Math.PI) / 2
    : world(site.z) < 0
      ? Math.PI
      : 0
  const g = group()
  const offset = Math.floor(site.color * pastels.length)
  // Facing the bays, screen right is local -X. Count colors from the left
  // without reversing the houses, their footings or the alternating roofs.
  const startsOnLeft = vertical ? angle > 0 : angle === Math.PI
  // One continuous frontage, including across tile boundaries. Step each
  // footing up to the high end of its unit on inclined streets.
  for (let i = 0; i < count; i++) {
    const along = (i - (count - 1) / 2) * width
    const x = vertical ? 0 : along,
      z = vertical ? along : 0
    const ground = (u) =>
      rise(world(site.x) + (vertical ? 0 : u), world(site.z) + (vertical ? u : 0))
    const h = Math.max(ground(along - width / 2), ground(along + width / 2)) + 0.012
    block(g, stone, x, h - 0.07, z, width, 0.14, 1.94).rotation.y = angle
    const fromLeft = startsOnLeft ? i : count - 1 - i
    const house = victorian(pastels[(offset + fromLeft) % pastels.length], i % 2 ? '#714d51' : '#445a71')
    put(g, house, x, z, 0.8, h, angle).scale.x = width / 1.36
  }
  for (const { x, z, size } of site.trees ?? [])
    put(g, tree(), x, z, size, rise(world(site.x) + x, world(site.z) + z) - 0.06)
  return g
}

// Batch the three finishes independently so Daylight can distinguish the
// paint from grass and keep a single uninterrupted reflection on each arch.
function paintedLadies(site, rise) {
  const row = homes(site, rise)
  const walls = group()
  for (const part of row.getObjectsByProperty('name', 'House paint')) walls.attach(part)
  row.updateMatrixWorld(true)
  const panes = row.getObjectsByProperty('name', 'House glass')
  for (const pane of panes) {
    const geometry = pane.geometry.applyMatrix4(pane.matrixWorld)
    const { position, uv } = geometry.attributes
    geometry.computeBoundingBox()
    const center = geometry.boundingBox.getCenter(new T.Vector3())
    // Center a cell of the Daylight glazing grid on the pane, even on a
    // stepped or rotated street. Its position still varies the reflection.
    const u = 0.63 * (Math.round((center.x + center.z) / 0.63 - 0.4) - 0.6)
    const v = 0.8 * (Math.round(center.y / 0.8 - 0.11) + 0.11)
    for (let i = 0; i < position.count; i++) {
      const dx = position.getX(i) - center.x, dz = position.getZ(i) - center.z
      uv.setXY(i, u + dx + dz, v + position.getY(i) - center.y)
    }
    pane.removeFromParent()
  }
  batch(row)
  batch(walls).name = 'House paint'
  const glass = new T.Mesh(mergeGeometries(panes.map((p) => p.geometry)), panes[0].material)
  glass.name = 'House glass'
  glass.receiveShadow = true
  Object.assign(glass.material, { transparent: true, opacity: 0.82, depthWrite: false, roughness: 0.8 })
  row.add(walls, glass)
  return row
}

export function cityLandmark(site, rise, add) {
  const { kind, x, z, w, d } = site
  switch (kind) {
    case 'skyline':
      add(skyline(site), 'Downtown', x, z)
      break
    case 'campus': {
      // The bay is toward -X and +Z. Keep the linked pair on the inner
      // side of a full block, with MB0 in its outermost corner.
      const full = w === 2 && d === 2
      add(
        campus({ sharedBase: full }),
        'Mission Bay',
        full ? x - 0.5 : x,
        z,
        0.985,
        lawnY,
        w > d ? Math.PI / 2 : Math.PI,
      )
      if (full) add(terryFrancois(), 'MB0', x + 0.5, z - 0.5, 1, lawnY, Math.PI)
      break
    }
    case 'palace':
      add(palace(), 'Palace of Fine Arts', x, z)
      break
    case 'ferry':
      add(ferry(), 'Ferry Building', x, z)
      break
    case 'sutro':
      add(sutro(true), 'Sutro Tower', x, z, 0.76, lawnY + rise(world(x), world(z)) - 0.05, 0.3)
      break
    case 'coit':
      add(coit(), 'Coit Tower', x, z, site.scale, lawnY + rise(world(x), world(z)))
      break
    case 'ladies':
      add(paintedLadies(site, rise), 'Painted Ladies', x, z)
      break
  }
}
