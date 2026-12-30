import { block } from '../../lib/visualization/trees.js'
import * as T from 'three'
import { batch } from '../../lib/visualization/batch.js'
import { tile } from '../sim/env.mjs'

const stone = '#d7d6c8',
  steel = '#e0edf0',
  bronze = '#c6945e',
  dark = '#324457'

function fremont() {
  const g = new T.Group()
  block(g, dark, 0, 0.21, 0, 1.66, 0.42, 1.66)
  const rimWidth = 0.085, cornerWidth = 0.16, relief = 0.125
  // Keep the outside dimensions fixed when tuning the depth of the frame.
  const ring = (y, r, slope = 0) =>
    [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ].map(([x, z]) => new T.Vector3(x * r, y + slope * (x - z), z * r))
  const top = ring(5.94, 0.75, 0.245)
  const roofThickness = 0.14
  const roof = top.map(({ x, y, z }) => new T.Vector3(x, y + roofThickness, z))
  const levels = [ring(0.4, 0.99), ring(2.22, 0.92), ring(4.08, 0.84), top]
  const frame = [], reveals = [], lower = [], upper = []

  // AB is the upright corner. Give it a full border on each face, since
  // only the diagonal and horizontal rims meet another rim on the same face.
  function pane(a, b, c, glass) {
    const face = new T.Triangle(a, b, c)
    const normal = face.getNormal(new T.Vector3())
    // Each barycentric weight is the desired inset divided by the
    // corresponding altitude. This keeps all three inner edges parallel.
    const twiceArea = 2 * face.getArea()
    const wa = (b.distanceTo(c) * rimWidth) / twiceArea
    const wb = (c.distanceTo(a) * rimWidth) / twiceArea
    const wc = (a.distanceTo(b) * cornerWidth) / twiceArea
    const offset = new T.Vector3()
      .addScaledVector(a, wa)
      .addScaledVector(b, wb)
      .addScaledVector(c, wc)
    const outer = [a, b, c]
    const rim = outer.map((p) => p.clone().multiplyScalar(1 - wa - wb - wc).add(offset))
    const inset = rim.map((p) => p.clone().addScaledVector(normal, -relief))
    glass.push(...inset)
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3
      frame.push(outer[i], outer[j], rim[j], outer[i], rim[j], rim[i])
      reveals.push(rim[i], rim[j], inset[j], rim[i], inset[j], inset[i])
    }
  }

  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    for (let k = 0; k < levels.length - 1; k++) {
      const a = levels[k][i],
        b = levels[k][j],
        c = levels[k + 1][j],
        d = levels[k + 1][i]
      if ((i + k) % 2 === 0) {
        pane(d, a, b, lower)
        pane(b, c, d, upper)
      } else {
        pane(b, c, a, lower)
        pane(d, a, c, upper)
      }
    }
    frame.push(top[i], top[j], roof[j], top[i], roof[j], roof[i])
  }
  frame.push(roof[0], roof[1], roof[2], roof[0], roof[2], roof[3])
  for (const [points, color] of [
    [frame, steel],
    [reveals, '#a7bdcc'],
    [lower, '#537c9f'],
    [upper, '#83afc8'],
  ]) {
    const geo = new T.BufferGeometry().setFromPoints(points)
    geo.computeVertexNormals()
    g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color })))
  }
  // Keep the foot anchored inside the original top corner.
  block(
    g, steel, top[0].x - cornerWidth / 2, 6.73 + roofThickness / 2, top[0].z + cornerWidth / 2,
    cornerWidth, 0.82 + roofThickness, cornerWidth,
  )
  return g
}

// Salesforce Tower has a rounded square plan that narrows into the crown.
// Use broad facets and group the horizontal sunshades into a few bands.
function salesforce() {
  const g = new T.Group()
  const crown = 7.15, roof = 8.09
  const radius = (y) => {
    const shoulder = Math.max(0, (y - 6.2) / (roof - 6.2))
    return 1.12 - 0.41 * (y / 8.5) ** 2.65 - 0.13 * shoulder ** 2
  }
  function tier(lo, hi, outset, color) {
    const geo = new T.CylinderGeometry(radius(hi) + outset, radius(lo) + outset, hi - lo, 16)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      if (!x && !z) continue
      const scale = Math.hypot(x, z) / Math.cbrt(Math.abs(x) ** 3 + Math.abs(z) ** 3)
      pos.setXYZ(i, x * scale, pos.getY(i), z * scale)
    }
    const facets = geo.toNonIndexed()
    facets.computeVertexNormals()
    const mesh = new T.Mesh(facets, new T.MeshStandardMaterial({ color }))
    mesh.position.y = (hi + lo) / 2
    g.add(mesh)
  }
  // Three paired glass bands give way to a shorter blue band and a tight crown.
  tier(0, 0.49, -0.12, dark)
  for (const [lo, hi, color] of [
    [0.49, 2.39, '#497d9b'],
    [2.39, 4.3, '#5c95af'],
    [4.3, 6.2, '#79afc3'],
    [6.2, crown, '#79afc3'],
  ]) {
    tier(lo, hi, 0, color)
    tier(lo - 0.085, lo + 0.085, 0.055, '#d2e6ed')
  }
  const mid = (crown + roof) / 2
  tier(crown, mid, 0, '#accfdc')
  tier(mid, roof, 0, '#accfdc')
  for (const y of [crown, mid, roof]) tier(y - 0.09, y + 0.09, 0.045, steel)
  tier(roof + 0.08, roof + 0.145, -0.1, '#c1d9e0')
  return g
}

