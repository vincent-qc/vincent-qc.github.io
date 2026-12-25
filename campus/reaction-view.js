import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { dragon } from '../little-worlds/bots.js'
import { reactions, reaction } from './reactions.js'

const $ = (id) => document.getElementById(id)
const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
renderer.setPixelRatio(Math.min(2, devicePixelRatio))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.autoClear = false
document.body.append(renderer.domElement)
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
const views = {
  angle: [-7, 4.8, 7.5],
  side: [-10, 1.45, 0],
  top: [0, 10, 0.001],
}
let view = 'angle',
  dirty = true
function setView(name) {
  dirty = true
  view = name
  camera.position.set(...views[view])
  const height = view === 'top' ? 0 : view === 'side' ? 1.19 : 0.91
  camera.position.y += height
  camera.lookAt(0, height, 0)
  camera.updateMatrixWorld()
  for (const button of $('views').children)
    button.setAttribute('aria-pressed', button.dataset.view === view)
}
for (const b of $('views').children) b.onclick = () => setView(b.dataset.view)
setView(view)

const buttons = []
const storageKey = 'campus-reaction-picks'
const picks = JSON.parse(localStorage.getItem(storageKey) || '{}')
function refresh() {
  const chosen = []
  buttons.forEach(({ id, name, button }) => {
    const selected = picks[id[0]] === id
    button.setAttribute('aria-pressed', selected)
    if (selected) chosen.push(id + ' ' + name)
  })
  $('picks').textContent = chosen.join('  ·  ') || 'No picks yet'
  $('copy').disabled = chosen.length !== 2
  $('copy').textContent = 'Copy picks'
}
for (const [id, name] of reactions) {
  const button = document.createElement('button')
  button.className = 'choice'
  button.innerHTML =
    '<span class="stage"></span><span class="mark" aria-hidden="true">✓</span><span class="caption"><span class="code">' +
    id +
    '</span>' +
    name +
    '</span>'
  $(id[0] === 'F' ? 'found' : 'wins').append(button)
  buttons.push({ id, name, button })
  button.onclick = () => {
    picks[id[0]] = picks[id[0]] === id ? null : id
    localStorage.setItem(storageKey, JSON.stringify(picks))
    refresh()
  }
}
refresh()
$('copy').onclick = async () => {
  const text = $('picks').textContent
  try {
    await navigator.clipboard.writeText(text)
    $('copy').textContent = 'Copied'
  } catch {
    const range = document.createRange()
    range.selectNodeContents($('picks'))
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    $('copy').textContent = 'Selected'
  }
}

const base = new T.CylinderGeometry(1.45, 1.42, 0.12, 64)
const top = new T.CylinderGeometry(1.45, 1.45, 0.045, 64)
const disc = new T.CircleGeometry(1, 64)
function setup({ button, id }, template) {
  const scene = new T.Scene()
  const sun = new T.DirectionalLight(0xfff6dc, 2.1)
  sun.position.set(-3.5, 7, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(512, 512)
  Object.assign(sun.shadow.camera, {
    left: -2,
    right: 2,
    top: 2.5,
    bottom: -2.5,
    near: 0.1,
    far: 18,
  })
  sun.shadow.normalBias = 0.009
  sun.shadow.bias = -0.00035
  scene.add(sun, new T.HemisphereLight(0xf2faff, 0xc2d3e2, 1.8))
  const win = id[0] === 'W'
  for (const [geo, y, color] of [
    [base, -0.105, win ? '#f0ad8a' : '#8cbbd1'],
    [top, -0.0225, win ? '#ffdeca' : '#c7e2ed'],
  ]) {
    const pad = new T.Mesh(geo, new T.MeshStandardMaterial({ color }))
    pad.position.y = y
    pad.receiveShadow = true
    scene.add(pad)
  }
  const shade = new T.Mesh(
    disc,
    new T.MeshBasicMaterial({
      color: '#355167',
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
    }),
  )
  shade.rotation.x = -Math.PI / 2
  shade.position.set(0, 0.004, 0)
  shade.scale.set(0.48, 0.81, 1)
  scene.add(shade)
  const a = dragon(scene, win ? 2 : 0, () => null, template)
  a.root.traverse((o) => {
    if (o.isMesh) o.castShadow = true
  })
  const sample = reaction(a, id)
  const stage = button.querySelector('.stage')
  return (t) => {
    const rect = stage.getBoundingClientRect()
    if (rect.bottom <= 0 || rect.top > innerHeight) return
    const zoom = Math.min(
      rect.width / 3.6,
      rect.height / (view === 'top' ? 3.1 : 3.22),
    )
    camera.left = -(camera.right = rect.width / (2 * zoom))
    camera.bottom = -(camera.top = rect.height / (2 * zoom))
    camera.updateProjectionMatrix()
    const jump = sample(t, camera)
    shade.material.opacity = 0.105 - 0.086 * jump
    renderer.setViewport(
      rect.left,
      innerHeight - rect.bottom,
      rect.width,
      rect.height,
    )
    renderer.render(scene, camera)
  }
}
function resize() {
  renderer.setSize(innerWidth, innerHeight)
  dirty = true
}
addEventListener('scroll', () => {
  dirty = true
})
addEventListener('resize', resize)
resize()
let time = 0,
  rate = 1,
  paused = false,
  last = 0
function pause(value) {
  dirty = true
  paused = value
  $('play').textContent = paused ? 'Play' : 'Pause'
}
$('play').onclick = () => pause(!paused)
$('restart').onclick = () => {
  time = 0
  pause(false)
}
$('time').oninput = () => {
  time = Number($('time').value)
  pause(true)
}
$('speed').onclick = () => {
  rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1
  $('speed').textContent = rate === 1 ? '1×' : rate === 0.5 ? '½×' : '¼×'
}
addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  if (event.code === 'KeyR') $('restart').click()
  else if (event.code === 'Space') $('play').click()
  else if (['ArrowLeft', 'ArrowRight'].includes(event.code)) {
    pause(true)
    time = T.MathUtils.clamp(
      time + (event.code === 'ArrowLeft' ? -1 : 1) / 60,
      0,
      4,
    )
    $('time').value = time
  } else return
  event.preventDefault()
})
new GLTFLoader().load(
  'body.glb',
  ({ scene }) => {
    const stages = buttons.map((card) =>
      setup(card, scene.getObjectByName('Dragon')),
    )
    function tick(now) {
      requestAnimationFrame(tick)
      if (!paused)
        time =
          (time + Math.max(0, Math.min(0.08, (now - last) / 1000)) * rate) % 4
      last = now
      if (paused && !dirty) return
      dirty = false
      $('time').value = time
      $('readout').textContent = time.toFixed(2) + ' s'
      renderer.clear()
      for (const draw of stages) draw(time)
    }
    tick(performance.now())
  },
  undefined,
  () => {
    $('readout').textContent = 'Model unavailable'
  },
)
