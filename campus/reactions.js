import * as T from 'three'

export const reactions = [
  ['F1', 'Curl up'],
  ['F2', 'Seeing stars'],
  ['F3', 'Play dead'],
  ['W1', 'Double bounce'],
  ['W2', 'Tail spin'],
  ['W3', 'Fire burst'],
]
const clamp = (v) => Math.min(1, Math.max(0, v))
const lerp = (a, b, t) => a + (b - a) * t
const ease = (a, b, t) => T.MathUtils.smoothstep(t, a, b)
const beat = (start, peak, end, t) => ease(start, peak, t) - ease(peak, end, t)
const arc = (start, end, t) => {
  const f = clamp((t - start) / (end - start))
  return 4 * f * (1 - f)
}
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
const star = badge(
  Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.5 : 1
    return [Math.sin((i * Math.PI) / 5) * r, Math.cos((i * Math.PI) / 5) * r]
  }),
)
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
// A curved, tapered flame with a golden base and a red tip.
function flameShape() {
  const rings = [
    [0, 0],
    [0.08, 0.15],
    [0.19, 0.48],
    [0.175, 0.62],
    [0.085, 0.8],
    [0, 1],
  ]
  const geo = new T.LatheGeometry(
    rings.map(([r, h]) => new T.Vector2(r, h)),
    10,
  )
  const pos = geo.attributes.position
  const colors = []
  const hot = new T.Color('#fff482'),
    tip = new T.Color('#f44315')
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i)
    pos.setX(i, pos.getX(i) + 0.085 * h * Math.sin(7 * h))
    colors.push(...hot.clone().lerp(tip, Math.sqrt(h)).toArray())
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return geo
}
const flame = flameShape()
const fire = new T.MeshBasicMaterial({ vertexColors: true })
const spark = new T.OctahedronGeometry()
const paint = new Map()
function particle(parent, geo, color) {
  if (!paint.has(color))
    paint.set(
      color,
      new T.MeshStandardMaterial({
        color,
        roughness: 0.72,
        emissive: color,
        emissiveIntensity: 0.17,
      }),
    )
  const mesh = new T.Mesh(geo, paint.get(color))
  parent.add(mesh)
  return mesh
}

