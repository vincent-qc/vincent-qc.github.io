import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { policy, observe, decisionTicks } from './agent.mjs'
import base from './base.json'
import selfplay from './selfplay.json'
import { asphalt } from './tiles.mjs'
import { landHeight } from './banks.mjs'
import { race, dt, laps, lineOffset } from './physics.mjs'
import { car } from './car.js'
import { buildIsland } from './island.js'
import { course, boardWidth } from './env.mjs'

const randomSeed = () => Math.floor(Math.random() * 1e7)
const params = new URLSearchParams(location.search)
let track = course(Number(params.get('seed') ?? randomSeed()))
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
document.body.append(renderer.domElement)
const controls = new OrbitControls(camera, renderer.domElement)
controls.maxPolarAngle = 1.43
controls.enablePan = false
scene.background = new T.Color('#eff6fa')
scene.add(new T.HemisphereLight(0xfffaff, 0xb7d3ff, 1.86))
const sun = new T.DirectionalLight(0xfff4dc, 2.12)
sun.position.set(-20, 36, 14)
scene.add(sun)
renderer.shadowMap.enabled = true
sun.castShadow = true
Object.assign(sun.shadow.camera, { left: -31, right: 31, top: 31, bottom: -31, far: 90 })
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.035
sun.shadow.bias = -0.0002
const island = new T.Group()
scene.add(island)
let environment = buildIsland(island, track)
// Dynamic cars use contact shadows. Bake just the island.
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
let top = false,
  follow = false
const line = new T.Mesh(
  new T.PlaneGeometry(0.13, 2 * asphalt),
  new T.MeshBasicMaterial({ color: '#fffef8' }),
)
scene.add(line)

let sim
const midpoint = new T.Vector3()
const el = (id) => document.getElementById(id)

// Frame the active drivers without changing the cars' scale or collision boxes.
function frameDrivers(seconds) {
  const active = sim.cars
  const xs = active.map((c) => c.x),
    zs = active.map((c) => c.z)
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    z0 = Math.min(...zs),
    z1 = Math.max(...zs)
  midpoint.set((x0 + x1) / 2, 0.78, (z0 + z1) / 2)
  camera.position.sub(controls.target).add(midpoint)
  controls.target.copy(midpoint)
  const separation = Math.hypot(x1 - x0, z1 - z0)
  const fit = Math.min(innerWidth, Math.max(180, innerHeight - 135)) / (Math.max(3, separation) + 5.5)
  // Pull back quickly as the cars separate, ease in when they regroup.
  const rate = fit < camera.zoom ? 10 : 2
  camera.zoom = T.MathUtils.lerp(camera.zoom, fit, 1 - Math.exp(-rate * seconds))
  camera.updateProjectionMatrix()
}

function frame() {
  // Leave room above the far bank for Salesforce Tower and the lap display.
  controls.target.set(0, top ? 0 : 1, 0)
  camera.position.set(...(top ? [0, 60, -0.001] : [-17, 51, -65]))
  controls.update()
  renderer.setSize(innerWidth, innerHeight)
  const zoom = Math.min(
    innerWidth / (top ? boardWidth + 4 : boardWidth + 10),
    Math.max(180, innerHeight - 125) / (boardWidth + 4),
  )
  camera.left = -(camera.right = innerWidth / 2)
  camera.bottom = -(camera.top = innerHeight / 2)
  controls.minZoom = zoom * 0.65
  controls.maxZoom = zoom * 7
  camera.zoom = zoom
  controls.enableZoom = !follow
  if (follow) frameDrivers(Infinity)
  camera.updateProjectionMatrix()
  el('cam').textContent = top ? 'Orbit view' : 'Top view'
}
onresize = frame
let drivers = []
new GLTFLoader().load('body.glb', (asset) => {
  const template = asset.scene.getObjectByName('Dragon')
  drivers = Array.from({ length: 2 }, (_, i) => car(scene, template, i))
  updateCars(0)
})
const keys = new Set()
const bindings = [
  ['KeyA', 'KeyD', 'KeyW', 'KeyS'],
  ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'],
]
function action([left, right, gas, brake]) {
  return [
    Number(keys.has(right)) - Number(keys.has(left)),
    Number(keys.has(gas)),
    Number(keys.has(brake)),
  ]
}
const mode = el('mode')
const field = el('field')
const startButton = el('start')
const names = ['Blue', 'Red']
const labels = ['WASD', '← ↑ ↓ →']
let running = false,
  tick = 0,
  actions = [],
  humans = 0,
  places = [],
  nextMapAt = 0
