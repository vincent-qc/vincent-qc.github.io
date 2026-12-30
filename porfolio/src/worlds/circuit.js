import { Group, HemisphereLight, DirectionalLight } from 'three'
import { race, dt } from '../../../environments/circuit/sim/physics.mjs'
import { decisionTicks, observe } from '../../../environments/circuit/sim/agent.mjs'
import { driveAI } from '../../../environments/circuit/sim/drivers.mjs'
import { lawnTexture } from '../../../environments/lib/visualization/grass.js'
import { car } from '../../../environments/circuit/visualization/car.js'
import { addStoneBase } from '../../../environments/circuit/visualization/stone.js'
import { startGantry } from '../../../environments/circuit/visualization/gantry.js'
import { clearIsland, prepareIsland, randomCourse } from '../../../environments/circuit/visualization/island.js'

// Use the site's updated SF skyline and matching collision geometry.
const theme = { id: 'waterfront', turf: '#acca76' }
const countdown = 3
const timeLimit = 120

function* prepareRace(scene, turf, previous) {
  const track = randomCourse(previous)
  yield
  // Hidden children are still covered by the viewer's cleanup on unmount.
  const root = new Group()
  root.visible = false
  scene.add(root)
  const island = yield* prepareIsland(root, track, theme, addStoneBase, turf)
  yield
  return { root, track, island, sim: race(track, 2, { theme }) }
}

export function* create(scene, renderer, camera, dragon) {
  // Put the bay on the same side as the other islands without moving the camera.
  scene.rotation.y = Math.PI
  const sun = new DirectionalLight(0xfff4dc, 2.12)
  sun.position.set(-20, 36, 14)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -31, right: 31, top: 31, bottom: -31, far: 90 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.035
  sun.shadow.bias = -0.0002
  scene.add(new HemisphereLight(0xfffaff, 0xb7d3ff, 1.86), sun)

  // The lawn texture is the same on every SF map. Its geometry changes.
  const turf = lawnTexture(theme.turf)
  yield
  let current = yield* prepareRace(scene, turf)
  const gantry = startGantry(scene)
  yield
  const drivers = [car(scene, dragon, 0)]
  yield
  drivers.push(car(scene, dragon, 1))
  yield
  let elapsed = 0, tick = 0, actions
  let changeAt = Infinity, preparing, ready

  function update(delta, time) {
    const { track, sim } = current
    elapsed += delta
    while (elapsed >= dt) {
      if (tick++ % decisionTicks === 0) {
        actions = sim.cars.map(c => driveAI(observe(track, sim.cars, c), c))
      }
      sim.step(...actions)
      elapsed -= dt
    }

    // Start one slice immediately on the finishing frame. Also prepare ahead
    // of the existing timeout in case a driver never crosses the line.
    if (changeAt === Infinity && sim.cars.every(c => c.finished)) changeAt = time + countdown
    if (changeAt !== Infinity || sim.time >= timeLimit - countdown) {
      if (!ready) {
        preparing ??= prepareRace(scene, turf, track)
        const step = preparing.next()
        if (step.done) {
          ready = step.value
          preparing = null
        }
      }
      const due = changeAt === Infinity ? sim.time >= timeLimit : time >= changeAt
      if (ready && due) {
        scene.remove(current.root)
        clearIsland(current.root, turf)
        current = ready
        ready = null
        tick = elapsed = 0
        changeAt = Infinity
      }
    }

    if (!current.root.visible) {
      current.root.visible = true
      gantry.place(current.track)
      renderer.shadowMap.needsUpdate = true
    }
    // Include the fraction of a physics tick left over on this frame.
    gantry.display(current.sim.time + elapsed, changeAt - time)
    const { island } = current
    drivers.forEach((draw, i) => draw(current.sim.cars[i], time, island.ground))
    island.updateWater(time)
    island.updateClock?.()
  }
  return { scene, update }
}
