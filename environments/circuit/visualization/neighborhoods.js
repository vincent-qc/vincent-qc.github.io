import { cityLandmark } from './city.js'
import { lantern } from './lantern.js'
import { placements } from '../sim/obstacles.mjs'
import { batch } from '../../lib/visualization/batch.js'
import { world } from '../../lib/sim/grid.mjs'
import { lawnY } from '../sim/banks.mjs'
import { grove } from './scenery.js'

export function* prepareScenery(land, track, plan, theme) {
  const { items } = placements(track, plan, theme.id)
  let updateClock
  function add(model, name, x, z, s = 1, y = lawnY, angle = 0) {
    model.name = name
    model.position.set(world(x), y, world(z))
    model.scale.multiplyScalar(s)
    model.rotation.y = angle
    // Keep the clock hands and transparent panes out of the opaque batch.
    const hands = model.getObjectByName('Ferry clock hands')
    const separate = model.getObjectsByProperty('name', 'Transamerica glass')
    if (hands) {
      separate.push(hands)
      updateClock = hands.updateClock
    }
    for (const part of separate) {
      model.attach(part)
      model.remove(part)
    }
    // These models already separate their opaque finishes and glass.
    if (name !== 'Painted Ladies' && !model.getObjectByName('Mission Bay glass')) batch(model)
    for (const part of separate) model.add(part)
    land.add(model)
  }
  const { rise } = plan
  for (const item of items) {
    yield
    const { kind, x, z, scale, angle } = item
    if (kind === 'grove') {
      const model = grove(item.trees)
      model.rotation.y = angle
      for (const child of model.children) {
        const offset = child.position.clone().applyQuaternion(model.quaternion).multiplyScalar(scale)
        const y = rise(world(x) + offset.x, world(z) + offset.z)
        child.position.y = y
        // Extend only the trunk below the downhill edge.
        if (y > 0) {
          const [trunk] = child.children
          const extra = 0.4 * trunk.scale.x
          trunk.scale.y += extra
          trunk.position.y -= extra / 2
        }
      }
      add(model, 'Grove', x, z, scale, lawnY, angle)
    } else if (kind === 'lamp') {
      const lamp = lantern()
      lamp.position.set(world(x), lawnY, world(z))
      land.add(lamp)
    } else cityLandmark(item, rise, add)
  }
  return updateClock
}
