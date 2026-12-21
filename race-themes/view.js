import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { policy, observe, decisionTicks } from './agent.mjs'
import base from './base.json'
import selfplay from './selfplay.json'
import { dt, laps, race } from './physics.mjs'
import { car } from './car.js'
import { buildIsland } from './island.js'
import { themes } from './neighborhoods.js'
import { themeButton } from './icons.js'
import { course, boardWidth } from './env.mjs'

const randomSeed = () => Math.floor(Math.random() * 1e7)
const params = new URLSearchParams(location.search)
let track = course(Number(params.get('seed') ?? randomSeed()))
let theme = themes.find((t) => t.id === params.get('theme')) ?? themes[0]
let shuffle = params.get('shuffle') === '1'
function randomTheme() {
  const choices = themes.filter((t) => t !== theme)
  return choices[Math.floor(Math.random() * choices.length)]
}
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
document.body.append(renderer.domElement)
const controls = new OrbitControls(camera, renderer.domElement)
controls.maxPolarAngle = 1.43
controls.enablePan = false
scene.background = new T.Color('#eaf4f8')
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
let environment = buildIsland(island, track, theme)
// Dynamic cars use contact shadows. Bake just the island.
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
let top = false,
  follow = false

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
  const fit =
    Math.min(innerWidth, Math.max(180, innerHeight - 135)) / (Math.max(3, separation) + 5.5)
  // Pull back quickly as the cars separate, ease in when they regroup.
  const rate = fit < camera.zoom ? 10 : 2
  camera.zoom = T.MathUtils.lerp(camera.zoom, fit, 1 - Math.exp(-rate * seconds))
  camera.updateProjectionMatrix()
}

function frame() {
  // Center the island between the HUD and the neighborhood picker.
  controls.target.set(0, top ? 0 : -0.8, 0)
  camera.position.set(...(top ? [0, 60, -0.001] : [-17, 51, -65]))
  controls.update()
  renderer.setSize(innerWidth, innerHeight)
  const start = document.querySelector('header').getBoundingClientRect().bottom
  const end = document.querySelector('footer').getBoundingClientRect().top
  const zoom = Math.min(
    innerWidth / (top ? boardWidth + 3 : boardWidth + 7),
    Math.max(165, end - start) / (top ? boardWidth + 2 : boardWidth + 1),
  )
  const shift = (innerHeight - start - end) / 2
  camera.left = -(camera.right = innerWidth / 2)
  camera.top = -(camera.bottom = -innerHeight / 2)
  camera.setViewOffset(innerWidth, innerHeight, 0, shift, innerWidth, innerHeight)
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
  const [count, players] = mode.value.split('-').map(Number)
  humans = players
  sim = race(track, count, { theme })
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
  drivers.forEach((draw, i) => draw(sim.cars[i], t, environment.ground))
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
      const obs = observe(track, sim.cars, c)
      actions[i] = policy(obs, weights)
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
const themeButtons = themes.map((item) => {
  const button = themeButton(item)
  button.onclick = () => {
    button.blur()
    shuffle = false
    if (theme !== item) {
      theme = item
      rebuildIsland()
      sim.setTheme(theme)
    }
    syncSelection()
  }
  el('themes').append(button)
  return button
})
el('shuffle').onclick = () => {
  shuffle = !shuffle
  syncSelection()
  el('shuffle').blur()
}
function syncSelection() {
  el('title').textContent = theme.name
  themeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(themes[i] === theme)))
  el('shuffle').setAttribute('aria-pressed', String(shuffle))
  const url = new URL(location.href)
  url.searchParams.set('mode', mode.value)
  url.searchParams.set('seed', track.seed)
  url.searchParams.set('theme', theme.id)
  url.searchParams.set('shuffle', Number(shuffle))
  history.replaceState(null, '', url)
}
function loadRace() {
  syncSelection()
  reset()
  if (!humans) startRace()
}
mode.onchange = () => {
  mode.blur()
  loadRace()
}

function rebuildIsland() {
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
  environment = buildIsland(island, track, theme)
  renderer.shadowMap.needsUpdate = true
}
function newMap() {
  let next
  do {
    next = course(randomSeed())
  } while (next.cells.every((cell, i) => cell.kind === track.cells[i].kind))
  track = next
  if (shuffle) theme = randomTheme()
  rebuildIsland()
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
  environment.updateClock?.()
  renderer.render(scene, camera)
})
