import * as T from 'three'
import policy from './ppo.json'
import { routeSpeed, sightReadings } from './routes.mjs'
import routePolicy from './routes.json'
import feedforward from './feedforward.json'
import localPolicy from './local.json'
import { mapPreview } from './navigation.mjs'
import { addPurnellApproach, animateBridge, purnellRoofTop } from './purnell.js'
import { addGates, stairOffsets } from './gates.js'
import { addFineArts } from './fine-arts.js'
import { addHamerschlag } from './hamerschlag.jsx'
import { campusIsland, groundPanels } from './island.js'
import { selfPlay } from './selfplay.mjs'
import { reaction } from './reactions.js'
import { victoryLaps, victorySeconds } from './victory.mjs'
import { drive, tagRadius, turnToward } from './game.mjs'
import { dragonScale, poseDragon, stairPose } from './stairs.mjs'
import { addFlight } from './stair-mesh.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { redPennant, flutter } from '../little-worlds/flags.js'
import { dragon } from '../little-worlds/bots.js'
import { boardWidth, size } from '../race-themes/grid.mjs'
import { random } from '../ski/env.mjs'
import {
  bridges,
  railWidth,
  balconyFloor,
  gatesWalls,
  gatesUpper,
  layoutFor,
  underpass,
  groundHeight,
  exitAxis,
  flights,
  fineArts,
  fence,
  northFence,
  hamerschlag,
  hallScale,
  canopy,
  line,
  spawn,
  fixedSolids,
  treeColumn,
  rollCornerTrees,
  trees,
  move,
  observe,
  visibility,
  fieldOfView,
  rayCount,
  eye,
  level,
} from './layout.mjs'

const $ = (id) => document.getElementById(id)
const island = document.body.hasAttribute('data-island')
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 160)
const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
document.body.append(renderer.domElement)
scene.background = new T.Color(island ? '#eaf4f8' : '#edf2f6')
const controls = new OrbitControls(camera, renderer.domElement)
controls.enablePan = false
controls.maxPolarAngle = 1.39
const sun = new T.DirectionalLight(0xfff8ee, 2.03)
sun.position.set(-16, 32, 14)
scene.add(sun, new T.HemisphereLight(0xf1f9ff, 0xb6c8da, 1.78))
sun.castShadow = true
Object.assign(sun.shadow.camera, {
  left: -22,
  right: 22,
  top: 22,
  bottom: -22,
  far: 85,
})
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.018
if (island) sun.shadow.bias = -0.00018
renderer.shadowMap.enabled = true
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
const cube = new T.BoxGeometry(),
  white = '#fdfdfd'
function box(x, y, z, w, h, d, color, parent = scene) {
  const o = new T.Mesh(cube, new T.MeshStandardMaterial({ color }))
  o.scale.set(w, h, d)
  o.position.set(x, y, z)
  o.castShadow = o.receiveShadow = true
  parent.add(o)
  return o
}
const treeRow = new T.Group()
scene.add(treeRow)
const cornerModels = island ? campusIsland(scene, treeRow) : []
if (!island) {
  const surface = new T.BufferGeometry()
  surface.setAttribute(
    'position',
    new T.Float32BufferAttribute(groundPanels(boardWidth / 2), 3),
  )
  surface.computeVertexNormals()
  const ground = new T.Mesh(
    surface,
    new T.MeshStandardMaterial({ color: '#b7c6cc' }),
  )
  ground.receiveShadow = true
  scene.add(ground)
  const grid = new T.GridHelper(boardWidth, size, 0x648894, 0x648894)
  // Drape the two grid lines crossing the cut over the lowered floor.
  const lines = grid.geometry.attributes.position
  const vertices = []
  for (let k = 0; k < lines.count; k += 2) {
    const x = lines.getX(k),
      z = lines.getZ(k)
    if (x === lines.getX(k + 1) && x > underpass.x && x < underpass.X) {
      const y = groundHeight(x, (underpass.z + underpass.Z) / 2)
      vertices.push(
        x,
        0,
        z,
        x,
        0,
        underpass.z,
        x,
        y,
        underpass.z,
        x,
        y,
        underpass.Z,
        x,
        0,
        underpass.Z,
        x,
        0,
        lines.getZ(k + 1),
      )
    } else vertices.push(x, 0, z, lines.getX(k + 1), 0, lines.getZ(k + 1))
  }
  grid.geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(vertices, 3),
  )
  grid.material.vertexColors = false
  grid.material.color.set('#648894')
  grid.position.y = 0.005
  grid.material.opacity = 0.62
  grid.material.transparent = true
  scene.add(grid)
}
// Rotate the two halls together about the midpoint of the Mall.
const halls = new T.Group()
scene.add(halls)
const showGatesStair = island ? addGates(scene, renderer) : null
if (island) {
  // Match the original 61 by 42 stepped plinth to the two playable rectangles.
  const [wing, entry] = hamerschlag
  const sx = (wing.X - wing.x) / 61
  const sz = (entry.Z - wing.z) / 42
  const sy = 0.14
  addHamerschlag(
    halls,
    renderer,
    [(wing.x + wing.X) / 2, 3 * sy, wing.z + 32.5 * sz],
    [sx, sy, sz],
  )
  addFineArts(halls, fineArts)
} else
  for (const t of trees) {
    const trunk = new T.Mesh(
      new T.CylinderGeometry(t.radius, t.radius, t.height, 24),
      new T.MeshStandardMaterial({ color: white }),
    )
    trunk.position.set(t.x, t.height / 2, t.z)
    trunk.castShadow = trunk.receiveShadow = true
    treeRow.add(trunk)
  }
