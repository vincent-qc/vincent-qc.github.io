import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { GLASS_BLUE as glass } from '../../../old/src/scenes/shared/colors.tsx'
import { batch } from '../../lib/visualization/batch.js'
import {
  stairOffsets,
  balconyFloor,
  gatesWalls,
  gatesUpper,
  level,
  flights,
} from '../sim/layout.mjs'
import { addFlight, gatesSteps } from './stair-mesh.js'

const zinc = gatesSteps.riser
const frame = '#e0e4e7'
const cube = new T.BoxGeometry()
const materials = new Map()
function box(parent, color, x, y, z, w, h, d) {
  if (!materials.has(color))
    materials.set(color, new T.MeshStandardMaterial({ color }))
  const o = new T.Mesh(cube, materials.get(color))
  o.scale.set(w, h, d)
  o.position.set(x, y, z)
  parent.add(o)
}

// Reuse the proportions of the portfolio's Gates windows. Keep glass
// separate from the opaque facade to preserve transparency and reflections.
function glassMaterial(renderer) {
  const pmrem = new T.PMREMGenerator(renderer)
  const environment = new RoomEnvironment()
  const envMap = pmrem.fromScene(environment, 0.03, 0.1, 100, {
    size: 64,
  }).texture
  environment.dispose()
  pmrem.dispose()
  return new T.MeshPhysicalMaterial({
    color: glass,
    metalness: 0.9,
    roughness: 0.1,
    envMap,
    envMapIntensity: 0.8,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
    reflectivity: 1,
    transparent: true,
    opacity: 0.85,
  })
}

export function* prepareGates(scene, renderer) {
  const makeParts = () => ({ hall: new T.Group(), panes: new T.Group() })
  const building = makeParts()
  const { hall, panes } = building
  const variants = stairOffsets.map(makeParts)
  // Keep every standard bay at the original upper-row size, even if a story changes height.
  const windowScale = (2.55 * 0.6) / 12
  function windowBay(x, y, z, yaw, full = false, parent = building) {
    const g = new T.Group()
    g.position.set(x, y, z)
    g.rotation.y = yaw
    g.translateZ(0.13)
    g.scale.setScalar(windowScale)
    parent.hall.add(g)
    const pane = g.clone(false)
    parent.panes.add(pane)
    if (full) {
      for (const side of [-1, 1]) {
        box(g, frame, 0, side * 5, 0, 12, 2, 2)
        box(g, frame, side * 7, 0, 0, 2, 12, 2)
      }
      box(pane, glass, 0, 0, -0.5, 12, 8, 1)
    } else {
      for (const side of [-1, 1]) box(g, frame, -2, side * 5, -0.5, 8, 2, 2)
      box(g, frame, -5, 0, -0.5, 2, 8, 2)
      box(pane, glass, 0, 0, -1, 8, 8, 1)
    }
  }
  const { x, X, z, Z, bottom } = balconyFloor
  const cx = (x + X) / 2,
    cz = (z + Z) / 2
  const w = X - x,
    d = Z - z
  const { bottom: ceiling, top } = gatesUpper
  // Ground floor and the exposed edge of the balcony slab.
  const slab = 0.045
  box(
    hall,
    zinc,
    cx,
    (bottom + level - slab) / 2,
    cz,
    w,
    level - bottom - slab,
    d,
  )
  const [rear, east] = gatesWalls
  box(hall, zinc, cx, level - slab / 2, (z + rear.Z) / 2, w, slab, rear.Z - z)
  box(
    hall,
    zinc,
    (east.x + X) / 2,
    level - slab / 2,
    (rear.Z + Z) / 2,
    X - east.x,
    slab,
    Z - rear.Z,
  )
  box(
    hall,
    gatesSteps.tread,
    (x + east.x) / 2,
    level - slab / 2,
    (rear.Z + Z) / 2,
    east.x - x,
    slab,
    Z - rear.Z,
  )
  // The open balcony has glass guards. Both solid wings use the same
  // charcoal cladding as the upper and lower floors.
  for (const b of gatesWalls) {
    box(
      hall,
      zinc,
      (b.x + b.X) / 2,
      (b.top + b.bottom) / 2,
      (b.z + b.Z) / 2,
      b.X - b.x,
      b.top - b.bottom,
      b.Z - b.z,
    )
  }
  // The raised roof covers the southeast quarter of the footprint.
  const band = (top - ceiling) / 6
  const middle = (top + ceiling) / 2
  // The underside sits two slab thicknesses above the main roof.
  const raisedTop = top + 3 * band
  const bayX = cx + w / 4
  const bayZ = cz + d / 4
  const glassY = (raisedTop + ceiling) / 2
  const glassHeight = raisedTop - ceiling - 2 * band
  box(hall, zinc, cx, middle, cz - d / 4, w, top - ceiling, d / 2)
  box(hall, zinc, cx - w / 4, middle, bayZ, w / 2, top - ceiling, d / 2)
  // Wrap the two inward faces from the adjoining roof, including the shared corner.
  const rise = raisedTop - top
  const wallY = top + rise / 2
  box(hall, zinc, cx - band / 2, wallY, bayZ, band, rise, d / 2)
  box(
    hall,
    zinc,
    bayX - band / 2,
    wallY,
    cz - band / 2,
    w / 2 + band,
    rise,
    band,
  )
  for (const y of [ceiling + band / 2, raisedTop - band / 2])
    box(hall, zinc, bayX, y, bayZ, w / 2, band, d / 2)
  // One glass block in the north half of the bay. Keep its faces just
  // clear of the adjoining walls and slabs, with the post in the open half.
  const inset = 0.005
  const glassDepth = bayZ - cz
  box(
    panes,
    glass,
    bayX + inset / 2,
    glassY,
    cz + (glassDepth + inset) / 2,
    w / 2 - inset,
    glassHeight - 2 * inset,
    glassDepth - inset,
  )
  const post = new T.Mesh(
    new T.CylinderGeometry(0.24, 0.24, glassHeight, 12),
    new T.MeshStandardMaterial({ color: frame }),
  )
  post.position.set(bayX, glassY, (bayZ + Z) / 2)
  hall.add(post)
  windowBay(cx - w / 4, middle, Z, 0, true)
  // Repeat the upper left row on the square's ground-floor bridge face.
  // Each asymmetric frame spans -6 to +4 in local X.
  const width = 10 * windowScale
  const gap = (d - 3 * width) / 4
  for (let i = 0; i < 3; i++) {
    const offset = gap + i * (width + gap) + 6 * windowScale
    windowBay(x, middle, z + offset, -Math.PI / 2)
    windowBay(x + offset, level / 2, Z, 0)
    // The left flight replaces the first two lower bays and frees the last.
    windowBay(
      x,
      level / 2,
      z + offset,
      -Math.PI / 2,
      false,
      variants[i < 2 ? 0 : 1],
    )
  }
  // Isolate the one-time WebGL reflection pass from the window geometry.
  yield
  const material = glassMaterial(renderer)
  yield
  function finish({ hall, panes }) {
    batch(hall)
    const glazing = batch(panes, false)
    glazing.material.dispose()
    glazing.material = material
    hall.add(panes)
    scene.add(hall)
    return hall
  }
  finish(building)
  const stairs = new T.Group()
  addFlight(stairs, flights[1], 0, gatesSteps)
  batch(stairs)
  scene.add(stairs)
  const bays = variants.map(finish)
  renderer.shadowMap.needsUpdate = true
  return (index) => {
    stairs.position.z = stairOffsets[index]
    bays.forEach((bay, i) => {
      bay.visible = i === index
    })
  }
}