export function transamerica() {
  const g = new T.Group()
  const quartz = '#fff6dd'

  // Cut each band out of the taper. Recess the glass just ahead of an
  // opaque backing so it stays visible against the sky at grazing angles.
  const tip = 7.28, base = 1.16, windowHeight = 0.285
  const glassInset = 0.095
  const width = (y) => base * (1 - y / tip)
  const facade = new T.Shape([
    new T.Vector2(-base, 0), new T.Vector2(base, 0), new T.Vector2(0, tip),
  ])
  const recess = [], glass = []
  function quad(points, a, b, c, d) {
    points.push(a, b, c, a, c, d)
  }
  for (let row = 0; row < 6; row++) {
    const lo = 0.35 + row * 0.85, hi = lo + windowHeight
    const edge = (y, sign) => new T.Vector2(sign * (width(y) - 0.12), y)
    const opening = [edge(lo, -1), edge(lo, 1), edge(hi, 1), edge(hi, -1)]
    facade.holes.push(new T.Path(opening))
    const ring = (depth) => opening.map(({ x, y }) => new T.Vector3(x, y, width(y) - depth))
    const lip = ring(0), back = ring(glassInset + 0.015)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      quad(recess, lip[i], lip[j], back[j], back[i])
    }
    quad(recess, ...back)
    quad(glass, ...ring(glassInset))
  }
  const wall = new T.ShapeGeometry(facade)
  const pos = wall.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setZ(i, width(pos.getY(i)))
  const windows = new T.Group()
  function sides(parent, geometry, color) {
    geometry.computeVertexNormals()
    const material = new T.MeshStandardMaterial({ color })
    for (let i = 0; i < 4; i++) {
      const face = new T.Mesh(geometry, material)
      face.rotation.y = (i * Math.PI) / 2
      parent.add(face)
    }
  }
  sides(g, wall, quartz)
  sides(g, new T.BufferGeometry().setFromPoints(recess), '#b5a383')
  sides(windows, new T.BufferGeometry().setFromPoints(glass), '#567991')
  const panes = batch(windows, false)
  panes.name = 'Transamerica glass'
  panes.material.transparent = true
  panes.material.opacity = 0.6
  panes.material.depthWrite = false
  g.add(panes)

  // The inner end of each wedge extends just inside the pyramid.
  const wingBase = 2.4, wingTop = 5.07, inner = 0.235, outer = 0.745, depth = 0.44
  const profile = new T.Shape([
    new T.Vector2(inner, wingTop),
    new T.Vector2(outer, wingTop),
    new T.Vector2(inner, wingTop + 0.23),
  ])
  const roof = new T.ExtrudeGeometry(profile, { depth, bevelEnabled: false })
  roof.translate(0, 0, -depth / 2)
  const gray = new T.MeshStandardMaterial({ color: '#c7cfcd' })
  for (const side of [-1, 1]) {
    block(g, quartz, side * (inner + outer) / 2, (wingBase + wingTop) / 2, 0,
      outer - inner, wingTop - wingBase, depth)
    const cap = new T.Mesh(roof, gray)
    if (side < 0) cap.rotation.y = Math.PI
    g.add(cap)
  }
  return g
}

function missionBayRoof(g, w, d, h) {
  // The bronze fascia wraps a lower, inset roof with a pale parapet.
  block(g, '#99a8ae', 0, h + 4, 0, w - 14, 3, d - 14)
  for (const side of [-1, 1]) {
    block(g, stone, 0, h + 6, side * (d / 2 - 10), w - 14, 6, 6)
    block(g, stone, side * (w / 2 - 10), h + 6, 0, 6, 6, d - 26)
  }

  const tall = g.name === 'MB1'
  const depth = tall ? 60 : 94
  block(g, steel, tall ? -40 : -78, h + 13, 0, tall ? 72 : 60, 15, depth)

  // One square skylight on MB1 and a pair of longer ones on MB2.
  const pyramid = new T.CylinderGeometry(
    0.36, Math.SQRT1_2, 12, 4, 1, false, Math.PI / 4,
  ).toNonIndexed()
  pyramid.computeVertexNormals()
  const glass = new T.MeshStandardMaterial({ color: '#639bb6' })
  for (const x of tall ? [46] : [0, 78]) {
    block(g, steel, x, h + 7, 0, 60, 5, depth)
    const light = new T.Mesh(pyramid, glass)
    light.scale.set(54, 1, depth - 6)
    light.position.set(x, h + 15.5, 0)
    g.add(light)
  }
}

