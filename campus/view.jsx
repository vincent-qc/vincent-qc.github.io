import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { campus } from './map.js'
import { addHamerschlag } from './hamerschlag.jsx'

const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
document.body.append(renderer.domElement)
const controls = new OrbitControls(camera, renderer.domElement)
controls.maxPolarAngle = 1.43
controls.enablePan = false
const sky = new T.HemisphereLight(0xfffaff, 0xb7d3ff, 1.86)
const sun = new T.DirectionalLight(0xfff4dc, 2.12)
scene.add(sky, sun)
renderer.shadowMap.enabled = true
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
sun.position.set(-20, 36, 14)
sun.castShadow = true
Object.assign(sun.shadow.camera, {
  left: -22,
  right: 22,
  top: 22,
  bottom: -22,
  far: 95,
})
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.025
sun.shadow.bias = -0.00018
const { windows, panels } = campus(scene)
const places = [
  ['Hamerschlag Hall', -2, 5.2, -9.4],
  ['Cohon University Center', 6.43, 3.28, 9.52],
  ['Gates & Hillman', 7.4, 4.25, -8],
  ['Pausch Bridge', 7, 2.2, -3.46],
  ['Purnell Center', 7.3, 4.25, 0.27],
  ['The Fence', -0.19, 1.15, 3.42],
  ['The Cut', 3.8, 0.1, 4.55],
  ['The Mall', -2, 0.1, -2.3],
  ['Hunt Library', -9.2, 2.85, 0],
  ['College of Fine Arts', -3.65, 3.1, 9.25],
].map(([name, x, y, z]) => {
  const el = document.createElement('span')
  el.textContent = name
  document.body.append(el)
  return { el, pos: new T.Vector3(x, y, z) }
})
const button = (id) => document.getElementById(id)
let overhead = false,
  labels = false,
  dusk = false
function draw() {
  renderer.render(scene, camera)
  for (const { el, pos } of places) {
    el.hidden = !labels
    if (!labels) continue
    const p = pos.clone().project(camera)
    el.style.left = ((p.x + 1) * innerWidth) / 2 + 'px'
    el.style.top = ((1 - p.y) * innerHeight) / 2 + 'px'
  }
}
function light() {
  scene.background = new T.Color(dusk ? '#858cb3' : '#eaf4f8')
  sky.color.set(dusk ? '#b7baff' : '#fffaff')
  sky.intensity = dusk ? 1.34 : 1.86
  sun.position.set(-20, dusk ? 15 : 36, 14)
  sun.color.set(dusk ? '#ffac72' : '#fff4dc')
  sun.intensity = dusk ? 1.77 : 2.12
  windows.emissive.set(dusk ? 0xffb354 : 0)
  panels.color.setScalar(dusk ? 3 : 1)
  renderer.shadowMap.needsUpdate = true
  button('dusk').setAttribute('aria-pressed', dusk)
  draw()
}
function frame() {
  renderer.setSize(innerWidth, innerHeight)
  controls.target.set(0, overhead ? 0 : -0.78, 0)
  camera.position.set(...(overhead ? [0, 60, 0.001] : [-46, 62, 51]))
  camera.left = -(camera.right = innerWidth / 2)
  camera.top = -(camera.bottom = -innerHeight / 2)
  camera.setViewOffset(innerWidth, innerHeight, 0, 27, innerWidth, innerHeight)
  camera.zoom = Math.min(
    innerWidth / (overhead ? 26 : 37),
    (innerHeight - 76) / (overhead ? 26 : 29),
  )
  controls.minZoom = 0.62 * camera.zoom
  controls.maxZoom = 6 * camera.zoom
  camera.updateProjectionMatrix()
  controls.update()
  button('topview').setAttribute('aria-pressed', overhead)
  draw()
}
button('topview').onclick = () => {
  overhead = !overhead
  frame()
}
button('labels').onclick = () => {
  labels = !labels
  button('labels').setAttribute('aria-pressed', labels)
  draw()
}
button('dusk').onclick = () => {
  dusk = !dusk
  light()
}
button('reset').onclick = () => {
  overhead = labels = dusk = false
  button('labels').setAttribute('aria-pressed', false)
  frame()
  light()
}
controls.addEventListener('change', draw)
addEventListener('resize', frame)
frame()
light()

addHamerschlag(scene, renderer, [-2, 0.39, -6.7], [0.13, 0.13, 0.13], draw)
