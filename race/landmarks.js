import * as T from 'three'
import { batch } from '../little-worlds/batch.js'
import { tile, world } from './env.mjs'
import { landHeight, lawnY } from './banks.mjs'

const stone = '#d7d6c8',
  steel = '#e0edf0',
  bronze = '#c6945e',
  dark = '#324457'
const cube = new T.BoxGeometry()
function block(g, color, x, y, z, w, h, d) {
  const mesh = new T.Mesh(cube, new T.MeshStandardMaterial({ color }))
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  g.add(mesh)
  return mesh
}

function beam(g, a, b, width) {
  const center = a.clone().lerp(b, 0.5)
  const bar = block(g, steel, center.x, center.y, center.z, width, a.distanceTo(b) + 0.012, width)
  bar.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
}

function panel(g, a, b, c, color) {
  const geo = new T.BufferGeometry().setFromPoints([a, b, c])
  geo.computeVertexNormals()
  g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color })))
}

// A single zigzag around the taper, with a high corner and a short spire.
function fremont() {
  const g = new T.Group()
  block(g, stone, 0, 0.06, 0, 2.22, 0.12, 2.22)
  block(g, dark, 0, 0.24, 0, 1.66, 0.35, 1.66)
  const ring = (y, r, slope = 0) =>
    [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ].map(([x, z]) => new T.Vector3(x * r, y + slope * (x - z), z * r))
  const top = ring(5.94, 0.67, 0.245)
  const levels = [ring(0.4, 0.91), ring(2.22, 0.84), ring(4.08, 0.76), top]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    for (let k = 0; k < 3; k++) {
      const a = levels[k][i],
        b = levels[k][j],
        c = levels[k + 1][j],
        d = levels[k + 1][i]
      if ((i + k) % 2 === 0) {
        panel(g, a, b, d, '#537c9f')
        panel(g, d, b, c, '#83afc8')
        beam(g, b, d, 0.145)
      } else {
        panel(g, a, b, c, '#537c9f')
        panel(g, a, c, d, '#83afc8')
        beam(g, a, c, 0.145)
      }
    }
  }
  panel(g, top[0], top[1], top[2], steel)
  panel(g, top[0], top[2], top[3], steel)
  beam(g, top[0], top[0].clone().setY(7.14), 0.105)
  return g
}

// Salesforce Tower has a rounded square plan that narrows into the crown.
// Use broad facets and group the horizontal sunshades into a few bands.
function salesforce() {
  const g = new T.Group()
  block(g, stone, 0, 0.06, 0, 2.7, 0.12, 2.7)
  const radius = (y) => 1.12 - 0.41 * (y / 8.5) ** 2.65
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
  tier(0.12, 0.49, -0.12, dark)
  for (let i = 0; i < 9; i++) {
    const y = 0.49 + i * 0.74
    tier(y, y + 0.74, 0, i < 3 ? '#497d9b' : i < 6 ? '#5c95af' : '#79afc3')
    tier(y - 0.045, y + 0.055, 0.048, '#b6d3dc')
  }
  tier(7.15, 8.41, 0, '#accfdc')
  for (const y of [7.15, 7.57, 7.99, 8.41]) tier(y - 0.075, y + 0.075, 0.04, steel)
  tier(8.475, 8.54, -0.1, '#c1d9e0')
  return g
}

