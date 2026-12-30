import * as T from 'three'
import { waterLevel } from '../../lib/sim/terrain.mjs'
import { palaceLagoon } from './lagoon.js'
import { bayWater } from './waterfall.js'
import { boardWidth, course, world } from '../sim/env.mjs'
import { banks, landHeight, lawnY } from '../sim/banks.mjs'
import { limits } from '../sim/limits.mjs'
import { surfaces } from '../sim/tiles.mjs'
import { lineOffset } from '../sim/physics.mjs'
import { bayCliffs } from './coast.mjs'
import { landscape } from '../sim/landscape.mjs'
import { lawn } from '../../lib/visualization/grass.js'
import { goldenGate } from './golden-gate.js'
import { prepareScenery } from './neighborhoods.js'

function mesh(group, positions, color, colors) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  if (colors) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, vertexColors: !!colors }))
  m.castShadow = m.receiveShadow = true
  group.add(m)
}

function cliffs(group, { vertices, shore, lagoon }, bottom, turf, ramp, { cap, faces, bankLine }) {
  const deckLength = vertices.length
  faces.push(...bayCliffs(shore, bottom, bankLine))
  if (lagoon) palaceLagoon(lagoon, vertices, faces, bottom, bankLine)
  vertices.push(...cap)
  group.add(lawn(vertices, turf, ramp, deckLength, lawnY))
  const pos = [],
    colors = []
  for (const [a, b, c, tint] of faces) {
    pos.push(...a, ...b, ...c)
    const rgb = new T.Color(tint).toArray()
    colors.push(...rgb, ...rgb, ...rgb)
  }
  mesh(group, pos, '#ffffff', colors)
}

// A new seed can still generate the same road. Compare the actual layout.
export function randomCourse(previous) {
  let seed = Math.floor(Math.random() * 1e7)
  let track
  do {
    track = course(seed++)
  } while (previous && track.cells.every((cell, i) => cell.kind === previous.cells[i].kind))
  return track
}

export function clearIsland(island, sharedMap) {
  const resources = new Set()
  island.traverse((obj) => {
    if (!obj.isMesh) return
    resources.add(obj.geometry)
    for (const m of [obj.material].flat()) {
      resources.add(m)
      if (m.map && m.map !== sharedMap) resources.add(m.map)
    }
  })
  island.clear()
  for (const resource of resources) resource.dispose()
}

export function* prepareIsland(scene, track, theme, addBase, turf) {
  const land = new T.Group()
  land.position.y = landHeight
  scene.add(land)
  const center = track.pose(track.bridge)
  const patches = surfaces(track, track.start + lineOffset)
  const bottom = waterLevel - landHeight - 0.62
  yield
  const plan = track.sites && landscape(track, patches, theme)
  yield
  const terrain = banks(track, patches, bottom, plan)
  yield
  const coastMesh = addBase(scene, terrain)
  cliffs(land, terrain, bottom, turf, plan?.ramp, coastMesh)
  yield
  const { lake, updateWater } = bayWater(scene, boardWidth, waterLevel, terrain.shore)
  yield
  for (const [key, color] of [
    ['road', '#51555c'],
    ['edge', '#9b9fa1'],
    ['dashes', '#d5d6cf'],
    ['white', '#fffef8'],
  ]) {
    const vertices = []
    for (const [cell, patch] of patches) {
      const pos = patch[key]
      for (let i = 0; i < pos.length; i += 3)
        vertices.push(world(cell.x) + pos[i], pos[i + 1], world(cell.z) + pos[i + 2])
    }
    mesh(land, vertices, color)
  }
  yield
  const span = goldenGate()
  span.position.set(center.x, 0, center.z)
  land.add(span)
  const updateClock = track.sites && (yield* prepareScenery(land, track, plan, theme))
  yield
  const { onRoad } = limits(track, theme)
  const ground = (x, z) => (onRoad(x, z) ? 0 : lawnY + (plan?.rise(x, z) ?? 0))
  return { lake, patches, updateWater, updateClock, ground }
}
