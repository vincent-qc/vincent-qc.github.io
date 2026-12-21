import { populateCity, homes } from './city.js'
import { random, waterLevel } from '../ski/env.mjs'
import { batch } from '../little-worlds/batch.js'
import { world } from './env.mjs'
import { landHeight, lawnY } from './banks.mjs'
import { themes, grove, alcatraz } from './scenery.js'

export { themes }

// The scenery has its own random stream. Changing neighborhoods can never
// consume a track generation draw, or move a corner underneath a driver.
export function populate(land, track, plan, theme) {
  const rand = random(Math.imul(track.seed, 0x9e3779b1) ^ 0xcaa11)
  const { campus, fremont, salesforce } = track.sites
  let updateClock
  function add(model, name, x, z, s = 1, y = lawnY, angle = 0) {
    model.name = name
    model.position.set(world(x), y, world(z))
    model.scale.multiplyScalar(s)
    model.rotation.y = angle
    // Preserve the hands' transform in both standalone and Wharf layouts
    // while the rest of the building is baked into one static mesh.
    const hands = model.getObjectByName('Ferry clock hands')
    if (hands) {
      model.attach(hands)
      model.remove(hands)
      updateClock = hands.updateClock
    }
    // The existing Mission Bay model already contains three baked meshes.
    if (!model.getObjectByName('MB1')) batch(model)
    if (hands) model.add(hands)
    land.add(model)
  }
  const { rise } = plan
  const water = [...plan.water]
  function draw(pool) {
    return pool.splice(Math.floor(rand() * pool.length), 1)[0]
  }
  const forest = theme.id === 'presidio'
  function plant({ x, z }, scale) {
    const model = grove(rand, forest, theme.id === 'sf' || theme.id === 'downtown')
    const angle = rand() * Math.PI * 2
    model.rotation.y = angle
    for (const child of model.children) {
      const offset = child.position.clone().applyQuaternion(model.quaternion).multiplyScalar(scale)
      const y = rise(world(x) + offset.x, world(z) + offset.z)
      child.position.y += (y - 0.09) / scale
    }
    add(model, 'Grove', x, z, scale, lawnY, angle)
  }
  if (plan.sites) {
    populateCity(plan, rand, add, plant)
  } else {
    const { woods, buildings } = plan
    const lots = [...plan.lots]
    const c = campus[0]
    const flip = rand() < 0.5
    const third = rand() < 0.65
    const downtown = theme.id === 'downtown'
    const main = plan.row ? homes(plan.row, rise, rand) : theme.main(rand, flip)
    add(main, theme.name, c.x + 0.5, c.z + 0.5)
    const [a, b] = rand() < 0.5 ? [fremont, salesforce] : [salesforce, fremont]
    add(
      third || !downtown ? theme.side(rand, flip) : theme.extra(rand),
      'Secondary landmark',
      a.x,
      a.z,
    )
    add(
      third || downtown ? theme.extra(rand) : grove(rand, theme.id === 'presidio'),
      'Accent',
      b.x,
      b.z,
    )

    for (const { x, z } of buildings)
      add(theme.fill(rand), 'Neighborhood', x, z, 0.8 + rand() * 0.18)
    for (const cell of woods) plant(cell, 0.69 + rand() * 0.19)
    const total = Math.min(lots.length, (forest ? 16 : 12) - buildings.length)
    for (let i = 0; i < total; i++) plant(draw(lots), 0.78 + rand() * 0.17)
  }

  // Fit the island along a pair of unobstructed water cells. Even a
  // nominally central water cell can have a road cutting across its corner.
  const level = waterLevel - landHeight
  if (theme.alcatraz && water.length) {
    const pairs = []
    for (const cell of water) {
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ]) {
        const neighbor = track.at(cell.x + dx, cell.z + dz)
        if (!water.includes(neighbor)) continue
        const x = cell.x + dx / 2,
          z = cell.z + dz / 2
        pairs.push({
          x,
          z,
          score: Math.hypot(x - 3.5, z - 3.5) + 0.48 * dz,
          angle: dz ? 1.42 : 0.13,
        })
      }
    }
    const slot = pairs.sort((a, b) => a.score - b.score)[0]
    if (slot) {
      add(alcatraz(), 'Alcatraz', slot.x, slot.z, 1, level, slot.angle)
    } else {
      const p = draw(water)
      add(alcatraz(), 'Alcatraz', p.x, p.z, 0.61, level, 0.12)
    }
  }
  return updateClock
}
