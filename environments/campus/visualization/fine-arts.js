import * as T from 'three'
import { uFloor, uRoof } from './hip-roof.js'
import { batch } from '../../lib/visualization/batch.js'

// Local +Z faces the Mall. The upper wings share a single pitched roof
// with the back range, leaving the lower gallery roof visible between them.
const brick = '#e7d1aa'
export const campusBaseColor = '#cfbe9f'
const recess = '#b59f7c'
// The horizontal tread receives more skylight than the recessed back wall.
const recessFloor = '#b5a383'
const glazing = '#567991'
const slate = '#929ca5'
const cube = new T.BoxGeometry()

// Offset both sides of the U equally so the ridges stay over the walls.
function upperPlan(offset = 0) {
  return {
    x: 4 + offset,
    z: 2.4 + offset,
    leftEdge: -2.06 + offset,
    rightEdge: 2.06 - offset,
    back: 0.46 - offset,
  }
}

export function addFineArts(scene, bounds) {
  const hall = new T.Group()
  const windows = new T.Group()
  hall.position.set((bounds.x + bounds.X) / 2, 0, (bounds.z + bounds.Z) / 2)
  hall.rotation.y = Math.PI
  hall.scale.set((bounds.X - bounds.x) / 8, 1, (bounds.Z - bounds.z) / 4.8)
  const paints = new Map()
  function part(geometry, color, x, y, z, parent = hall) {
    if (!paints.has(color))
      paints.set(color, new T.MeshStandardMaterial({ color }))
    const mesh = new T.Mesh(geometry, paints.get(color))
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  function box(color, x, y, z, w, h, d) {
    part(cube, color, x, y, z).scale.set(w, h, d)
  }
  function extrude(shape, color, x, y, z, depth) {
    return part(
      new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
        curveSegments: 8,
      }),
      color,
      x,
      y,
      z,
    )
  }

  // Leave equal strips of masonry at both ends and between the arches.
  const archCount = 3
  const radius = 0.55
  const gap = (8 - archCount * 2 * radius) / (archCount + 1)
  const spacing = gap + 2 * radius
  box(campusBaseColor, 0, 0.11, 0, 8, 0.22, 4.8)
  const baseHeight = 2.08 - 0.22
  const plan = upperPlan()
  const rearDepth = 0.48
  const sideDepth = (rearDepth * hall.scale.z) / hall.scale.x
  const innerX = plan.x - sideDepth
  const innerZ = plan.z - rearDepth
  box(
    brick,
    0,
    0.22 + baseHeight / 2,
    -0.25 + rearDepth / 2,
    2 * innerX,
    baseHeight,
    4.3 - rearDepth,
  )
  const facade = new T.Shape()
  facade.moveTo(-4, 0)
  for (let i = 0; i < archCount; i++) {
    const x = (i - (archCount - 1) / 2) * spacing
    facade.lineTo(x - radius, 0)
    facade.lineTo(x - radius, 0.91)
    facade.absarc(x, 0.91, radius, Math.PI, 0, true)
    facade.lineTo(x + radius, 0)
    box(recess, x, 0.97, 1.91, 1.14, 1.5, 0.02)
    box(recessFloor, x, 0.225, 2.16, 2 * radius, 0.01, 0.48)
  }
  facade.lineTo(4, 0)
  facade.lineTo(4, baseHeight)
  facade.lineTo(-4, baseHeight)
  facade.closePath()
  extrude(facade, brick, 0, 0.22, 1.9, 0.5)
  box('#787f85', 0, 2.1, 0.91, 4.12, 0.04, 2.74)
  box(brick, 0, 2.15, 2.34, 4.12, 0.14, 0.12)

  // Stop the wings behind the two recessed column bays.
  const roofBase = 3.54
  const depth = 0.4
  const front = plan.z - depth
  const span = plan.x - plan.rightEdge
  const opening = 1.22
  const jamb = (span - opening) / 2
  const trim = 0.15
  const mid = (roofBase + 2.08) / 2
  part(
    uFloor({ ...plan, front, x: innerX, z: innerZ }, roofBase - 2.08),
    brick,
    0,
    2.08,
    0,
  )
  for (const side of [-1, 1]) {
    const x = side * (plan.x - span / 2)
    const z = front + depth / 2
    const height = roofBase - 2.08 - 2 * trim
    box(recess, x, mid, front + 0.01, opening, height, 0.02)
    for (const sign of [-1, 1]) {
      box(brick, x + (sign * (opening + jamb)) / 2, mid, z, jamb, height, depth)
      box(brick, x, mid + (sign * (height + trim)) / 2, z, span, trim, depth)
    }
    box(brick, x, mid, z, 0.25, height, 0.25)
  }
  // Match the brick piers and end gaps across the rear and both sides.
  const windowScale = 1.2
  const upperHeight = 0.78 * windowScale
  const rows = [
    [2.735, upperHeight],
    [1.07, 1.12 * windowScale],
  ]
  const sideWidth = (upperHeight * 1.2) / hall.scale.z
  const sideGap = (2 * plan.z - 2 * sideWidth) / 3
  const sideOffset = (sideWidth + sideGap) / 2
  const rearGap = (sideGap * hall.scale.z) / hall.scale.x
  const rearWidth = (2 * plan.x - 4 * rearGap) / 3
  const pitch = rearWidth + rearGap

  function glazedWall(shape, centers, width, x, z, depth, angle = 0) {
    for (const center of centers) {
      for (const [y, height] of rows) {
        const hole = new T.Path()
        hole.moveTo(center - width / 2, y - height / 2)
        hole.lineTo(center - width / 2, y + height / 2)
        hole.lineTo(center + width / 2, y + height / 2)
        hole.lineTo(center + width / 2, y - height / 2)
        hole.closePath()
        shape.holes.push(hole)
        // The side walls extrude from the outer face on the right only.
        const paneDepth = depth / 2
        const paneCenter = x < 0 ? paneDepth / 2 : depth - paneDepth / 2
        const pane = part(cube, glazing, center, y, paneCenter, windows)
        pane.scale.set(width, height, paneDepth)
        pane.rotateY(angle)
        pane.position.applyQuaternion(pane.quaternion)
        pane.position.x += x
        pane.position.z += z
      }
    }
    extrude(shape, brick, x, 0, z, depth).rotateY(angle)
  }

  const rear = new T.Shape()
  rear.moveTo(-plan.x, 0.22)
  rear.lineTo(plan.x, 0.22)
  rear.lineTo(plan.x, roofBase)
  rear.lineTo(-plan.x, roofBase)
  rear.closePath()
  glazedWall(rear, [-pitch, 0, pitch], rearWidth, 0, -plan.z, rearDepth)

  // The ground-floor arches project slightly farther into the hall than
  // the upper bays. Step the side wall to meet both without overlap.
  for (const x of [-innerX, plan.x]) {
    const side = new T.Shape()
    side.moveTo(-innerZ, 0.22)
    side.lineTo(1.9, 0.22)
    side.lineTo(1.9, 2.08)
    side.lineTo(front, 2.08)
    side.lineTo(front, roofBase)
    side.lineTo(-innerZ, roofBase)
    side.closePath()
    glazedWall(
      side,
      [-sideOffset, sideOffset],
      sideWidth,
      x,
      0,
      sideDepth,
      -Math.PI / 2,
    )
  }
  const eaves = upperPlan(0.24)
  part(uFloor(eaves, 0.06), slate, 0, roofBase, 0)
  part(uRoof(eaves, 0.84, { hipped: true }), slate, 0, roofBase + 0.06, 0)
  batch(hall)
  const panes = batch(windows, false)
  panes.material.transparent = true
  panes.material.opacity = 0.6
  panes.material.depthWrite = false
  hall.add(windows)
  scene.add(hall)
}
