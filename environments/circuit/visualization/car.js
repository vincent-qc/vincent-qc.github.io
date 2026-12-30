import * as T from 'three'
import { group, box } from '../../lib/visualization/models.js'
import { batch } from '../../lib/visualization/batch.js'
import { dragon } from '../../lib/visualization/bots.js'
import { landHeight } from '../sim/banks.mjs'
import { wheelRadius } from '../sim/physics.mjs'
const white = '#fff6dd',
  ink = '#29384c',
  gold = '#ffbb35'
function solid(parent, color, x, y, z, w, h, d, geometry = new T.BoxGeometry()) {
  const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }))
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  parent.add(m)
  return m
}
// Keep the two complete neck rings below the skull. Shape the lower one
// into the seat and let the upper one flex with the driver's head.
const driverScale = 0.72,
  headHeight = 0.625
function driver(body, template, index) {
  const actor = dragon(body, index * 2, group, template)
  const { head, back } = actor
  const skin = actor.root.getObjectByName('Dragon')
  const geo = skin.geometry.clone()
  const { position, skinIndex, skinWeight } = geo.attributes
  const keep = []
  const upperBody = new Set()
  const pivot = head.position.clone().add(back.position)
  const seatY = pivot.y + (0.36 - headHeight) / driverScale
  for (let i = 0; i < position.count; i++) {
    const weight =
      (skinIndex.getX(i) === 1 ? skinWeight.getX(i) : 0) +
      (skinIndex.getY(i) === 1 ? skinWeight.getY(i) : 0)
    if (weight < 0.3) continue
    upperBody.add(i)
    const t = T.MathUtils.smoothstep(weight, 0.3, 0.7)
    position.setY(i, T.MathUtils.lerp(seatY, position.getY(i), t))
    position.setX(i, position.getX(i) * (0.87 + 0.13 * t))
    skinIndex.setXYZW(i, 0, 1, 0, 0)
    skinWeight.setXYZW(i, 1 - t, t, 0, 0)
  }
  const idx = geo.index.array
  for (let i = 0; i < idx.length; i += 3) {
    if (upperBody.has(idx[i]) && upperBody.has(idx[i + 1]) && upperBody.has(idx[i + 2]))
      keep.push(idx[i], idx[i + 1], idx[i + 2])
  }
  geo.setIndex(keep)
  geo.computeVertexNormals()
  skin.geometry = geo
  back.clear().add(head)
  skin.clear().add(back)
  body.add(skin)
  actor.root.removeFromParent()
  skin.scale.setScalar(driverScale)
  skin.position.set(0, headHeight - pivot.y * driverScale, -0.125 - pivot.z * driverScale)
  return head
}

function steeringWheel(body, index) {
  const scales = index ? '#e67253' : '#599fc5'
  const oval = new T.SphereGeometry(1, 16, 10)
  const rim = group(body, 0, 0.472, 0.306)
  const radius = 0.137
  rim.rotation.x = 1.07
  solid(rim, ink, 0, 0, 0, 1, 1, 1, new T.TorusGeometry(radius, 0.021, 8, 24))
  box(rim, ink, 0, 0, 0, radius * 2, 0.035, 0.028)
  box(rim, ink, 0, -radius / 2, 0, 0.035, radius, 0.028)
  box(rim, gold, 0, radius, 0, 0.038, 0.046, 0.046, 0.01)
  solid(rim, ink, 0, 0, 0.089, 1, 1, 1, new T.CylinderGeometry(0.029, 0.037, 0.22, 12)).rotation.x =
    Math.PI / 2

  // Batch both paws with the wheel so the grip never slips. Reach from
  // the shoulders to the moving grips in the car body's local frame.
  const sleeve = new T.CapsuleGeometry(1, 2, 5, 12).rotateX(Math.PI / 2).scale(1, 1, 0.5)
  const arms = [-1, 1].map((side) => {
    const grip = new T.Vector3(side * radius, 0, -0.014)
    solid(rim, scales, grip.x, grip.y, grip.z, 0.06, 0.062, 0.055, oval)
    const shoulder = new T.Vector3(side * 0.159, 0.496, -0.064)
    const arm = solid(body, scales, 0, 0, 0, 0.058, 0.061, 1, sleeve)
    return { arm, shoulder, grip }
  })
  batch(rim)
  const forward = new T.Vector3(0, 0, 1)
  const reach = new T.Vector3()
  return (steer) => {
    rim.rotation.z = Math.atan(1.25 * steer)
    for (const { arm, shoulder, grip } of arms) {
      reach.copy(grip).applyQuaternion(rim.quaternion).add(rim.position).sub(shoulder)
      arm.position.copy(shoulder).addScaledVector(reach, 0.5)
      arm.scale.z = reach.length() / 2 + 0.022
      arm.quaternion.setFromUnitVectors(forward, reach.normalize())
    }
  }
}