const selected = params.get('mode')
if ([...mode.options].some((o) => o.value === selected)) mode.value = selected
function reset() {
  keys.clear()
  nextMapAt = 0
  const start = track.pose(track.start + lineOffset)
  line.rotation.set(-Math.PI / 2, -start.a, 0, 'YXZ')
  line.position.set(start.x, landHeight + 0.003, start.z)
  const [count, players] = mode.value.split('-').map(Number)
  humans = players
  sim = race(track, count)
  actions = []
  tick = 0
  running = false
  places = []
  startButton.textContent = 'Start'
  field.replaceChildren(
    ...sim.cars.map((_, i) => {
      const item = document.createElement('span')
      item.className = 'driver'
      item.title =
        i >= humans
          ? names[i] + ' agent'
          : i
            ? '↑ gas, ←/→ steer, ↓ brake'
            : 'W gas, A/D steer, S brake'
      return item
    }),
  )
  updateCars(0)
  frame()
}
function updateCars(t) {
  if (running && !nextMapAt && sim.cars.every((c) => c.finished)) {
    nextMapAt = performance.now() + 3000
  }
  drivers.forEach((draw, i) => draw(sim.cars[i], t))
  for (const [i, c] of sim.cars.entries()) {
    const tag = field.children[i]
    const who = i < humans ? labels[i] : 'AI'
    const label = c.finished
      ? '#' + (places.indexOf(c) + 1) + ' · ' + c.finished.toFixed(2) + 's'
      : who + ' · ' + (c.lap + 1) + '/' + laps
    if (tag.textContent !== label) tag.textContent = label
  }
  const display = nextMapAt
    ? 'Next map in ' + Math.ceil(Math.max(0, nextMapAt - performance.now()) / 1000) + 's'
    : sim.time.toFixed(1) + 's'
  if (el('clock').textContent !== display) el('clock').textContent = display
}
function startRace() {
  running = true
  startButton.textContent = 'Reset'
}
function advance() {
  // The agent takes over a human's car at the line. Finished cars can
  // still steer around the track but cannot obstruct an active racer.
  for (const [i, c] of sim.cars.entries()) {
    if (i < humans && !c.finished) actions[i] = action(bindings[i])
    else if (tick % decisionTicks === 0 || !actions[i]) {
      const weights = sim.cars.length === 1 ? base.weights : selfplay.weights
      actions[i] = policy(observe(track, sim.cars, c), weights)
    }
  }
  sim.step(...actions)
  tick++
  for (const [i, c] of sim.cars.entries())
    if (c.finished && !places.includes(c)) {
      actions[i] = null
      places.push(c)
      places.sort((a, b) => a.finished - b.finished)
    }
}
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.metaKey || e.ctrlKey || e.target === mode) return
  if (e.code === 'KeyR' && !e.repeat) reset()
  if (e.code === 'Space' && !e.repeat && e.target === document.body) {
    e.preventDefault()
    if (!running) startRace()
    return
  }
  if (!bindings.slice(0, humans).some((set) => set.includes(e.code))) return
  e.preventDefault()
  if (!running && !sim.time) startRace()
  keys.add(e.code)
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
startButton.onclick = () => (running ? reset() : startRace())
function loadRace() {
  const url = new URL(location.href)
  url.searchParams.set('mode', mode.value)
  url.searchParams.set('seed', track.seed)
  history.replaceState(null, '', url)
  reset()
  if (!humans) startRace()
}
mode.onchange = () => {
  mode.blur()
  loadRace()
}

function newMap() {
  // Replace only the island. Keep both dragon models, camera mode and
  // renderer alive across races and release the previous map's GPU data.
  const resources = new Set()
  island.traverse((obj) => {
    if (!obj.isMesh) return
    resources.add(obj.geometry)
    for (const m of [obj.material].flat()) {
      resources.add(m)
      if (m.map) resources.add(m.map)
    }
  })
  island.clear()
  for (const resource of resources) resource.dispose()
  let next
  do {
    next = course(randomSeed())
  } while (next.cells.every((cell, i) => cell.kind === track.cells[i].kind))
  track = next
  environment = buildIsland(island, track)
  renderer.shadowMap.needsUpdate = true
  loadRace()
}
el('follow').onclick = () => {
  follow = !follow
  el('follow').setAttribute('aria-pressed', String(follow))
  frame()
}
el('next').onclick = newMap
el('cam').onclick = () => {
  top = !top
  frame()
}
loadRace()
let previous,
  elapsed = 0
renderer.setAnimationLoop((now) => {
  if (nextMapAt && performance.now() >= nextMapAt) newMap()
  const seconds = Math.min(0.1, (now - (previous ?? now)) / 1000)
  elapsed += seconds
  previous = now
  while (elapsed >= dt) {
    if (drivers.length && running) advance()
    elapsed -= dt
  }
  updateCars(now / 1000)
  if (follow) frameDrivers(seconds)
  environment.updateWater(now / 1000)
  environment.updateLandmarks(camera, sim.cars, seconds)
  renderer.render(scene, camera)
})