if (!island) addFlight(scene, flights[1])
const fenceModel = new T.Group()
scene.add(fenceModel)
function drawBlock(b, parent) {
  if (
    b.kind === 'step' ||
    (island &&
      (b.kind === 'border' ||
        b.kind === 'glass' ||
        b.kind === 'pillar' ||
        b === canopy ||
        b === balconyFloor ||
        b === gatesUpper ||
        gatesWalls.includes(b) ||
        b === fineArts ||
        hamerschlag.includes(b)))
  )
    return
  if (island && b.kind === 'fence') {
    // Square end posts sit just inside the movement and sight bounds.
    const x = (b.x + b.X) / 2
    const z = (b.z + b.Z) / 2
    const post = b.X - b.x
    for (const center of [b.z + post / 2, z, b.Z - post / 2])
      box(x, b.top / 2, center, post, b.top, post, '#b32740', fenceModel)
    for (const y of [0.5, 1.15])
      box(x, y, z, post * 0.6, 0.4, b.Z - b.z - post, '#dd3041', fenceModel)
    return
  }
  const o = box(
    (b.x + b.X) / 2,
    (b.bottom + b.top) / 2,
    (b.z + b.Z) / 2,
    b.X - b.x + (b.kind === 'bridge' ? 2 * railWidth : 0),
    b.top - b.bottom,
    b.Z - b.z,
    b.kind === 'border' ? '#647e8c' : b.kind === 'parapet' ? '#71949e' : white,
    b === fence ? fenceModel : parent,
  )
  if (b.kind === 'glass') {
    o.material.color.set('#54c6db')
    o.material.transparent = true
    o.material.opacity = 0.28
    o.material.depthWrite = false
    const rail = box(
      o.position.x,
      b.top,
      o.position.z,
      b.X - b.x,
      0.055,
      b.Z - b.z,
      '#37697a',
      parent,
    )
    o.castShadow = rail.castShadow = false
  }
  if (b.kind === 'fence')
    box(
      o.position.x,
      b.top + 0.02,
      o.position.z,
      b.X - b.x,
      0.04,
      b.Z - b.z,
      '#bc5150',
      fenceModel,
    )
}
for (const b of fixedSolids)
  drawBlock(b, b === fineArts || hamerschlag.includes(b) ? halls : scene)