export function transamerica() {
  const g = new T.Group()
  const quartz = '#fff6dd'
  block(g, stone, 0, 0.06, 0, 2.65, 0.12, 2.65)
  block(g, dark, 0, 0.43, 0, 1.62, 0.64, 1.62)

  // Leave the edges white around the grouped window rows. The same
  // taper continues through the solid crown all the way to the point.
  const tip = 7.28
  const width = (y) => (1.16 * (tip - y)) / (tip - 0.74)
  for (let i = 0; i < 4; i++) {
    const face = new T.Group()
    face.rotation.y = (i * Math.PI) / 2
    g.add(face)
    const left = new T.Vector3(-1.16, 0.74, 1.16)
    const right = new T.Vector3(1.16, 0.74, 1.16)
    panel(face, left, right, new T.Vector3(0, tip, 0), quartz)
    const foot = new T.Vector3(0, 0.14, 1.16)
    beam(face, left, foot, 0.14)
    beam(face, right, foot, 0.14)
    const edge = (y, sign) => new T.Vector3(sign * (width(y) - 0.12), y, width(y) + 0.008)
    for (let row = 0; row < 8; row++) {
      const y = 0.98 + row * 0.56
      const a = edge(y, -1),
        b = edge(y, 1)
      const c = edge(y + 0.19, 1),
        d = edge(y + 0.19, -1)
      panel(face, a, b, c, '#617883')
      panel(face, a, c, d, '#617883')
    }
  }
  // Twin vertical wings emerge from the sloping walls below the spire.
  for (const side of [-1, 1]) {
    block(g, quartz, side * 0.49, 3.97, 0, 0.51, 3.5, 0.44)
    block(g, '#c7cfcd', side * 0.49, 5.74, 0, 0.52, 0.06, 0.45)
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

  if (g.name === 'MB1') {
    // A stepped mechanical penthouse.
    block(g, stone, -42, h + 11, 5, 70, 12, 42)
    block(g, steel, -50, h + 20, 5, 54, 6, 42)
    block(g, stone, 40, h + 8, -5, 74, 7, 39)
  } else {
    // Low, faceted skylights across the longer roof of MB2.
    block(g, stone, -80, h + 10, 0, 54, 11, 94)
    block(g, steel, -86, h + 18, 0, 42, 5, 94)
    const glass = new T.CylinderGeometry(
      0.36,
      Math.SQRT1_2,
      9,
      4,
      1,
      false,
      Math.PI / 4,
    ).toNonIndexed()
    glass.computeVertexNormals()
    for (const x of [-20, 32, 84]) {
      block(g, steel, x, h + 7, 0, 35, 5, 94)
      const light = new T.Mesh(glass, new T.MeshStandardMaterial({ color: '#639bb6' }))
      light.scale.set(29, 1, 88)
      light.position.set(x, h + 14, 0)
      g.add(light)
    }
  }
}

// Approximate dimensions in feet, with the long facade along local X.
function missionBay(name, w, d, h) {
  const g = new T.Group()
  g.name = name
  block(g, dark, 0, 12, 0, w - 12, 20, d - 12)
  block(g, '#63859a', 0, (h + 20) / 2, 0, w, h - 20, d)
  for (const y of [21, h]) block(g, bronze, 0, y, 0, w + 4, 7, d + 4)
  // Group the stories into a few broad bands, with the bronze fins in front.
  const bays = Math.round(w / 48)
  for (const side of [-1, 1]) {
    const z = (side * d) / 2
    for (let y = 48; y < h - 10; y += 32) block(g, '#455f73', 0, y, z, w, 4, 2)
    for (let i = 0; i <= bays; i++)
      block(g, bronze, (i / bays - 0.5) * w, (h + 20) / 2, z, 5, h - 20, 5)
    for (const step of [-1, 1])
      block(
        g,
        steel,
        (side * w) / 2,
        h * (0.58 - 0.1 * step),
        step * d * 0.22,
        3,
        h * 0.2,
        d * 0.43,
      )
  }
  missionBayRoof(g, w, d, h)
  batch(g)
  return g
}

function campus() {
  const g = new T.Group()
  // North is +Z and west is +X in the overhead view. Both west walls
  // line up on Third St, with Pierpoint Lane running east-west between.
  const gap = 65
  const depth = 100 + gap + 275
  const laneZ = depth / 2 - 100 - gap / 2
  g.scale.setScalar((2 * tile) / (depth + 32))
  const mb1 = missionBay('MB1', 200, 100, 176)
  const mb2 = missionBay('MB2', 275, 150, 105)
  mb1.position.set(0, 0, depth / 2 - 50)
  mb2.rotation.y = Math.PI / 2
  mb2.position.set(25, 0, (275 - depth) / 2)
  block(g, stone, 0, 2.5, mb1.position.z, 220, 5, 120)
  block(g, stone, 25, 2.5, mb2.position.z, 170, 5, 295)
  block(g, '#b8bcb6', 0, 2, laneZ, 220, 4, gap - 20)
  // Cross from MB1's long south face to MB2's short north end.
  const length = Math.hypot(gap, 36) + 14
  for (const sign of [-1, 1]) {
    const y = 63 + sign * 17
    const angle = Math.atan2(sign * 36, gap)
    block(g, '#a4d4df', 32, y, laneZ, 14, 14, length).rotation.y = angle
    block(g, dark, 32, y - 8, laneZ, 16, 3, length).rotation.y = angle
  }
  batch(g)
  g.add(mb1, mb2)
  return g
}

export function addLandmarks(land, sites) {
  function tower(model, name, site) {
    model.name = name
    model.position.set(world(site.x), lawnY, world(site.z))
    batch(model)
    return model
  }
  const offices = campus()
  offices.name = 'Mission Bay'
  const [corner] = sites.campus
  offices.position.set(world(corner.x + 0.5), lawnY, world(corner.z + 0.5))
  const landmarks = [
    tower(fremont(), '181 Fremont', sites.fremont),
    tower(salesforce(), 'Salesforce Tower', sites.salesforce),
    offices,
  ]
  land.add(...landmarks)

  // In the orthographic race view every sightline points toward the
  // camera along the same vector. Fade only the obstructing structure.
  land.updateWorldMatrix(true, true)
  const buildings = []
  for (const group of landmarks) {
    group.traverse((mesh) => {
      if (!mesh.isMesh) return
      const bounds = new T.Box3().setFromObject(mesh).expandByScalar(0.75)
      mesh.material.transparent = true
      mesh.renderOrder = 2
      buildings.push({ bounds, material: mesh.material })
    })
  }
  const ray = new T.Ray()
  return (camera, cars, dt) => {
    camera.getWorldDirection(ray.direction).negate()
    for (const { bounds, material } of buildings) {
      const blocked = cars.some(({ x, z }) => {
        ray.origin.set(x, landHeight + 0.5, z)
        return ray.intersectsBox(bounds)
      })
      material.opacity = T.MathUtils.damp(
        material.opacity,
        blocked ? 0.14 : 1,
        blocked ? 45 : 12,
        dt,
      )
    }
  }
}