export function car(scene, template, index) {
  const root = group(scene),
    body = group(root),
    paint = index ? '#ff5037' : '#178bf4'
  box(body, ink, 0, 0.135, 0, 0.56, 0.13, 1.22)
  box(body, paint, 0, 0.26, -0.13, 0.58, 0.24, 0.92, 0.09)
  box(body, paint, 0, 0.23, 0.4, 0.28, 0.19, 0.6)
  box(body, white, 0, 0.33, 0.49, 0.085, 0.018, 0.4)
  box(body, ink, 0, 0.38, -0.09, 0.49, 0.08, 0.49)
  box(body, ink, 0, 0.455, -0.306, 0.39, 0.18, 0.082)
  box(body, paint, 0, 0.13, 0.62, 0.78, 0.086, 0.18)
  box(body, ink, 0, 0.38, -0.59, 0.14, 0.26, 0.12)
  box(body, paint, 0, 0.51, -0.6, 0.81, 0.085, 0.19)
  for (const d of [-1, 1]) {
    box(body, white, d * 0.27, 0.26, 0, 0.075, 0.11, 0.47)
    box(body, white, d * 0.34, 0.54, -0.6, 0.05, 0.17, 0.23)
    box(body, gold, d * 0.29, 0.18, 0.61, 0.105, 0.026, 0.1)
  }
  batch(body)
  const turnWheel = steeringWheel(body, index)
  const wheels = []
  for (const d of [-1, 1])
    for (const z of [-0.4, 0.415]) {
      const pivot = group(root, 0.306 * d, 0.166, z),
        wheel = group(pivot)
      for (const [r, w, c] of [
        [wheelRadius, 0.161, '#202637'],
        [0.098, 0.171, white],
        [0.059, 0.18, ink],
      ]) {
        solid(wheel, c, 0, 0, 0, 1, 1, 1, new T.CylinderGeometry(r, r, w, 20)).rotation.z =
          Math.PI / 2
      }
      batch(wheel)
      solid(wheel, paint, d * 0.092, 0, 0, 0.012, 0.15, 0.028)
      wheels.push({ pivot, wheel })
    }
  const head = driver(body, template, index)
  const restY = head.position.y
  // Keep the island's shadow map static and move a contact shadow with each kart.
  root.traverse((m) => {
    m.castShadow = false
  })
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 20),
    new T.MeshBasicMaterial({
      color: 0x152133,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(0.48, 0.77, 1)
  shadow.position.y = 0.002
  root.add(shadow)
  return (state, t, ground) => {
    root.visible = !!state
    if (!root.visible) return
    const { x, z, a, steer, yaw, vx, vz } = state
    const speed = Math.hypot(vx, vz)
    const lean = T.MathUtils.clamp((yaw * speed) / 16, -1, 1)
    // Fit the model to the four tire contacts as it crosses the verge.
    // The training simulation and the live race both stay planar.
    const cos = Math.cos(a),
      sin = Math.sin(a)
    const [rearRight, frontRight, rearLeft, frontLeft] = state.wheels.map(({ forward, side }) =>
      ground(x + forward * cos - side * sin, z + forward * sin + side * cos),
    )
    const rear = (rearRight + rearLeft) / 2,
      front = (frontRight + frontLeft) / 2
    const wheelbase = state.wheels[1].forward - state.wheels[0].forward
    const trackWidth = state.wheels[0].side - state.wheels[2].side
    const incline = Math.atan2(rear - front, wheelbase)
    const bank = Math.atan2(
      (frontLeft + rearLeft - frontRight - rearRight) * Math.cos(incline),
      2 * trackWidth,
    )
    const height = Math.max(ground(x, z), (rear + front) / 2)
    root.position.set(x, landHeight + 0.004 + height, z)
    root.rotation.set(incline, Math.PI / 2 - a, bank, 'YXZ')
    const pitch = state.brake * Math.min(1, speed / 3)
    body.rotation.x = 0.04 * pitch
    body.rotation.z = lean * 0.075
    const bob = 0.009 * Math.sin(4 * t + index) + 0.012 * Math.min(1, speed) * Math.sin(21 * t)
    head.position.y = restY + bob / driverScale
    head.rotation.set(
      -0.18 + 0.025 * Math.sin(5 * t + index) + 0.065 * pitch,
      -steer * 0.68,
      -lean * 0.26,
    )
    turnWheel(steer)
    for (const [i, { pivot, wheel }] of wheels.entries()) {
      if (pivot.position.z > 0) pivot.rotation.y = -steer
      wheel.rotation.x = state.wheels[i].phase
    }
  }
}
