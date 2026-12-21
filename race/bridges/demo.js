import * as T from 'three'
import { course } from '../env.mjs'
import { landHeight } from '../banks.mjs'
import { buildIsland } from '../island.js'

const track = course(9, { landmarks: false })
const center = track.pose(track.bridge)
const scene = new T.Scene()
const { updateWater } = buildIsland(scene, track)
const main = document.querySelector('main')
const renderer = new T.WebGLRenderer({ canvas: main.querySelector('canvas'), antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.shadowMap.enabled = true
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
scene.background = new T.Color('#e9f1f7')
const sun = new T.DirectionalLight(0xfff4dc, 2.12)
sun.position.set(-20, 36, 14)
sun.castShadow = true
Object.assign(sun.shadow.camera, { left: -31, right: 31, top: 31, bottom: -31, far: 90 })
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.035
sun.shadow.bias = -0.0002
sun.shadow.autoUpdate = false
sun.shadow.needsUpdate = true

scene.add(sun, new T.HemisphereLight(0xfffaff, 0xb7d3ff, 1.86))
let wide = false,
  yaw,
  pitch,
  zoom
const byId = (id) => document.getElementById(id)
function reset() {
  yaw = wide ? Math.atan2(-17, -65) : -0.89
  pitch = wide ? 0.68 : 0.15
  zoom = 1
}
function view(island) {
  wide = island
  byId('island').setAttribute('aria-pressed', String(wide))
  byId('bridge').setAttribute('aria-pressed', String(!wide))
  reset()
}
byId('bridge').onclick = () => view(false)
byId('island').onclick = () => view(true)
byId('reset').onclick = reset
let drag
main.onpointerdown = (e) => {
  if (e.target.closest('button') || !e.isPrimary) return
  main.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, y: e.clientY, yaw, pitch, width: main.clientWidth }
}
main.onpointermove = (e) => {
  if (!drag || !e.isPrimary) return
  yaw = drag.yaw - ((e.clientX - drag.x) * 5) / drag.width
  pitch = T.MathUtils.clamp(drag.pitch + ((e.clientY - drag.y) * 3) / drag.width, 0.06, 1.56)
}
main.onlostpointercapture = () => (drag = null)
main.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    zoom = T.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.0015), 0.55, 4)
  },
  { passive: false },
)
reset()
function resize() {
  renderer.setSize(main.clientWidth, main.clientHeight, false)
}
new ResizeObserver(resize).observe(main)
resize()
const target = new T.Vector3()
renderer.setAnimationLoop((now) => {
  updateWater(now / 1000)
  if (wide) target.set(0, -1, 0)
  else target.set(center.x, landHeight + 0.75, center.z)
  camera.position.setFromSphericalCoords(75, Math.PI / 2 - pitch, yaw).add(target)
  camera.lookAt(target)

  const w = main.clientWidth,
    h = main.clientHeight
  camera.zoom = zoom * Math.min(w / (wide ? 38 : 11.65), h / (wide ? 32 : 7.2))
  camera.left = -w / 2
  camera.right = w / 2
  camera.top = h / 2
  camera.bottom = -h / 2
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
})