// The review loop supplies time in seconds. Rebuild each pose from the same
// rest transforms so backwards scrubbing and slow motion are deterministic.
export function reaction(a, id, { inMatch = false } = {}) {
  const { root, back, head, rudder, tip, wings, paws, eyes } = a
  const fx = new T.Group()
  root.parent.add(fx)
  const found = id[0] === 'F'
  const pieces = Array.from(
    { length: { F1: 3, F2: 3, F3: 0, W1: 12, W2: 8, W3: 11 }[id] },
    (_, i) => {
      if (inMatch) {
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
      }
      if (id === 'F1') return particle(fx, snooze, '#4787b0')
      if (id === 'F2' || id === 'W2')
        return particle(fx, star, i % 2 ? '#ffb51a' : '#ffca32')
      if (id === 'W1')
        return particle(fx, spark, ['#ffb21a', '#ee6660', '#37a59b'][i % 3])
      if (i < 3) {
        const tongue = new T.Mesh(flame, fire)
        fx.add(tongue)
        return tongue
      }
      return particle(fx, spark, ['#ff7833', '#ffad18', '#ffe260'][i % 3])
    },
  )
  const spine = new T.Vector3(0, 0, 1)
  const muzzle = new T.Vector3()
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
    const reset = inMatch ? 1 : 1 - ease(3.35, 3.95, t)
    const settle = ease(0.42, 0.96, t) * reset
    const recoil = id === 'F1' ? 0 : beat(0.14, 0.35, 0.63, t)
    let jump = 0,
      curl = 0,
      flap = 0,
      fold = 0,
      tuck = 0,
      blink = 0
    if (inMatch) {
      // poseDragon placed the rig on the terrain. Let the Zs drift up
      // in the camera plane, even when looking straight down.
      fx.position.copy(root.position)
      fx.position.y += 0.4
      fx.quaternion.copy(face)
      face.identity()
    } else {
      root.position.set(0, 0, 0)
      root.rotation.set(0, 0, 0, 'YXZ')
    }
    back.position.y = 0.48 + 0.012 * breath
    back.rotation.set(0, 0, 0)
    head.rotation.set(
      -0.23 + 0.03 * breath,
      0.1 * Math.sin(cycle * 2),
      0.028 * breath,
    )
    rudder.rotation.set(0.045 * breath, 0.27 * Math.sin(2 * cycle), 0)
    tip.rotation.set(0.05 * breath, 0.36 * Math.sin(2 * cycle - 0.7), 0)
    if (found) {
      head.rotation.x -= 0.34 * recoil
      back.rotation.x -= 0.1 * recoil
      flap = 0.78 * recoil
      eyes.scale.y = 1 + 0.26 * recoil
    }
    if (id === 'F1') {
      blink = ease(0.04, 0.32, t) * reset
      pieces.forEach((m, i) => {
        const age = t - 0.48 - i * 0.5
        const u = (age % 1.5) / 1.5
        if (inMatch) {
          m.material.opacity = ease(0, 0.12, u) - ease(0.66, 1, u)
          show(
            m,
            0.52 + 0.62 * u,
            0.45 + 1.55 * u,
            0.48,
            (0.13 + 0.1 * u) * ease(0, 0.12, u),
            -0.24 + u * 0.46,
          )
          return
        }
        show(
          m,
          0.52 + 0.48 * u,
          0.84 + 0.8 * u,
          0.72 - 0.3 * u,
          (0.07 + 0.055 * u) * beat(0, 0.26, 1, u) * reset,
          -0.24 + u * 0.46,
        )
      })
    } else if (id === 'F2') {
      const wobble =
        settle *
        Math.sin((t - 0.62) * 8) *
        Math.exp(-0.75 * Math.max(0, t - 0.9))
      back.position.y -= 0.14 * settle
      back.rotation.z = 0.2 * wobble
      back.rotation.x += 0.08 * settle
      head.rotation.x += 0.15 * settle
      head.rotation.y += 0.38 * wobble
      head.rotation.z += 0.14 * settle + 0.21 * wobble
      blink = settle
      fold = 0.73 * settle
      tuck = 0.35 * settle
      rudder.rotation.y += 0.68 * settle
      pieces.forEach((m, i) => {
        const u = (i * tau) / 3 + (t - 0.32) * 4.8
        show(
          m,
          0.55 * Math.cos(u),
          1.44 + 0.1 * Math.cos(u) + 0.045 * Math.sin(6 * t),
          0.46 + 0.51 * Math.sin(u),
          0.14 * ease(0.26, 0.52, t) * reset,
          u * 0.56,
        )
      })
    } else if (id === 'F3') {
      const roll = ease(0.34, 0.88, t) * reset
      const jolt = beat(0.88, 1.02, 1.28, t)
      const twitch = beat(1.25, 1.36, 1.52, t) + 0.6 * beat(1.59, 1.7, 1.86, t)
      root.rotation.z = -1.54 * roll + 0.19 * jolt + 0.12 * recoil
      root.position.x = -0.33 * roll
      jump = 0.32 * arc(0.32, 0.88, t) + 0.085 * arc(0.88, 1.12, t)
      root.position.y =
        0.38 * Math.sin(roll * 1.54) -
        0.018 * Math.sin(roll * Math.PI) +
        0.04 * recoil
      fold = roll
      head.rotation.x += 0.15 * roll
      blink = ease(0.54, 0.86, t) * reset
      rudder.rotation.y = lerp(rudder.rotation.y, 0.15 + 0.2 * twitch, roll)
      tip.rotation.y = lerp(tip.rotation.y, 0.22 + 0.2 * twitch, roll)
      head.rotation.y *= 1 - roll
      head.rotation.z = lerp(head.rotation.z, 0.53, roll)
      tuck = 0.42 * roll + 0.65 * twitch
    } else if (id === 'W1') {
      const hop = arc(0.38, 1.11, t),
        again = arc(1.27, 1.8, t)
      jump = 0.77 * hop + 0.4 * again
      curl =
        beat(0.04, 0.28, 0.45, t) +
        beat(1, 1.16, 1.33, t) +
        0.65 * beat(1.68, 1.87, 2.12, t)
      flap = 0.95 * hop * Math.cos((t - 0.46) * 12) + 0.78 * again
      head.rotation.x -= 0.29 * (hop + again)
      back.rotation.x -= 0.15 * (hop + again)
      tuck = 0.56 * (hop + again)
      blink = 0.92 * curl
      rudder.rotation.x += 0.35 * (hop + again)
      pieces.forEach((m, i) => {
        const f = (t - 0.52 - (i % 3) * 0.1) / 1.24,
          u = (i * tau) / pieces.length
        const r = 0.38 + 0.92 * f
        show(
          m,
          r * Math.cos(u),
          1.25 + 3 * f - 4.25 * f * f,
          r * Math.sin(u),
          0.071 * beat(0, 0.16, 1, f),
          11 * f + i,
        )
        m.scale.y *= 1.75
      })
    } else if (id === 'W2') {
      const spin = ease(0.38, 1.66, t)
      const windup = beat(0.02, 0.35, 0.67, t)
      root.rotation.y =
        tau * spin - 0.62 * windup + 0.17 * beat(1.31, 1.64, 2.04, t)
      const twirl = beat(0.31, 0.93, 1.76, t)
      jump = 0.28 * arc(0.4, 1.7, t)
      back.rotation.z = -0.22 * twirl
      head.rotation.y += 0.39 * twirl
      rudder.rotation.y += 0.84 * twirl
      tip.rotation.y += 0.35 * twirl
      tuck = 0.42 * twirl
      curl = 0.64 * windup + 0.7 * beat(1.59, 1.8, 2.15, t)
      flap = 0.8 * twirl + 0.75 * beat(1.65, 2.02, 2.72, t)
      head.rotation.x -= 0.28 * beat(1.8, 2.07, 2.68, t)
      pieces.forEach((m, i) => {
        const u = t - i * 0.056
        const theta = tau * ease(0.38, 1.66, u) + Math.PI
        show(
          m,
          1.18 * Math.sin(theta),
          0.47 + 0.52 * ease(0.41, 1.56, u),
          1.18 * Math.cos(theta),
          (0.115 - 0.009 * i) * beat(0.36, 0.83, 1.85, u),
          -theta,
        )
      })
    } else {
      const draw = beat(0.02, 0.46, 0.78, t)
      const roar = beat(0.46, 0.86, 2.24, t)
      curl = 0.7 * draw + 0.43 * beat(1.83, 2.15, 2.5, t)
      back.rotation.x = -0.26 * roar
      back.position.y += 0.07 * roar
      head.rotation.x += 0.24 * draw - 0.56 * roar
      head.rotation.y *= 1 - roar
      flap = roar * (0.95 + 0.1 * Math.cos(t * 12))
      blink = 0.86 * draw + 0.82 * beat(0.69, 0.89, 1.28, t)
      rudder.rotation.x += 0.35 * roar
    }
    if (!found) {
      // Hold the proud pose for a beat after the landing.
      const proud = beat(1.94, 2.45, 3.78, t)
      head.rotation.x -= 0.19 * proud
      head.rotation.z += 0.115 * proud
      flap += 0.36 * proud
      blink += 0.9 * beat(2.33, 2.5, 2.87, t)
    }
    root.position.y += jump * root.scale.y
    back.position.y -= 0.112 * curl
    if (!found) eyes.scale.y = 1
    eyes.scale.y = lerp(eyes.scale.y, 0.08, blink)
    for (const { wing, side } of wings) {
      wing.rotation.set(
        -0.34,
        side * (0.55 + 0.66 * fold - 0.35 * flap),
        side * (-0.12 + 0.04 * breath - 0.75 * fold + 0.78 * flap),
      )
      if (id === 'F3' && side === 1)
        wing.rotation.y = lerp(wing.rotation.y, 1.55, fold)
    }
    paws.forEach((paw, i) => {
      paw.position.copy(rest[i])
      const end = i < 2 ? -1 : 1
      paw.position.z += end * 0.155 * tuck
      paw.position.y += tuck * (found ? 0.014 : 0.1)
      paw.rotation.x = -end * (found ? 0.064 : 0.54) * tuck
    })
    if (id === 'F1') {
      // Settle onto the paws while turning the head. Let the tail
      // follow the shoulders and finish wrapping around the muzzle.
      const sink = ease(0, 0.4, t) * reset
      const nest = ease(0, 0.52, t) * reset
      const wrap = ease(0.045, 0.59, t) * reset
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
    if (id === 'W3') {
      muzzle.set(0, 0.053, 0.62)
      head.localToWorld(muzzle)
      fx.worldToLocal(muzzle)
      pieces.forEach((m, i) => {
        if (i < 3) {
          const side = [0, -1, 1][i]
          const size = beat(
            0.74 + 0.055 * i,
            0.99 + 0.06 * i,
            1.98 - 0.07 * i,
            t,
          )
          m.visible = size > 0.001
          m.position.copy(muzzle)
          m.rotation.set(
            0.59 + 0.08 * Math.sin(13 * t + i),
            t * 5,
            side * 0.38,
            'ZXY',
          )
          const width = size * (side ? 0.53 : 1)
          m.scale.set(
            width,
            size *
              (side ? 0.83 : 1.15) *
              (1 + 0.075 * Math.sin(23 * t + 2 * i)),
            width,
          )
          return
        }
        const u = (t - 0.82 - (i - 3) * 0.076) / 0.85
        const size = 0.064 * beat(0, 0.28, 1, u)
        show(
          m,
          muzzle.x + Math.cos(i * 8) * 0.66 * u,
          muzzle.y + (0.85 + (i % 3) * 0.13) * u,
          muzzle.z + 0.58 * u + Math.sin(i * 8) * 0.47 * u,
          size,
          u * 7,
        )
        m.scale.y *= 1.6
      })
    }
    return jump
  }
}
