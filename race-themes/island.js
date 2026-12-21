import * as T from 'three'
import { earth } from '../little-worlds/island.js'
import { waterLevel } from '../ski/env.mjs'
import { palaceLagoon } from './lagoon.js'
import { bayWater } from './waterfall.js'
import { boardWidth, world } from './env.mjs'
import { banks, landHeight, lawnY } from './banks.mjs'
import { limits } from './limits.mjs'
import { surfaces } from './tiles.mjs'
import { lineOffset } from './physics.mjs'
import { bayCliffs, coast, rockRadius, rockY } from './coast.mjs'
import { landscape } from './landscape.mjs'
import { lawn } from './grass.js'
import { goldenGate } from './bridges/models.js'
import { populate, themes } from './neighborhoods.js'

function mesh(group, positions, color, colors) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  if (colors) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color, vertexColors: !!colors }))
  m.castShadow = m.receiveShadow = true
  group.add(m)
}

function cliffs(group, { rim, vertices, shore, lagoon }, bottom, turf, ramp) {
  const deckLength = vertices.length
  const { cap, faces } = coast(rim, bottom)
  faces.push(...bayCliffs(shore, bottom))
  if (lagoon) palaceLagoon(group, lagoon, vertices, faces)
  vertices.push(...cap)
  group.add(lawn(vertices, turf, ramp, deckLength))
  const pos = [],
    colors = []
  for (const [a, b, c, tint] of faces) {
    pos.push(...a, ...b, ...c)
    const rgb = new T.Color(tint).toArray()
    colors.push(...rgb, ...rgb, ...rgb)
  }
  mesh(group, pos, '#ffffff', colors)

  // Join the grassy headlands to the same tapered rock as the ski island.
  const rock = new T.Group()
  group.add(rock)
  earth(rock, true)
  const scale = rockRadius / 11.74
  rock.scale.set(scale, 0.85, scale)
  rock.position.y = rockY + 0.18 * rock.scale.y
  const tint = rock.children[0].geometry.attributes.color
  for (let i = 0; i < tint.count; i++) {
    // The ski mesh starts with pale ice. Keep it in shadow behind the cliffs.
    const value = Math.min(0.45, Math.sqrt(tint.getY(i)))
    tint.setXYZ(i, value * 0.32, value * 0.31, value * 0.35)
  }
}

export function buildIsland(scene, track, theme = themes[0]) {
  const land = new T.Group()
  land.position.y = landHeight
  scene.add(land)
  const center = track.pose(track.bridge)
  const patches = surfaces(track, track.start + lineOffset)
  const bottom = waterLevel - landHeight - 0.62
  const plan = track.sites && landscape(track, patches, theme)
  const terrain = banks(track, patches, bottom, plan)
  cliffs(land, terrain, bottom, theme.turf, plan?.ramp)
  const { lake, updateWater } = bayWater(scene, boardWidth, waterLevel, terrain.shore)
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
  const span = goldenGate()
  span.position.set(center.x, 0, center.z)
  land.add(span)
  const updateClock = track.sites && populate(land, track, plan, theme)
  const { onRoad } = limits(track, theme)
  const ground = (x, z) => (onRoad(x, z) ? 0 : lawnY + (plan?.rise(x, z) ?? 0))
  return { lake, patches, updateWater, updateClock, ground }
}
