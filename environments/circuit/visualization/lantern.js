import * as T from 'three'
import { batch } from '../../lib/visualization/batch.js'
import { lampRadius, largeTree } from '../sim/obstacles.mjs'

// The origin sits on the turf at the center of the octagonal foot.
export function lantern() {
  const lamp = new T.Group()
  lamp.name = 'Street lantern'
  const iron = new T.MeshStandardMaterial({ color: '#282a2b' })
  const glass = new T.MeshStandardMaterial({
    color: '#fff1cf', emissive: '#ffcc7b', emissiveIntensity: 0.62, flatShading: true,
  })
  function tier(y, top, r, R, n = 8, finish = iron) {
    const part = new T.Mesh(new T.CylinderGeometry(R, r, top - y, n), finish)
    part.position.y = (y + top) / 2
    lamp.add(part)
    return part
  }
  const foot = 0.149, shaft = 0.056, tip = 2.191
  tier(0, 0.058, foot, foot)
  tier(0.058, 0.38, foot, shaft)
  tier(0.38, 1.52, shaft, shaft)
  tier(1.52, 1.555, 0.064, 0.064)
  tier(1.555, 1.603, 0.059, 0.105, 6)
  tier(1.603, 1.638, 0.114, 0.114, 6)
  const panes = tier(1.638, 1.958, 0.105, 0.19, 6, glass)
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3
    const direction = new T.Vector3(0.085 * Math.sin(a), 0.32, 0.085 * Math.cos(a))
    const rib = tier(0, direction.length() + 0.012, 0.016, 0.018, 5)
    rib.position.set(0.1475 * Math.sin(a), 1.798, 0.1475 * Math.cos(a))
    rib.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize())
  }
  tier(1.958, 1.989, 0.22, 0.22, 6)
  tier(1.989, 2.077, 0.21, 0.052, 6)
  tier(2.077, tip, 0.052, 0, 6)
  // Keep the warm emissive glass independent of the flat ironwork.
  panes.name = 'Lantern glass'
  lamp.remove(panes)
  batch(lamp).material.flatShading = true
  lamp.add(panes)

  // Match the SF fir's tip (3.24 at two-thirds tree scale) and the
  // ground collider without moving the base or distorting the glass fit.
  const firHeight = 3.24 * (2 / 3) * largeTree
  const widthScale = lampRadius / foot
  lamp.scale.set(widthScale, firHeight / tip, widthScale)
  return lamp
}
