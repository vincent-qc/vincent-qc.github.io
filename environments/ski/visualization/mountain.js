import { finish } from '../../lib/visualization/prepare.js'
import { createSplash } from './splash.js'
import { addWater } from '../../lib/visualization/water.js'
import { runner, posture, snowHeight, bankDepth } from './snow.mjs'
import * as T from 'three'
import { dragon } from '../../lib/visualization/bots.js'
import { redPennant, flutter } from '../../lib/visualization/flags.js'
import { box, group } from '../../lib/visualization/models.js'
import { cellSize, courseWidth } from '../../lib/sim/grid.mjs'
import { terrain, waterLevel } from '../../lib/sim/terrain.mjs'
import { reset, bushRadius, opening } from '../sim/course.mjs'
import { stopPose, stopTime, step, dt, skate } from '../sim/env.mjs'
import { buildDeck } from './deck.js'
import { skier } from '../sim/neural.mjs'
import network from '../../agents/ski/ppo-clearance.json'

export function* prepareMountain(root, template, initialSeed, { addBase, clockwiseTurns }) {
  root.add(new T.HemisphereLight(0xfffaff, 0xb7d3ff, 1.94))
  const sun = new T.DirectionalLight(0xfff5e6, 1.94)
  sun.position.set(-9, 23, 12)
  root.add(sun)
  const joinIce = addBase(root, clockwiseTurns)
  // Keep the lights and rock in world space. The snow, water, skier and
  // finish line all move together in the original simulation coordinates.
  const scene = clockwiseTurns ? group(root) : root
  if (clockwiseTurns) scene.rotation.y = -clockwiseTurns * Math.PI / 2
  yield
  const lake = addWater(scene, courseWidth + 1.1, waterLevel)
  const splash = createSplash(scene, waterLevel)
  const cone = new T.ConeGeometry(1, 1, 8),
    circle = new T.CircleGeometry(1, 32)
  const paints = new Map()
  function shape(parent, geo, color, x, y, z, w, h, d) {
    if (!paints.has(color)) paints.set(color, new T.MeshStandardMaterial({ color, flatShading: true }))
    const m = new T.Mesh(geo, paints.get(color))
    m.position.set(x, y, z)
    m.scale.set(w, h, d)
    parent.add(m)
    return m
  }
  function disc(g, c, x, y, z, w, d) {
    const m = shape(g, circle, c, x, y, z, w, d, 1)
    m.rotation.x = -Math.PI / 2
    return m
  }
  const puff = new T.SphereGeometry(1, 10, 7)
  const course = group(scene),
    tracks = []
  for (let i = 0; i < 280; i++) {
    const mark = shape(scene, circle, '#cddfed', 0, 0.053, 0, 0.049, 0.22, 1)
    mark.visible = false
    tracks.push(mark)
  }
  let seed = initialSeed,
    fallStart,
    overhang = 0,
    s,
    agent,
    elapsed,
    delay,
    lean = 0,
    balance = 0,
    extension = 0,
    track = 0,
    heading = 0
  const up = new T.Vector3(0, 1, 0)
  function tilt(mesh, x, z, yaw = 0) {
    const { gx, gz } = terrain(s, x, z)
    mesh.quaternion.setFromUnitVectors(up, new T.Vector3(-gx, 1, -gz).normalize())
    mesh.rotateY(yaw)
  }
  // Construct a single deck with open shafts. Split each patch along the
  // same diagonal as the collision surface, omitting all internal faces.
  let deck
  let previous
  function snapshot() {
    return { x: s.x, y: s.y, z: s.z, heading, extension, lean, balance, overhang }
  }
  const crown = new T.DodecahedronGeometry(1)
  // Tall pines have a continuous tapered spire with flared, uneven skirts.
  const spires = [
    [
      [0.78, 0],
      [0.46, 0.69],
      [0.59, 0.59],
      [0.3, 1.32],
      [0.41, 1.23],
      [0, 2.38],
    ],
    [
      [0.68, 0],
      [0.44, 0.48],
      [0.51, 0.45],
      [0.34, 0.94],
      [0.4, 0.91],
      [0.22, 1.58],
      [0.28, 1.54],
      [0, 2.64],
    ],
    [
      [0.82, 0],
      [0.47, 0.83],
      [0.64, 0.71],
      [0.27, 1.56],
      [0, 2.24],
    ],
  ].map(
    (points) =>
      new T.LatheGeometry(
        points.map(([r, y]) => new T.Vector2(r, y)),
        7,
      ),
  )
  const firCones = [cone, new T.ConeGeometry(1, 1, 6), new T.ConeGeometry(1, 1, 9)]
  function drawTree({ x, z, scale, model, rotation }) {
    const spread = 1 + 0.12 * Math.sin(rotation * 5)
    const radius = scale * (model === 2 ? bushRadius : (model === 1 ? 0.82 : 1.02) * spread)
    if (overlapsFlag(x, z, radius)) return
    const g = group(course, x, 0.05 + snowHeight(s, x, z), z)
    g.scale.setScalar(scale)
    const shadow = disc(g, '#c8dbed', 0, 0.012, 0, 0.92, 0.69)
    tilt(shadow, x, z)
    shadow.rotateX(-Math.PI / 2)
    const tree = group(g)
    tree.rotation.y = rotation
    if (model === 2) {
      // Short, spreading crown with separate snow pillows.
      box(tree, '#715544', 0, 0.58, 0, 0.38, 1.24, 0.38)
      for (const [dx, y, dz, r] of [
        [-0.39, 1.22, 0.09, 0.68],
        [0.39, 1.31, 0.16, 0.65],
        [0.08, 1.39, -0.38, 0.63],
        [0, 1.84, 0, 0.72],
      ]) {
        shape(tree, crown, '#38766c', dx, y, dz, r, r * 0.92, r)
        shape(tree, crown, '#f5fbff', dx, y + 0.24, dz, r * 1.02, r * 0.75, r * 1.02)
      }
      return
    }
    const variant = Math.floor((rotation * 3) / (2 * Math.PI))
    if (model === 1) {
      const base = 1.43 + 0.3 * Math.cos(rotation * 3)
      box(tree, '#77503d', 0, base * 0.55, 0, 0.26, base * 1.14, 0.26)
      const geo = spires[variant]
      shape(tree, geo, '#234d52', 0, base, 0, spread, 1, spread)
      shape(tree, geo, '#eff7ff', 0, base + 0.19, 0, spread * 0.995, 0.98, spread * 0.995)
      return
    }
    box(tree, '#795844', 0, 0.52, 0, 0.46, 1.04, 0.46)
    const count = [2, 3, 4][variant]
    const height = [1.86, 1.5, 1.18][variant]
    for (let i = 0; i < count; i++) {
      const w = (1.02 - (0.42 * i) / (count - 1)) * spread
      const y = 0.39 + height / 2 + (i * 1.25) / (count - 1)
      shape(tree, firCones[variant], '#24645b', 0, y, 0, w, height, w)
      shape(tree, firCones[variant], '#f6fbff', 0, y + 0.21, 0, w * 0.96, height * 0.92, w * 0.96)
    }
  }
  const pennants = [
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([dx, dz]) => redPennant(scene, dx, dz))
  function canadianFlag() {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 512
    const ctx = canvas.getContext('2d')
    ctx.scale(5.12, 5.12)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 200, 100)
    ctx.fillStyle = '#ed1627'
    ctx.fillRect(0, 0, 50, 100)
    ctx.fillRect(150, 0, 50, 100)
    const half = [
      [0, 6],
      [8, 22],
      [16, 18],
      [12, 43],
      [23, 31],
      [25, 37],
      [40, 34],
      [36, 48],
      [42, 51],
      [21, 68],
      [24, 75],
      [1.5, 72],
      [2, 94],
    ]
    ctx.beginPath()
    for (const [x, y] of half) ctx.lineTo(100 + x, y)
    for (const [x, y] of half.reverse()) ctx.lineTo(100 - x, y)
    ctx.fill()
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const post = group(scene)
    post.rotation.y = 0.22
    box(post, '#40536a', 0, 1.68, 0, 0.086, 3.36, 0.086)
    shape(post, puff, '#e1b464', 0, 3.4, 0, 0.1, 0.1, 0.1)
    const geo = new T.PlaneGeometry(1, 1, 24, 4)
    const cloth = new T.Mesh(geo, new T.MeshBasicMaterial({ map, side: T.DoubleSide }))
    cloth.position.y = 2.6
    post.add(cloth)
    return { post, geo, dx: -1, dz: -1, canada: true, length: 2.54, wave: 1.65 }
  }
  yield
  const summit = canadianFlag()
  const flags = [...pennants, summit]
  // The wind direction stays fixed as the course turns under the poles.
  if (clockwiseTurns) for (const { post } of flags) post.rotation.y -= scene.rotation.y
  function overlapsFlag(x, z, radius) {
    // In post coordinates the cloth extends along -X and swings wider toward the tip.
    for (const { post, length, wave } of flags) {
      const dx = x - post.position.x, dz = z - post.position.z
      if (Math.hypot(dx, dz) <= radius + 0.1) return true
      const cos = Math.cos(post.rotation.y), sin = Math.sin(post.rotation.y)
      const along = dz * sin - dx * cos
      const across = Math.abs(dx * sin + dz * cos)
      const width = wave * (0.17 + 0.055)
      const u = T.MathUtils.clamp((along * length + across * width) / (length ** 2 + width ** 2), 0, 1)
      if (Math.hypot(along - length * u, Math.max(0, across - width * u)) <= radius) return true
    }
    return false
  }
  function finishFlags() {
    summit.post.position.set(
      s.start.x - 0.55,
      snowHeight(s, s.start.x - 0.55, s.start.z - 1.25) + 0.05,
      s.start.z - 1.25,
    )
    const inset = cellSize / 2 - 0.16
    for (const { post, dx, dz } of pennants) {
      const x = s.goal.x + dx * inset,
        z = s.goal.z + dz * inset
      post.position.set(x, snowHeight(s, x, z) + 0.05, z)
    }
  }
  function* prepareRun() {
    s = reset(seed++)
    yield
    agent = skier(s, network)
    overhang = 0
    fallStart = null
    elapsed = delay = lean = balance = extension = track = 0
    heading = s.heading
    previous = snapshot()
    course.clear()
    deck = yield* buildDeck(course, s, joinIce, deck)
    yield
    for (const m of tracks) m.visible = false
    finishFlags()
    for (const patch of s.obstacles) for (const tree of patch.trees ?? []) drawTree(tree)
  }
  function start() {
    finish(prepareRun())
  }
  yield* prepareRun()
  yield
  const skis = []
  const rig = group(scene)
  const rider = group(rig, 0, 0.095, 0)
  const shadow = disc(rig, '#9cbcd7', 0.12, 0.014, 0, 0.65, 0.94)
  for (const side of [-1, 1]) {
    const ski = group(rig, side * 0.252, 0, -0.13)
    skis.push(ski)
    box(ski, '#ef4b29', 0, 0.073, 0, 0.195, 0.084, 1.85)
    box(ski, '#ef4b29', 0, 0.135, 0.99, 0.195, 0.084, 0.27).rotation.x = -0.55
    box(ski, '#203d56', 0, 0.122, 0.73, 0.188, 0.018, 0.09)
  }
  function stampTracks(cx, cz, heading, stride) {
    for (const side of [-1, 1]) {
      const m = tracks[track++ % tracks.length]
      const { x, z, yaw } = skate({ extension: stride }, side)
      m.position.set(
        cx + x * Math.cos(heading) + z * Math.sin(heading),
        0.054,
        cz - x * Math.sin(heading) + z * Math.cos(heading),
      )
      m.visible = !opening(s, m.position.x, m.position.z)
      m.position.y = 0.063 + snowHeight(s, m.position.x, m.position.z)
      tilt(m, m.position.x, m.position.z, heading + yaw)
      m.rotateX(-Math.PI / 2)
    }
  }
  function tick() {
    previous = snapshot()
    if (s.done) {
      if (s.done === 'goal' && delay < stopTime) {
        const pose = stopPose(s, delay)
        stampTracks(pose.x, pose.z, pose.yaw, extension * (1 - T.MathUtils.smoothstep(pose.t, 0, 0.34)))
      }
      if ((delay += dt) > (s.done === 'goal' ? stopTime + 1.15 : 1.8)) start()
      return
    }
    const { tilt, push } = agent()
    step(s, tilt, push)
    if (s.falling) {
      fallStart ??= s.steps - 1
    } else {
      // Start pitching over the lip while the bindings still have support.
      const dx = Math.sin(s.heading), dz = Math.cos(s.heading)
      let unsupported = 0
      for (const d of [.25, .5, .75, 1]) {
        if (opening(s, s.x + d * dx, s.z + d * dz)) unsupported += .25
      }
      overhang += .54 * (unsupported - overhang)
    }
    // Positive tilt means skier's right, which is local -X on the dragon.
    lean = -s.tilt
    const speed = Math.hypot(s.vx, s.vz)
    const progress = 1 - s.stroke / 24
    const stroke = s.side * Math.sqrt(s.push)
    extension = s.extension
    balance += 0.21 * (stroke * (1 - T.MathUtils.smoothstep(progress, 0.62, 1)) - balance)
    if (speed > 0.19 && !s.falling) {
      heading = s.heading
      stampTracks(s.x, s.z, heading, extension)
    }
  }
  const actor = dragon(rider, 0, group, template)
  const poles = [-1, 1].map((side) => {
    const pole = group(rider, side * 0.49, 0.68, 0.18)
    box(pole, '#263c5c', 0, -0.43, 0, 0.033, 1.13, 0.033)
    box(pole, '#ef4b29', 0, -0.89, 0, 0.15, 0.045, 0.15)
    return pole
  })
  function update(delta, t) {
    elapsed += delta
    while (elapsed >= dt) {
      elapsed -= dt
      tick()
    }
    flutter(flags, t)
    lake.material.uniforms.time.value = t
    const mix = (key, value) => T.MathUtils.lerp(previous[key], value, elapsed / dt)
    const stopping = s.done === 'goal' && delay > 0
    const time = delay + elapsed - dt
    const stop = stopping ? stopPose(s, time) : null
    const x = stop?.x ?? mix('x', s.x),
      z = stop?.z ?? mix('z', s.z),
      yaw = stop?.yaw ?? mix('heading', heading)
    const settle = stop ? 1 - T.MathUtils.smoothstep(stop.t, 0, 0.34) : 1
    const stride = mix('extension', extension) * settle,
      weight = mix('balance', balance) * settle,
      turn = mix('lean', lean) * settle
    const body = posture(s, x, z)
    const impact = s.done === 'hole' ? time : -1
    const fall = fallStart === null ? 0 : (s.steps - fallStart) * dt + time
    const air = T.MathUtils.smoothstep(fall, 0, .19)
    const tip = mix('overhang', overhang) * (1 - air)
    const pitch = .38 * tip + .94 * T.MathUtils.smoothstep(fall, 0, .29)
    const kick = Math.sin(17 * fall) * air
    const sink = Math.max(0, impact)
    // Continue past the simulator's terminal water contact, slowing in the water.
    const depth = 3.6 * (1 - Math.exp(s.vy * sink / 3.6))
    const altitude = mix('y', s.y)
    const bevel = bankDepth * T.MathUtils.smoothstep(altitude - waterLevel, 0, 1)
    const height = T.MathUtils.lerp(body.y, altitude - bevel, air)
    const drift = (1 - Math.exp(-8 * sink)) / 8
    rig.position.set(x + s.vx * drift, .056 + height - depth, z + s.vz * drift)
    rig.visible = sink < 1.1
    shadow.visible = !s.falling
    splash(x, z, impact)
    rig.quaternion.setFromUnitVectors(up, new T.Vector3(-body.gx * (1-air), 1, -body.gz * (1-air)).normalize())
    rig.rotateY(yaw + .3 * air * Math.sin(7 * fall))
    rig.rotateX(pitch + .08 * kick)
    rig.rotateZ(.26 * air * Math.sin(10 * fall))
    const inverse = rig.quaternion.clone().invert()
    const bob =
      -0.085 * Math.abs(turn) -
      0.075 * Math.abs(stride) -
      0.055 * Math.hypot(body.gx, body.gz)
    actor.pose(t, delta, 0, false, false, false)
    actor.heading = actor.root.rotation.y = 0
    actor.back.position.set(0.145 * weight + 0.29 * turn, 0.65 + bob, 0.06 * Math.abs(stride))
    actor.back.rotation.set(-0.86 - bob, 0.13 * weight, -turn * 0.68 - 0.19 * weight, 'ZXY')
    actor.head.rotation.x = 0.69
    actor.head.rotation.y = turn * 0.35
    actor.head.rotation.z += 0.16 * turn
    actor.back.rotation.x += .15 * tip + .13 * air
    actor.head.rotation.x -= .23 * air + .12 * kick
    actor.root.getObjectByName('Tail').rotation.x = 1.12 - .35 * air + .36 * kick
    actor.paws.forEach((p, i) => {
      const side = i % 2 ? -1 : 1
      if (i < 2) {
        const foot = skate({ extension: stride }, side)
        const ski = skis[side < 0 ? 0 : 1]
        const offset = new T.Vector3(foot.x, 0, foot.z).applyQuaternion(rig.quaternion)
        const angle = yaw + foot.yaw
        const contact = runner(s, x + offset.x, z + offset.z, angle)
        offset.y = T.MathUtils.lerp(contact.y - body.y, offset.y, air)
        ski.position.copy(offset.applyQuaternion(inverse))
        ski.quaternion.setFromEuler(new T.Euler(contact.pitch, angle, 0, 'YXZ')).premultiply(inverse)
        ski.rotateX(.23 * tip)
        // Release the runners from the slope and kick the feet apart.
        if (air) {
          ski.position.x += side * .16 * air
          ski.position.y += .13 * (air + side * kick)
          ski.quaternion.slerp(new T.Quaternion().setFromEuler(
            new T.Euler(.52 * side * kick, side * .46, side * .24, 'YXZ')), air)
        }
        ski.rotateZ(-0.25 * turn)
        p.quaternion.copy(ski.quaternion)
        p.position.copy(ski.position)
        p.position.y += 0.098
      } else {
        const y = 0.68 + bob - side * turn * 0.22,
          z2 = 0.15 - side * 0.35 * stride
        p.position.set(side * 0.49 + 0.145 * weight + 0.29 * turn, y, z2)
        p.position.x += side * (.17 * air + .09 * kick)
        p.position.y += .38 * air + .27 * side * kick
        p.position.z += .25 * air * Math.cos(17 * fall) * side
        const pole = poles[side < 0 ? 0 : 1]
        pole.position.copy(p.position)
        pole.rotation.set(1.02 + 0.33 * stride * side - 0.25 * turn * side, 0, side * 0.22 + 0.15 * turn)
        pole.rotation.x += .76 * air + side * .69 * kick
        pole.rotation.z += side * 1.02 * air + .64 * kick
      }
    })
    return { state: s, time }
  }
  return { update }
}