const bridgeModels = bridges.map((bridge) => {
  const { deck, flights, parts } = bridge
  const parent = new T.Group()
  scene.add(parent)
  const railings = island
    ? addPurnellApproach(parent, bridge, stairOffsets)
    : []
  if (!island) {
    for (const b of parts) drawBlock(b, parent)
    addFlight(parent, flights[0])
    // Continue the Purnell foundation across the back of the stairs.
    const landing = flights[0].at(-1)
    box(
      (landing.x + landing.X) / 2,
      landing.bottom / 2,
      (landing.z + landing.Z) / 2,
      landing.X - landing.x,
      -landing.bottom,
      landing.Z - landing.z,
      white,
      parent,
    )
  }
  // Mark the upper path including its turn inside Gates.
  const guide = new T.Group()
  parent.add(guide)
  const teal = '#239f92'
  const turnX = (deck.x + deck.X) / 2,
    turnZ = line(exitAxis)
  box(
    turnX,
    level + 0.015,
    (turnZ + deck.Z) / 2,
    0.16,
    0.03,
    deck.Z - turnZ,
    teal,
    guide,
  )
  box(
    (turnX + line(5)) / 2,
    level + 0.015,
    turnZ,
    turnX - line(5),
    0.03,
    0.16,
    teal,
    guide,
  )
  for (const b of flights.flat()) {
    const north = b.X - b.x > b.Z - b.z
    box(
      (b.x + b.X) / 2,
      b.top + 0.014,
      (b.z + b.Z) / 2,
      north ? 0.16 : b.X - b.x,
      0.028,
      north ? b.Z - b.z : 0.16,
      teal,
      guide,
    )
  }
  for (const [x, z, a] of [
    [turnX, line(3.5), 0],
    [turnX, line(2.65), 0],
    [line(5.3), turnZ, Math.PI / 2],
  ]) {
    const arrow = new T.Mesh(
      new T.ConeGeometry(0.32, 0.65, 3),
      new T.MeshBasicMaterial({ color: teal }),
    )
    arrow.rotation.order = 'YXZ'
    arrow.rotation.set(-Math.PI / 2, a, 0)
    arrow.position.set(x, level + 0.047, z)
    arrow.scale.z = 0.045
    guide.add(arrow)
  }
  return { parent, guide, railings }
})
const guide = bridgeModels.map((m) => m.guide)
const places = [
  [
    'Hamerschlag Hall',
    1.75,
    island ? 4.6 : 2.8 * hallScale + 0.05,
    0.5 + hallScale / 2,
  ],
  ['Flagstaff Hill', treeColumn, 2.45, 3.875],
  ['College of Fine Arts', 1.75, island ? 4.49 : 2.85, 6.75],
  ['Purnell Center', 6.75, (island ? purnellRoofTop : canopy.top) + 0.05, 4.5],
  ['Gates & Hillman', 6.25, gatesUpper.top + 0.06, 1],
  ['The Fence', 3.5, 1.9, 4],
  ['Pausch Bridge', 5.75, 2.65, 3.5, 'route'],
  ['The Mall', 2, 0, 3, 'open'],
  ['The Cut', 4.25, 0, 6.25, 'open'],
].map(([name, x, y, z, type]) => {
  const el = document.createElement('span')
  el.textContent = name
  el.className = type || ''
  document.body.append(el)
  return { el, pos: new T.Vector3(line(x), y, line(z)) }
})
const fenceLabel = places.find(({ el }) => el.textContent === 'The Fence')
const hallLabels = places
  .filter(({ el }) =>
    ['Hamerschlag Hall', 'College of Fine Arts', 'Flagstaff Hill'].includes(
      el.textContent,
    ),
  )
  .map(({ pos }) => ({ pos, z: pos.z }))
const bridgeLabel = places.find(({ el }) => el.textContent === 'Pausch Bridge')
const purnellLabel = places.find(
  ({ el }) => el.textContent === 'Purnell Center',
)
function placeMap(map, stairIndex) {
  const { fenceUp: up, bridgeRight, axis, hallsSwapped } = layoutFor(map)
  for (const { site, model } of cornerModels)
    model.visible = map.cornerTrees.includes(site)
  treeRow.position.z = layoutFor(map).trees[0].z - trees[0].z
  halls.rotation.y = hallsSwapped ? Math.PI : 0
  halls.position.x = hallsSwapped ? fineArts.x + fineArts.X : 0
  for (const { pos, z } of hallLabels) pos.z = hallsSwapped ? -z : z
  showGatesStair?.(stairIndex)
  for (const [i, m] of bridgeModels.entries()) {
    m.parent.visible = bridges[i].bridgeRight === bridgeRight
    m.railings.forEach((rail, j) => {
      rail.visible = j === stairIndex
    })
  }
  bridgeLabel.pos.x = line(axis)
  purnellLabel.pos.x = line(bridgeRight ? 5.75 : 6.75)
  fenceModel.position.z = up ? northFence.z - fence.z : 0
  fenceLabel.pos.z = (fence.z + fence.Z) / 2 + fenceModel.position.z
  renderer.shadowMap.needsUpdate = true
}
const fan = new T.BufferGeometry()
const positions = new T.BufferAttribute(new Float32Array((rayCount + 1) * 3), 3)
fan.setAttribute('position', positions)
const triangles = []
for (let i = 1; i < rayCount; i++) triangles.push(0, i, i + 1)
fan.setIndex(triangles)
const sight = new T.Mesh(
  fan,
  new T.MeshBasicMaterial({
    color: '#1ba899',
    transparent: true,
    opacity: 0.33,
    side: T.DoubleSide,
    depthWrite: false,
  }),
)
const spokes = new T.BufferGeometry()
spokes.setAttribute('position', positions)
fan.boundingSphere = spokes.boundingSphere = new T.Sphere(
  new T.Vector3(),
  boardWidth * Math.SQRT2,
)
const rays = []
for (let i = 0; i < rayCount; i += 8) rays.push(0, i + 1)
spokes.setIndex(rays)
const sightLines = new T.LineSegments(
  spokes,
  new T.LineBasicMaterial({
    color: '#137c73',
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  }),
)
sight.add(sightLines)
scene.add(sight)
// Reuse the actor's walkability samples for the spectator overlay.
const terrain = new T.BufferGeometry()
const cells = new T.BufferAttribute(new Float32Array(49 * 3), 3)
const colors = new T.BufferAttribute(new Float32Array(49 * 3), 3)
terrain.setAttribute('position', cells)
terrain.setAttribute('color', colors)
const preview = new T.Points(
  terrain,
  new T.PointsMaterial({
    vertexColors: true,
    size: 4,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.83,
    depthTest: false,
    depthWrite: false,
  }),
)
preview.frustumCulled = false
preview.renderOrder = 2
scene.add(preview)
const readings = new Float32Array(76)
const free = new T.Color('#008f81'),
  blocked = new T.Color('#c9443a')
