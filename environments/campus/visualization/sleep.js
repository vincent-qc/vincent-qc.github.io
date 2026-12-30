import * as T from 'three'

const lerp = (a, b, t) => a + (b - a) * t
const ease = (a, b, t) => T.MathUtils.smoothstep(t, a, b)
const tau = 2 * Math.PI

function badge(points) {
  const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  shape.closePath()
  return new T.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSize: 0.055,
    bevelThickness: 0.05,
    bevelSegments: 1,
  })
}
const snooze = badge([
  [-0.75, 1],
  [0.75, 1],
  [0.75, 0.67],
  [-0.31, -0.63],
  [0.75, -0.63],
  [0.75, -1],
  [-0.75, -1],
  [-0.75, -0.67],
  [0.31, 0.63],
  [-0.75, 0.63],
])

export function sleep(a) {
  const { root, back, head, rudder, tip, wings, paws, eyes } = a
  const fx = new T.Group()
  root.parent.add(fx)
  const pieces = Array.from({ length: 2 }, () => {
    // Keep sleep marks legible beside tall cover, like the role marker.
    const z = new T.Mesh(
      snooze,
      new T.MeshBasicMaterial({
        color: '#214c78',
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    )
    z.renderOrder = 4
    fx.add(z)
    return z
  })
  const spine = new T.Vector3(0, 0, 1)
  const face = new T.Quaternion()
  function show(m, x, y, z, size, spin = 0) {
    m.visible = size > 0.001
    if (!m.visible) return
    m.position.set(x, y, z)
    m.scale.setScalar(size)
    m.quaternion.copy(face)
    m.rotateZ(spin)
  }
  // The walk cycle only rotates the neck and tail. Restore the extra
  // translations from curling up before returning this rig to play.
  const joints = [back, head, rudder, tip, ...paws]
  const origins = joints.map((j) => j.position.clone())
  const rest = origins.slice(4)
  // Start the curl from the last visible stride, including any lifted paws.
  const stride = new Map()
  sample.capture = () => {
    for (const joint of [...joints, eyes, ...wings.map((w) => w.wing)]) {
      stride.set(joint, {
        position: joint.position.clone(),
        rotation: joint.quaternion.clone(),
        scale: joint.scale.clone(),
      })
    }
  }
  sample.reset = () => {
    stride.clear()
    joints.forEach((j, i) => j.position.copy(origins[i]))
    fx.visible = false
  }
  sample.reset()
  return sample

  function sample(t, camera) {
    fx.visible = true
    face.copy(camera.quaternion)
    const cycle = (t * tau) / 4
    const breath = Math.sin(cycle * 2)
    // poseDragon placed the rig on the terrain. Let the Zs drift up
    // in the camera plane, even when looking straight down.
    fx.position.copy(root.position)
    fx.position.y += 0.4
    fx.quaternion.copy(face)
    face.identity()
    back.rotation.set(0, 0, 0)
    head.rotation.set(
      -0.23 + 0.03 * breath,
      0.1 * Math.sin(cycle * 2),
      0.028 * breath,
    )
    rudder.rotation.set(0.045 * breath, 0.27 * Math.sin(2 * cycle), 0)
    tip.rotation.set(0.05 * breath, 0.36 * Math.sin(2 * cycle - 0.7), 0)
    const blink = ease(0.04, 0.32, t)
    pieces.forEach((m, i) => {
      // Two quick Zs, then 0.4 seconds clear after the second fades.
      const spacing = 0.325,
        lifetime = 1.1
      const age = ((t - 0.48) % (spacing + lifetime + 0.4)) - i * spacing
      if (age < 0 || age >= lifetime) {
        m.visible = false
        return
      }
      const u = age / lifetime
      m.material.opacity = ease(0, 0.12, u) - ease(0.66, 1, u)
      show(
        m,
        0.52 + 0.62 * u,
        0.45 + 1.55 * u,
        0.48,
        (0.13 + 0.1 * u) * ease(0, 0.12, u),
        -0.24 + u * 0.46,
      )
    })
    eyes.scale.y = lerp(1, 0.08, blink)
    for (const { wing, side } of wings)
      wing.rotation.set(-0.34, side * 0.55, side * (-0.12 + 0.04 * breath))
    paws.forEach((paw, i) => {
      paw.position.copy(rest[i])
      paw.rotation.x = 0
    })
    // Settle onto the paws while turning the head. Let the tail
    // follow the shoulders and finish wrapping around the muzzle.
    const sink = ease(0, 0.4, t)
    const nest = ease(0, 0.52, t)
    const wrap = ease(0.045, 0.59, t)
    back.position.x = 0.18 * nest
    back.position.y = lerp(0.48, 0.326 + 0.009 * breath, sink)
    head.position.copy(origins[1])
    head.position.x -= 0.335 * nest
    head.position.y -= 0.35 * nest
    head.position.z += 0.042 * nest
    head.rotation.y = lerp(head.rotation.y, -2.04, nest)
    head.rotation.x = lerp(head.rotation.x, 0.04, nest)
    head.rotation.z = lerp(head.rotation.z, 0.54, nest)
    rudder.position.copy(origins[2])
    rudder.position.y -= 0.085 * wrap
    rudder.position.z -= 0.072 * wrap
    rudder.rotation.y = lerp(rudder.rotation.y, 1.42, wrap)
    rudder.rotation.x = lerp(rudder.rotation.x, -0.21, wrap)
    tip.position.copy(origins[3])
    tip.position.z -= 0.2 * wrap
    tip.rotation.y = lerp(tip.rotation.y, 1.5 + 0.025 * breath, wrap)
    tip.rotation.x = lerp(tip.rotation.x, 0.37, wrap)
    for (const { wing, side } of wings) {
      wing.rotation.y = lerp(wing.rotation.y, side * 1.59, nest)
      wing.rotation.z = lerp(wing.rotation.z, side * -0.58, nest)
      wing.rotateOnWorldAxis(spine, side * 0.54 * nest)
    }
    paws.forEach((paw, i) => {
      paw.position.z = lerp(paw.position.z, i < 2 ? -0.25 : 0.19, nest)
      paw.position.x -= (i < 2 ? 0 : 0.12) * nest
      paw.position.y += 0.001 * nest
    })
    if (t < 0.18) {
      const weight = 1 - ease(0, 0.18, t)
      for (const [joint, start] of stride) {
        joint.position.lerp(start.position, weight)
        joint.quaternion.slerp(start.rotation, weight)
        joint.scale.lerp(start.scale, weight)
      }
    }
  }
}
