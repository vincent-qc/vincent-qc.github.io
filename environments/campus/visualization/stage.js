import * as T from 'three'
import { addPurnellApproach } from './purnell.js'
import { prepareGates } from './gates.js'
import { addFineArts, campusBaseColor } from './fine-arts.js'
import { addHamerschlag } from './hamerschlag.jsx'
import { campusIsland } from './island.js'
import { sleep } from './sleep.js'
import { dragonScale, poseDragon } from './stairs.mjs'
import { redPennant, flutter } from '../../lib/visualization/flags.js'
import { dragon } from '../../lib/visualization/bots.js'
import {
  bridges, layoutFor, stairOffsets, fineArts, fence, northFence, hamerschlag, trees,
} from '../sim/layout.mjs'

export function* prepareCampus(scene, renderer, onReady) {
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
  sun.shadow.bias = -0.00018
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const fenceModel = new T.Group()
  const cube = new T.BoxGeometry()
  function box(x, y, z, w, h, d, color) {
    const o = new T.Mesh(cube, new T.MeshStandardMaterial({ color }))
    o.scale.set(w, h, d)
    o.position.set(x, y, z)
    o.castShadow = o.receiveShadow = true
    fenceModel.add(o)
  }
  const treeRow = new T.Group()
  scene.add(treeRow)
  const cornerModels = campusIsland(scene, treeRow)
  yield
  // Rotate the two halls together about the midpoint of the Mall.
  const halls = new T.Group()
  scene.add(halls)
  const showGatesStair = yield* prepareGates(scene, renderer)
  yield
  addFineArts(halls, fineArts)
  yield
  scene.add(fenceModel)
  // Square end posts sit just inside the movement and sight bounds.
  const x = (fence.x + fence.X) / 2
  const z = (fence.z + fence.Z) / 2
  const post = fence.X - fence.x
  for (const center of [fence.z + post / 2, z, fence.Z - post / 2])
    box(x, fence.top / 2, center, post, fence.top, post, '#b32740')
  for (const y of [0.5, 1.15])
    box(x, y, z, post * 0.6, 0.4, fence.Z - fence.z - post, '#dd3041')

  const bridgeModels = bridges.map((bridge) => {
    const parent = new T.Group()
    scene.add(parent)
    const railings = addPurnellApproach(parent, bridge, stairOffsets)
    return { parent, railings }
  })
  // Mount the React hall last so a partially prepared scene owns no React root.
  yield
  // The top tier is a 57 by 19 crossbar and a 19 by 19 entry.
  // Fit this T to the existing collision footprint in both orientations.
  const [wing, entry] = hamerschlag
  const sx = (wing.X - wing.x) / 57
  const sz = (entry.Z - wing.z) / 38
  const sy = 0.15
  const hallRoot = addHamerschlag(
    halls,
    renderer,
    [(wing.x + wing.X) / 2, sy, wing.z + 30.5 * sz],
    [sx, sy, sz],
    { singleLayerColor: campusBaseColor, onReady },
  )
  function placeMap(map) {
    const stairIndex = Number(map.stairUp)
    const { fenceUp: up, bridgeRight, hallsSwapped } = layoutFor(map)
    for (const { site, model } of cornerModels)
      model.visible = map.cornerProps.includes(site)
    treeRow.position.z = layoutFor(map).trees[0].z - trees[0].z
    halls.rotation.y = hallsSwapped ? Math.PI : 0
    halls.position.x = hallsSwapped ? fineArts.x + fineArts.X : 0
    showGatesStair(stairIndex)
    for (const [i, m] of bridgeModels.entries()) {
      m.parent.visible = bridges[i].bridgeRight === bridgeRight
      m.railings.forEach((rail, j) => {
        rail.visible = j === stairIndex
      })
    }
    fenceModel.position.z = up ? northFence.z - fence.z : 0
    renderer.shadowMap.needsUpdate = true
  }
  return { placeMap, dispose: () => hallRoot?.unmount() }
}

export function campusFlag(scene) {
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
  return showFlag
}

export function campusTeam(scene, template, role = 'hider') {
  return ['hider', 'second', 'seeker'].map((name, index) => {
    const modelActor = dragon(scene, index, () => null, template)
    modelActor.root.scale.setScalar(dragonScale)
    modelActor.root.traverse((part) => {
      if (part.isMesh) part.layers.enable(index + 1)
    })
    modelActor.root.rotation.order = 'YXZ'
    modelActor.heading = modelActor.root.rotation.y = Math.PI
    modelActor.root.visible = name === role
    if (!modelActor.seeker)
      modelActor.sleep = sleep(modelActor)
    return modelActor
  })
}

export function resetTeam(team, game) {
  for (const [i, a] of team.entries()) {
    const player = game.players[i]
    a.resetPose()
    a.sleep?.reset()
    a.root.visible = true
    a.root.position.set(player.x, player.y, player.z)
    a.root.rotation.y = a.heading = player.heading
  }
}

export function poseTeam(team, game, poses, time, dt, camera) {
  poses.forEach((player, i) => {
    const a = team[i]
    const old = a.root.position
    let speed = Math.hypot(player.x - old.x, player.z - old.z) / (dt || 1)
    if (game.done && a.seeker) speed = Math.max(speed, 1.6)
    if (player.caught && !a.caught) a.sleep.capture()
    poseDragon(a, player, time * 1000, dt, speed)
    if (player.caught) a.sleep(time - player.at, camera)
  })
}