function drawCell(i, x, y, z, room) {
  const color = room < 0 ? blocked : free
  const outside = Math.max(Math.abs(x), Math.abs(z)) >= boardWidth / 2
  cells.setXYZ(i, outside ? boardWidth * 2 : x, (room < 0 ? p.y : y) + 0.07, z)
  colors.setXYZ(i, color.r, color.g, color.b)
}
// A thin full ring shows range. Only the bright forward arc can tag.
const tagRing = new T.Group()
const arc = (fieldOfView('seeker') * Math.PI) / 180
for (const [width, start, length, opacity] of [
  [0.038, 0, Math.PI * 2, 0.48],
  [0.105, -Math.PI / 2 - arc / 2, arc, 1],
]) {
  const ring = new T.Mesh(
    new T.RingGeometry(tagRadius - width, tagRadius, 96, 1, start, length),
    new T.MeshBasicMaterial({
      color: '#ca4022',
      side: T.DoubleSide,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  )
  ring.rotation.x = -Math.PI / 2
  tagRing.add(ring)
}
const tagRings = [tagRing, tagRing.clone()]
scene.add(...tagRings)

const pennant = redPennant(scene)
const flag = pennant.post
// A 1.58-unit pole clears both the Gates ceiling and Pausch Bridge.
flag.scale.setScalar(0.62)
// Keep the moving post out of the cached shadows of the static map.
flag.traverse((o) => {
  o.castShadow = false
})
function showFlag(game) {
  const site = game?.coin
  flag.visible = !!site
  if (!site) return
  flag.position.copy(site)
  flutter([pennant], game.time)
}
// Draw the policy's selected nodes, never a predicted or privileged target.
const plans = ['#0071b6', '#0071b6', '#c5491d', '#c5491d'].map((color) => {
  const group = new T.Group()
  scene.add(group)
  const ink = new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    depthTest: false,
  })
  const paper = new T.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    depthTest: false,
  })
  const segments = Array.from({ length: 4 }, () => {
    const bar = new T.Mesh(new T.BoxGeometry(1, 1, 1), ink)
    const dot = new T.Mesh(new T.CircleGeometry(0.115, 14), ink)
    const rim = new T.Mesh(new T.CircleGeometry(0.16, 14), paper)
    dot.rotation.x = rim.rotation.x = -Math.PI / 2
    bar.renderOrder = 4
    rim.renderOrder = 5
    dot.renderOrder = 6
    group.add(bar, dot, rim)
    return { bar, dot, rim }
  })
  return { group, segments }
})
const up = new T.Vector3(0, 0, 1),
  delta = new T.Vector3()
