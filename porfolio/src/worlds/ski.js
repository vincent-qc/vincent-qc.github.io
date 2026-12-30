import { addIceBase } from '../../../environments/ski/visualization/ice.js'
import { prepareMountain } from '../../../environments/ski/visualization/mountain.js'

export function* create(scene, renderer, camera, dragon) {
  // Bring the finish to the nearest corner without turning the shared base.
  const { update } = yield* prepareMountain(scene, dragon, 10006, {
    addBase: addIceBase,
    clockwiseTurns: 1,
  })
  return { scene, update }
}