// Both buildings and the skybridges use the same raised sill height.
const missionBaySill = 24

// The outer edges of a run of evenly spaced bronze posts.
function postEdges(span, bays, post) {
  const edges = []
  for (let i = 0; i <= bays; i++) {
    const center = (i / bays - 0.5) * span
    edges.push(center - post / 2, center + post / 2)
  }
  return edges
}

// Tile the six faces of one closed block. Glass and bronze share edges
// on the same planes, so no post or rail can project past a corner.
function missionBay(name, w, d, rows) {
  const g = new T.Group()
  g.name = name
  const sill = missionBaySill, inset = 10
  const trim = 7, rail = 5, post = 6, pane = 36
  const xs = postEdges(w, name === 'MB2' ? 3 : 2, post)
  const zs = postEdges(d, name === 'MB2' ? 2 : 1, post)
  const ys = [sill - trim / 2, sill + trim / 2]
  for (let row = 1; row <= rows; row++) {
    const top = ys.at(-1) + pane
    ys.push(top, top + (row === rows ? trim : rail))
  }

  // Widen the bronze frame without moving the corners, floors or roof.
  const paneInset = 2
  for (const edges of [xs, ys, zs]) {
    for (let i = 1; i < edges.length - 1; i += 2) {
      edges[i] += paneInset
      edges[i + 1] -= paneInset
    }
  }

  const panes = [], frame = []
  function face(us, vs, point, wall) {
    for (let i = 0; i < us.length - 1; i++) {
      for (let j = 0; j < vs.length - 1; j++) {
        const a = point(us[i], vs[j])
        const b = point(us[i + 1], vs[j])
        const c = point(us[i + 1], vs[j + 1])
        const d = point(us[i], vs[j + 1])
        const vertices = wall && i % 2 && j % 2 ? panes : frame
        vertices.push(...a, ...b, ...c, ...a, ...c, ...d)
      }
    }
  }
  for (const side of [-1, 1]) {
    face(xs, ys, (x, y) => [side * x, y, side * zs.at(-1)], true)
    face(zs, ys, (z, y) => [side * xs.at(-1), y, -side * z], true)
    const y = side > 0 ? ys.at(-1) : ys[0]
    face(xs, zs, (x, z) => [x, y, -side * z], false)
  }

  for (const [vertices, color] of [[panes, '#63859a'], [frame, bronze]]) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geometry.computeVertexNormals()
    g.add(new T.Mesh(geometry, new T.MeshStandardMaterial({ color })))
  }
  block(g, dark, 0, sill / 2, 0, w - 2 * inset, sill, d - 2 * inset)
  missionBayRoof(g, w, d, ys.at(-1) - trim / 2)

  // The main pass draws one vertex-colored mesh. Group zero lets the
  // reflection pass draw just its glass triangles without a second shell.
  const mesh = batch(g)
  mesh.name = 'Mission Bay facade'
  const glassCount = panes.length / 3
  mesh.geometry.addGroup(0, glassCount, 0)
  mesh.geometry.addGroup(glassCount, mesh.geometry.attributes.position.count - glassCount, 1)
  return g
}

function campus({ sharedBase = false } = {}) {
  const g = new T.Group()
  // North is +Z and west is +X in the overhead view. Both west walls
  // line up on Third St, with Pierpoint Lane running east-west between.
  // Exaggerate the lane so both skybridges read at island zoom.
  const gap = 94
  const depth = 100 + gap + 275
  const laneZ = depth / 2 - 100 - gap / 2
  g.scale.setScalar((2 * tile) / (depth + 32))
  const mb1 = missionBay('MB1', 200, 100, 4)
  const mb2 = missionBay('MB2', 275, 150, 2)
  mb1.position.set(0, 0, depth / 2 - 50)
  mb2.rotation.y = Math.PI / 2
  mb2.position.set(25, 0, (275 - depth) / 2)
  if (!sharedBase) {
    block(g, stone, 0, 2.5, mb1.position.z, 220, 5, 120)
    block(g, stone, 25, 2.5, mb2.position.z, 170, 5, 295)
    block(g, '#b8bcb6', 0, 2, laneZ, 220, 4, gap - 20)
  }
  const windows = new T.Group()
  // Keep the two glass spans separated in elevation. Extend their angled
  // ends into each facade so the outer corners meet the buildings too.
  const angle = Math.atan2(60, gap)
  const width = 32
  const length = (gap + width * Math.sin(angle) + 6) / Math.cos(angle)
  for (const sign of [-1, 1]) {
    const y = missionBaySill + 43 + sign * 22
    block(windows, '#86ccdf', 25, y, laneZ, width - 4, 20, length).rotation.y = sign * angle
    block(g, bronze, 25, y + 12, laneZ, width, 4, length).rotation.y = sign * angle
    block(g, bronze, 25, y - 13, laneZ, width, 6, length).rotation.y = sign * angle
  }
  batch(windows).name = 'Mission Bay glass'
  batch(g)
  g.add(mb1, mb2, windows)
  return g
}

export { block, fremont, salesforce, campus }