function drawPlans(show) {
  for (const [i, { group, segments }] of plans.entries()) {
    const player = playback?.poses[i],
      path = playback?.paths?.[i]
    group.visible = !!(show && path && !player.caught && !playback.game.done)
    if (!group.visible) continue
    let a = player
    for (const [k, { bar, dot, rim }] of segments.entries()) {
      const b = path[k + 1]
      bar.visible = dot.visible = rim.visible = !!b
      if (!b) continue
      // Skip a node already passed between policy decisions.
      const next = path[k + 2]
      if (
        next &&
        (player.x - b.x) * (next.x - b.x) + (player.z - b.z) * (next.z - b.z) >
          0
      ) {
        bar.visible = dot.visible = rim.visible = false
        continue
      }
      const y = stairPose(b, 0).y,
        prev = stairPose(a, 0).y
      delta.set(b.x - a.x, y - prev, b.z - a.z)
      bar.scale.set(0.085, 0.055, delta.length())
      bar.position.set((a.x + b.x) / 2, (prev + y) / 2 + 0.12, (a.z + b.z) / 2)
      bar.quaternion.setFromUnitVectors(up, delta.normalize())
      dot.position.set(b.x, y + 0.13, b.z)
      rim.position.copy(dot.position)
      dot.scale.setScalar(next ? 0.78 : 1.28)
      rim.scale.copy(dot.scale)
      a = b
    }
  }
}
let paused = false,
  speed = 1,
  mode = 'routes'
const isWaypointMode = () => mode === 'routes' || mode === 'baseline'
const models = {}
let playback,
  laps,
  victoryTime = 0,
  team,
  matchSeed,
  showPaths = true
const manualHint = $('hint').textContent

let role = 'hider',
  actor,
  p = spawn(),
  tour = -1,
  overhead = false,
  labels = true
