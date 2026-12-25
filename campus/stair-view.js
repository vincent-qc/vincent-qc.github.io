import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { dragon } from '../little-worlds/bots.js'
import { dragonScale, poseDragon } from './stairs.mjs'
import { axis, flight, fps, stairLoop, waypoints } from './stair-loop.mjs'
import { addFlight, gatesSteps } from './stair-mesh.js'
import { level } from './layout.mjs'

const $ = (id) => document.getElementById(id)
const stage = document.querySelector('main')
const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(2, devicePixelRatio))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
stage.append(renderer.domElement)
const scene = new T.Scene()
scene.background = new T.Color('#edf2f6')
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
const controls = new OrbitControls(camera, renderer.domElement)
controls.enablePan = false
controls.maxPolarAngle = Math.PI / 2
controls.minZoom = 0.65
controls.maxZoom = 4
const center = (waypoints[0] + waypoints[1]) / 2
const focus = new T.Vector3(center, level / 2 + 0.36, axis)
controls.target.copy(focus)
const views = { side: [0, 0, 16], angle: [-7, 7, 14], top: [0, 16, 0.001] }
const stateKey = 'campus-stair-loop'
const saved = JSON.parse(sessionStorage.getItem(stateKey) || '{}')
let view
function selectView(name) {
  view = name
  camera.position.copy(focus).add(new T.Vector3(...views[name]))
  camera.zoom = 1
  camera.updateProjectionMatrix()
  controls.update()
  for (const button of $('views').children)
    button.setAttribute('aria-pressed', button.dataset.view === name)
}
for (const b of $('views').children)
  b.onclick = () => selectView(b.dataset.view)
selectView(saved.view ?? 'side')
if (saved.position) {
  camera.position.fromArray(saved.position)
  camera.zoom = saved.zoom
  controls.update()
}
function resize() {
  const w = stage.clientWidth,
    h = stage.clientHeight
  if (!w || !h) return
  const scale = Math.max(9.25 / w, 5.5 / h)
  camera.left = -(camera.right = (w * scale) / 2)
  camera.bottom = -(camera.top = (h * scale) / 2)
  camera.updateProjectionMatrix()
  renderer.setSize(w, h, false)
}
new ResizeObserver(resize).observe(stage)
resize()

const sun = new T.DirectionalLight(0xfff8ec, 2.2)
sun.position.copy(focus).add(new T.Vector3(-5, 10, 4))
sun.target.position.copy(focus)
sun.castShadow = true
Object.assign(sun.shadow.camera, {
  left: -6,
  right: 6,
  top: 5,
  bottom: -5,
  near: 1,
  far: 26,
})
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.008
scene.add(sun, sun.target, new T.HemisphereLight(0xf2fbff, 0xb4c3d0, 1.75))

// Show only the actual flight and its landing surfaces. The rest of the
// campus still participates in the same movement checks as the full map.
const cube = new T.BoxGeometry()
function slab(x, X, y, Y, z, Z, color) {
  const mesh = new T.Mesh(cube, new T.MeshStandardMaterial({ color }))
  mesh.position.set((x + X) / 2, (y + Y) / 2, (z + Z) / 2)
  mesh.scale.set(X - x, Y - y, Z - z)
  mesh.receiveShadow = mesh.castShadow = true
  scene.add(mesh)
}
const low = flight[0],
  high = flight.at(-1)
const left = waypoints[0] - 1.35,
  right = waypoints[1] + 1.35
const base = gatesSteps.riser,
  stone = gatesSteps.tread
slab(left, right, -0.35, -0.08, low.z, low.Z, base)
slab(left, low.x, -0.08, 0, low.z, low.Z, stone)
slab(high.X, right, -0.08, level - 0.08, low.z, low.Z, base)
slab(high.X, right, level - 0.08, level, low.z, low.Z, stone)
addFlight(scene, flight, -0.08, gatesSteps)
const floor = new T.Mesh(
  new T.PlaneGeometry(60, 60),
  new T.ShadowMaterial({ opacity: 0.11 }),
)
floor.rotation.x = -Math.PI / 2
floor.position.y = -0.351
scene.add(floor)

const frames = stairLoop()
const slider = $('timeline')
slider.max = frames.length - 1
let actor,
  restFeet,
  paused = saved.paused ?? false,
  rate = saved.rate ?? 1,
  cursor = (saved.frame ?? 0) % frames.length,
  drawn = -1,
  displayed = -1,
  last = performance.now()
