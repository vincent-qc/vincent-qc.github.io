import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const gatesSteps = {
  tread: '#737f89',
  riser: '#41464b',
}
const stoneSteps = {
  tread: '#fff7e8',
  riser: '#bfd1d5',
  joint: '#688495',
  side: '#a6bfc6',
}
// Build in uphill coordinates, with the front of each cap at the collision edge.
export function addFlight(scene, flight, base = 0, colors = stoneSteps) {
  const foot = flight[0],
    step = foot.top
  const north = foot.X - foot.x > foot.Z - foot.z
  const width = north ? foot.X - foot.x : foot.Z - foot.z
  const group = new T.Group()
  group.position.set(
    north ? (foot.x + foot.X) / 2 : foot.x,
    0,
    north ? foot.Z : (foot.z + foot.Z) / 2,
  )
  if (north) group.rotation.y = Math.PI / 2
  scene.add(group)
  const stone = new T.MeshStandardMaterial({ color: colors.tread })
  const riser = new T.MeshStandardMaterial({ color: colors.riser })
  const cap = new RoundedBoxGeometry(step, 0.072, width, 2, 0.015)
  const block = new T.BoxGeometry()
  function part(geometry, material, x, y) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, 0)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  for (const b of flight) part(cap, stone, b.top - step / 2, b.top - 0.036)
  if (!colors.joint) {
    // One stepped solid up to the underside of each cap, with no side trim.
    const face = new T.Shape()
    face.moveTo(0, base)
    for (const { top } of flight) {
      face.lineTo(top - step, top - 0.072)
      face.lineTo(top, top - 0.072)
    }
    face.lineTo(flight.at(-1).top, base)
    face.closePath()
    const body = new T.ExtrudeGeometry(face, {
      depth: width,
      bevelEnabled: false,
    })
    part(body, riser, 0, 0).position.z = -width / 2
    return
  }
  const joint = new T.MeshStandardMaterial({ color: colors.joint })
  for (const b of flight) {
    const x = b.top - step / 2
    part(block, joint, x, b.top - 0.083).scale.set(step, 0.022, width - 0.074)
    const height = b.top - 0.094 - base
    part(block, riser, x, base + height / 2).scale.set(
      step,
      height,
      width - 0.05,
    )
  }
  // A continuous angled stringer ties the recessed risers together on each side.
  // Leave the exposed rear face to the final riser. Ending the stringer
  // on that same plane made the two colors flicker under the bridge.
  const length = flight.at(-1).top - 0.02
  const profile = new T.Shape()
  profile.moveTo(0, base)
  profile.lineTo(length, base)
  profile.lineTo(length, length - 0.12)
  profile.lineTo(0.12, 0)
  const support = new T.ExtrudeGeometry(profile, {
    depth: width - 0.026,
    bevelEnabled: false,
  })
  part(
    support,
    new T.MeshStandardMaterial({ color: colors.side }),
    0,
    0,
  ).position.z = -(width - 0.026) / 2
}