const marker = new T.Mesh(
  new T.RingGeometry(0.55, 0.65, 36),
  new T.MeshBasicMaterial({
    color: '#0069b1',
    side: T.DoubleSide,
    depthTest: false,
    transparent: true,
  }),
)
marker.rotation.x = -Math.PI / 2
marker.renderOrder = 3
scene.add(marker)
new GLTFLoader().load('body.glb', ({ scene: model }) => {
  for (const [name, index] of [
    ['hider', 0],
    ['second', 1],
    ['seeker', 2],
  ]) {
    const modelActor = dragon(
      scene,
      index,
      () => null,
      model.getObjectByName('Dragon'),
    )
    modelActor.root.scale.setScalar(dragonScale)
    modelActor.root.rotation.order = 'YXZ'
    modelActor.heading = modelActor.root.rotation.y = Math.PI
    modelActor.root.visible = name === role
    if (!modelActor.seeker)
      modelActor.sleep = reaction(modelActor, 'F1', { inMatch: true })
    models[name] = modelActor
  }
  actor = models[role]
  team = [models.hider, models.second, models.seeker]
  $('play').disabled = false
  const query = new URLSearchParams(location.search)
  if (query.get('play') === '1') $('play').click()
  else if (island && query.get('view') === 'cfa') {
    const x = (fineArts.x + fineArts.X) / 2
    const direction = p.hallsSwapped ? -1 : 1
    const z = (direction * (fineArts.z + fineArts.Z)) / 2
    controls.target.set(x, 1.8, z)
    camera.position.set(x + 9 * direction, 24, z - 39 * direction)
    camera.zoom *= 2.5
    camera.updateProjectionMatrix()
    controls.update()
  } else if (island && query.get('view') === 'gates') {
    const x = (balconyFloor.x + balconyFloor.X) / 2
    const z = (balconyFloor.z + balconyFloor.Z) / 2
    controls.target.set(x, 2.85, z + 1.3)
    camera.position.set(x - 38, 17, z + 25)
    camera.zoom *= 1.93
    camera.updateProjectionMatrix()
    controls.update()
  } else if (island && query.get('view') === 'purnell') {
    const x = (canopy.x + canopy.X) / 2
    controls.target.set(x, 1.85, canopy.z)
    camera.position.set(x - 19, 20, canopy.z + 39)
    camera.zoom *= 2.45
    camera.updateProjectionMatrix()
    controls.update()
  } else if (island && query.get('view') === 'underpass') {
    const x = (underpass.x + underpass.X) / 2
    const z = (underpass.z + underpass.Z) / 2
    p = {
      x,
      z,
      y: groundHeight(x, z),
      heading: Math.PI / 2,
      fenceUp: p.fenceUp,
      bridgeRight: p.bridgeRight,
      hallsSwapped: p.hallsSwapped,
    }
    actor.heading = actor.root.rotation.y = p.heading
    controls.target.set(x, 0, z)
    camera.position.set(x + 36, 38, z + 6)
    camera.zoom *= 2.1
    camera.updateProjectionMatrix()
    controls.update()
    buttons()
  }
})
let lastHeading
function selectRole(name) {
  role = name
  if (!playback && actor && actor !== models[role]) {
    actor.root.visible = false
    const next = models[role]
    next.root.rotation.y = actor.root.rotation.y
    next.heading = actor.heading
    next.root.visible = true
    actor = next
  }
  const hider = role === 'hider'
  marker.material.color.set(hider ? '#0069b1' : '#b43719')
  sight.material.color.set(hider ? '#268bc2' : '#ee714c')
  sightLines.material.color.set(hider ? '#146792' : '#a73d20')
  lastHeading = undefined
  $('hider').setAttribute('aria-pressed', hider)
  $('seeker').setAttribute('aria-pressed', !hider)
}
for (const name of ['hider', 'seeker']) {
  $(name).onclick = () => {
    selectRole(name)
    sight.visible = true
    buttons()
  }
}
function updateSight() {
  const heading = playback ? p.heading : (actor?.root.rotation.y ?? Math.PI)
  if (
    !playback &&
    heading === lastHeading &&
    sight.position.x === p.x &&
    sight.position.z === p.z &&
    sight.position.y === Math.max(0, p.y) + eye
  )
    return
  lastHeading = heading
  const points = visibility(p, heading, role)
  if (playback) {
    const hiders = playback.poses.slice(0, 2)
    const opponents = role === 'seeker' ? hiders : playback.poses.slice(2)
    const { distances } = isWaypointMode()
      ? sightReadings(p, opponents, hiders, points).readings
      : observe(
          p,
          heading,
          role,
          hiders.filter((a) => a.caught && a !== p),
          points,
        )
    points.forEach((point, i) => {
      const dx = point[0] - p.x,
        dz = point[2] - p.z
      const scale = distances[i] / (Math.hypot(dx, dz) || 1)
      point[0] = p.x + dx * scale
      point[2] = p.z + dz * scale
    })
  }
  sight.position.set(p.x, Math.max(0, p.y) + eye, p.z)
  points.forEach(([x, , z], i) => positions.setXYZ(i + 1, x - p.x, 0, z - p.z))
  positions.needsUpdate = true
}
function frame() {
  renderer.setSize(innerWidth, innerHeight)
  controls.target.set(0, island ? 0 : 1, 0)
  camera.position.set(
    ...(overhead ? [0, 60, 0.001] : island ? [-18, 39, 66] : [-23, 62, 54]),
  )
  const zoom = Math.min(
    innerWidth / (overhead ? (island ? 30 : 28) : 37),
    Math.max(100, innerHeight - (playback ? 190 : 156)) /
      (overhead ? (island ? 30 : 28) : 30),
  )
  camera.left = -(camera.right = innerWidth / 2)
  camera.top = -(camera.bottom = -innerHeight / 2)
  camera.zoom = zoom
  controls.minZoom = 0.7 * zoom
  controls.maxZoom = 5 * zoom
  camera.updateProjectionMatrix()
  controls.update()
}
const keys = new Set()
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase()
  if (e.target.tagName === 'SELECT') return
  if (
    e.metaKey ||
    e.ctrlKey ||
    ![
      'arrowup',
      'arrowdown',
      'arrowleft',
      'arrowright',
      'w',
      'a',
      's',
      'd',
    ].includes(k)
  )
    return
  e.preventDefault()
  if (playback) return
  tour = -1
  keys.add(k)
})
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
addEventListener('blur', () => keys.clear())
function buttons() {
  const waypoints = playback && isWaypointMode()
  const visionLabel = `${fieldOfView(role)}° ${role === 'hider' ? 'to map edge' : 'up to 3 tiles'}`
  $('rays').hidden = !waypoints
  $('vision').textContent = waypoints
    ? 'Paths'
    : playback && mode === 'direct'
      ? 'Map'
      : 'Vision'
  if (playback)
    $('hint').textContent = waypoints
      ? `2 hiders · 1 seeker · ${sight.visible ? visionLabel : 'Seekers move 10% faster'}`
      : mode === 'direct'
        ? 'Global tracking · Green is walkable · Red is blocked'
        : 'Local vision · Equal speed'
  for (const [id, on] of Object.entries({
    vision: waypoints ? showPaths : sight.visible,
    rays: sight.visible,
    topview: overhead,
    labels,
  }))
    $(id).setAttribute('aria-pressed', on)
}
$('rays').onclick = () => {
  sight.visible = !sight.visible
  buttons()
}
$('vision').onclick = () => {
  if (playback && isWaypointMode()) showPaths = !showPaths
  else sight.visible = !sight.visible
  buttons()
}
$('labels').onclick = () => {
  labels = !labels
  buttons()
}
$('topview').onclick = () => {
  overhead = !overhead
  frame()
  buttons()
}
$('play').onclick = newGame
function newGame() {
  matchSeed = Math.floor(Math.random() * 2 ** 32)
  startMatch(playback ? mode : 'routes')
}
function startMatch(next) {
  const replaying = !!playback
  mode = next
  paused = false
  const policies = {
    routes: routePolicy,
    baseline: feedforward,
    direct: policy,
    local: localPolicy,
  }
  // Keep replay and policy comparisons identical without shifting gameplay RNG.
  const cornerTrees = island
    ? rollCornerTrees(random(Math.imul(matchSeed, 0x9e3779b1)))
    : []
  playback = selfPlay(policies[mode], matchSeed, { cornerTrees })
  // A seed bit keeps the visual choice stable across replay and policy changes.
  placeMap(playback.game, matchSeed >>> 31)
  laps = null
  victoryTime = 0
  $('compare').value = mode
  $('transport').hidden = false
  document.body.classList.add('playing')
  for (const o of guide) o.visible = false
  keys.clear()
  tour = -1
  if (!replaying) {
    overhead = showPaths = !island
    frame()
    labels = false
    sight.visible = !island
  }
  for (const [i, a] of team.entries()) {
    const player = playback.game.players[i]
    a.resetPose()
    a.sleep?.reset()
    a.root.visible = true
    a.root.position.set(player.x, player.y, player.z)
    a.root.rotation.y = a.heading = player.heading
  }
  selectRole(replaying ? role : 'seeker')
  $('tour').hidden = true
  buttons()
}
$('compare').onchange = () => startMatch($('compare').value)
$('pause').onclick = () => {
  paused = !paused
}
$('speed').onclick = () => {
  speed = speed === 1 ? 0.5 : speed === 0.5 ? 2 : 1
  $('speed').textContent = speed + '×'
}
$('replay').onclick = () => startMatch(mode)
$('tour').onclick = () => {
  if (tour >= 0) tour = -1
  else {
    p = spawn(p)
    tour = 0
    keys.clear()
    buttons()
  }
}
function reset() {
  playback = null
  laps = null
  if (team) {
    team.forEach((a) => {
      a.root.visible = a === models.hider
      a.resetPose()
      a.sleep?.reset()
    })
    actor = models.hider
  }
  $('hint').textContent = manualHint
  $('tour').hidden = false
  $('transport').hidden = true
  for (const o of guide) o.visible = !island
  document.body.classList.remove('playing')
  speed = 1
  $('speed').textContent = '1×'
  keys.clear()
  selectRole('hider')
  p = spawn({
    fenceUp: Math.random() < 0.5,
    bridgeRight: Math.random() < 0.5,
    hallsSwapped: Math.random() < 0.5,
  })
  if (island) p.cornerTrees = rollCornerTrees(Math.random)
  placeMap(p, Math.random() < 0.5 ? 1 : 0)
  if (actor) actor.heading = actor.root.rotation.y = Math.PI
  tour = -1
  overhead = sight.visible = false
  labels = !island
  buttons()
  frame()
}
$('reset').onclick = reset
addEventListener('resize', frame)
reset()
let last = performance.now()
function manual(now, dt) {
  const down = (a, b) => Number(keys.has(a) || keys.has(b))
  const right = down('d', 'arrowright') - down('a', 'arrowleft'),
    back = down('s', 'arrowdown') - down('w', 'arrowup')
  const x = p.x,
    z = p.z
  p.heading ??= Math.PI
  p.yawRate ??= 0
  p.speed ??= 0
  if (tour < 0) {
    const n = Math.ceil(dt / 0.02)
    for (let i = 0; i < n; i++)
      drive(p, role, [-right, -back], dt / n, [], routeSpeed(role))
  } else {
    // The manual tour follows a fixed route. Stop to turn on narrow landings.
    const { route } = layoutFor(p)
    const dx = route[tour][0] - x,
      dz = route[tour][1] - z,
      dist = Math.hypot(dx, dz)
    if (dist < 0.01) {
      if (++tour === route.length) tour = -1
    } else {
      const target = Math.atan2(dx, dz)
      p.heading = turnToward(p.heading, target, dt)
      if (Math.cos(target - p.heading) > 1 - 1e-10) {
        const step = Math.min(routeSpeed(role) * dt, dist),
          n = Math.ceil(step / 0.04)
        for (let i = 0; i < n; i++)
          move(p, ((dx / dist) * step) / n, ((dz / dist) * step) / n)
      }
    }
  }
  const speed = Math.hypot(p.x - x, p.z - z) / (dt || 1)
  if (actor) poseDragon(actor, p, now, dt, speed)
}
function watch(dt) {
  if (laps) {
    victoryTime += dt
    if (victoryTime + 1e-9 >= victorySeconds) {
      newGame()
      dt = 0
    }
  }
  const { game, poses } = playback
  playback.tick(dt)
  if (game.done) {
    laps ??= victoryLaps(game)
    laps(victoryTime, poses)
  }
  const time = game.time + victoryTime
  poses.forEach((player, i) => {
    const a = team[i]
    const old = a.root.position
    let speed = Math.hypot(player.x - old.x, player.z - old.z) / (dt || 1)
    if (game.done && a.seeker) speed = Math.max(speed, 1.6)
    if (player.caught && !a.caught) a.sleep.capture()
    poseDragon(a, player, time * 1000, dt, speed)
    if (player.caught) a.sleep(time - player.at, camera)
  })
  p =
    role === 'seeker'
      ? poses[2]
      : poses[0].caught && !poses[1].caught
        ? poses[1]
        : poses[0]
  actor = team[poses.indexOf(p)]
}
function tick(now) {
  const dt = Math.max(0, Math.min(0.06, (now - last) / 1000))
  last = now
  if (playback) watch(paused ? 0 : dt * speed)
  else manual(now, dt)
  if (island) {
    animateBridge(playback ? playback.game.time + victoryTime : now / 1000)
    for (const o of guide) o.visible = tour >= 0
  }
  const showSeekerRings = sight.visible && !laps
  for (const [i, ring] of tagRings.entries()) {
    const seeker = playback
      ? playback.poses[i + 2]
      : i === 0 && role === 'seeker'
        ? p
        : null
    ring.visible = !!seeker && showSeekerRings
    if (!ring.visible) continue
    ring.rotation.y = playback
      ? seeker.heading
      : (actor?.root.rotation.y ?? Math.PI)
    ring.position.set(
      seeker.x,
      (team?.[i + 2].root.position.y ?? seeker.y) + 0.06,
      seeker.z,
    )
  }
  marker.visible = !p.caught && (role === 'seeker' ? showSeekerRings : !laps)
  marker.position.set(p.x, (actor?.root.position.y ?? p.y) + 0.045, p.z)
  drawPlans(playback && isWaypointMode() && showPaths)
  const showMap = !!playback && mode === 'direct'
  preview.visible = showMap && sight.visible && !laps
  sight.material.visible = sightLines.visible = !showMap && !laps
  if (preview.visible) {
    mapPreview(p, playback.poses.slice(0, 2), readings, drawCell)
    cells.needsUpdate = colors.needsUpdate = true
  } else if (sight.visible && sight.material.visible) updateSight()
  showFlag(laps ? null : playback?.game)
  const inPassage =
    p.y === 0 &&
    p.x > canopy.x &&
    p.x < canopy.X &&
    p.z > canopy.z &&
    p.z < canopy.Z
  $('status').textContent =
    (p.y < 0
      ? 'Pausch underpass'
      : p.y === 0
        ? inPassage
          ? 'Purnell walkway'
          : 'Ground level'
        : p.y >= level
          ? 'Upper level'
          : 'Stairs') +
    (sight.visible
      ? ` · ${fieldOfView(role)}° · ${role === 'hider' ? 'Unlimited range' : '3 tiles'}`
      : '')
  const game = playback?.game
  if (game) {
    $('pause').textContent = paused ? 'Resume' : 'Pause'
    const result = game.done
      ? 'Both tagged'
      : game.hiders.filter((h) => h.caught).length + ' / 2 tagged'
    const count = game.hiders[0].coins + game.hiders[1].coins
    const clock = game.done
      ? `Next round in ${(victorySeconds - victoryTime).toFixed(1)}s`
      : `${game.time.toFixed(1)}s played`
    $('status').textContent = game.done
      ? `Seeker wins · ${result} · ${clock}`
      : `${result} · ${count} ${count === 1 ? 'flag' : 'flags'} · ${clock}`
  }
  $('play').textContent = game ? 'New game' : 'Self-play'
  $('tour').textContent = tour >= 0 ? 'Stop' : 'Walk route'
  renderer.render(scene, camera)
  const player = marker.position.clone().project(camera)
  for (const { el, pos } of places) {
    const q = pos.clone().project(camera)
    el.hidden =
      !labels ||
      (Math.abs((q.x - player.x) * innerWidth) < 135 &&
        Math.abs((q.y - player.y) * innerHeight) < 65)
    el.style.left = ((q.x + 1) * innerWidth) / 2 + 'px'
    el.style.top = ((1 - q.y) * innerHeight) / 2 - (playback ? 17 : 0) + 'px'
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