function refresh() {
  $('toggle').textContent = paused ? 'Play' : 'Pause'
  for (const b of $('rates').children)
    b.setAttribute('aria-pressed', Number(b.dataset.rate) === rate)
}
// During the scripted half-turn, pivot on alternating diagonal pairs.
// Hold each support paw's world angle until its partner has landed.
function pivot(turn) {
  const beat = turn * 6
  actor.head.rotation.y += 0.37 * Math.sin(turn * Math.PI)
  actor.rudder.rotation.y -= 0.42 * Math.sin(turn * Math.PI)
  actor.paws.forEach((paw, i) => {
    const pair = i === 0 || i === 3 ? 1 : 0
    const start = Math.floor((beat - pair) / 2) * 2 + pair
    const t = Math.min(1, beat - start)
    const from = start <= 1 ? 0 : start - 0.5,
      to = start < 0 ? 0 : start >= 4 ? 6 : start + 1.5
    const angle =
      ((from + (to - from) * t * t * (3 - 2 * t) - beat) * Math.PI) / 6
    const { x, y, z } = restFeet[i]
    paw.position.set(
      x * Math.cos(angle) + z * Math.sin(angle),
      y + 0.105 * Math.sin(t * Math.PI) ** 2,
      z * Math.cos(angle) - x * Math.sin(angle),
    )
    paw.rotation.y = angle
  })
}

function drawPose(p, time, dt) {
  for (const [i, paw] of actor.paws.entries()) {
    paw.position.x = restFeet[i].x
    paw.rotation.y = 0
  }
  poseDragon(actor, p, (1000 * time) / fps, dt, p.speed)
  if (p.turn != null) pivot(p.turn)
}

// Rebuild the rig's state from frame zero on backwards seeks. This keeps
// gait phase, turn lag and blending identical for every visit to a frame.
function show(time) {
  if (!actor || displayed === time) return
  const frame = Math.floor(time)
  const redraw = frame === drawn
  if (frame < drawn) {
    actor.resetPose()
    drawn = -1
  }
  while (drawn < frame) {
    drawn++
    drawPose(frames[drawn], drawn, 1 / fps)
  }
  // Sample between fixed frames even at quarter speed. A zero time step
  // leaves the rig's accumulated walking phase untouched for the next frame.
  const t = time - frame
  if (t || redraw) {
    const p = { ...frames[frame] }
    const next = frames[frame + 1]
    if (p.turn != null) {
      const delta = ((next?.turn ?? 1) - p.turn) * t
      p.turn += delta
      p.heading += Math.PI * delta
    } else {
      p.x += (next.x - p.x) * t
      p.y += (next.y - p.y) * t
    }
    drawPose(p, time, 0)
  }
  displayed = time
  if (redraw) return
  slider.value = frame
  $('phase').textContent = frames[frame].phase
  $('readout').textContent =
    'Frame ' +
    String(frame + 1).padStart(3, '0') +
    ' / ' +
    frames.length +
    ' · ' +
    (frame / fps).toFixed(2) +
    ' s'
}
function seek(frame, stop = true) {
  paused = stop
  cursor = (frame + frames.length) % frames.length
  show(cursor)
  refresh()
}
$('toggle').onclick = () => {
  paused = !paused
  refresh()
}
$('restart').onclick = () => seek(0, false)
$('prev').onclick = () => seek(Math.floor(cursor) - 1)
$('next').onclick = () => seek(Math.floor(cursor) + 1)
slider.oninput = () => seek(Number(slider.value))
for (const b of $('rates').children)
  b.onclick = () => {
    rate = Number(b.dataset.rate)
    refresh()
  }
addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const button = {
    ArrowLeft: 'prev',
    ArrowRight: 'next',
    Space: 'toggle',
    KeyR: 'restart',
  }[event.code]
  if (!button) return
  event.preventDefault()
  $(button).click()
})
addEventListener('pagehide', () => {
  sessionStorage.setItem(
    stateKey,
    JSON.stringify({
      view,
      position: camera.position.toArray(),
      zoom: camera.zoom,
      paused,
      rate,
      frame: Math.floor(cursor),
    }),
  )
})
refresh()
function tick(now) {
  if (actor && !paused)
    cursor =
      (cursor + Math.max(0, Math.min(0.1, (now - last) / 1000)) * fps * rate) %
      frames.length
  last = now
  show(cursor)
  renderer.render(scene, camera)
  requestAnimationFrame(tick)
}
new GLTFLoader().load(
  'body.glb',
  ({ scene: model }) => {
    actor = dragon(scene, 0, () => null, model.getObjectByName('Dragon'))
    restFeet = actor.paws.map((paw) => paw.position.clone())
    actor.root.rotation.order = 'YXZ'
    actor.root.scale.setScalar(dragonScale)
    actor.root.traverse((o) => {
      if (o.isMesh) o.castShadow = true
    })
    show(Math.floor(cursor))
    last = performance.now()
    requestAnimationFrame(tick)
  },
  undefined,
  () => {
    $('phase').textContent = 'Dragon failed to load'
  },
)
