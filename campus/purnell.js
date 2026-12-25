import * as T from 'three'
import { batch } from '../little-worlds/batch.js'
import { canopy, fixedSolids, railWidth } from './layout.mjs'
import { uFloor, uRoof } from './hip-roof.js'
import { addFlight } from './stair-mesh.js'

const brick = '#e7d1aa'
const sill = '#cfbe9f'
const slate = '#929ca5'
const concrete = '#c6c7c2'
const cube = new T.BoxGeometry()
const paints = new Map()

function part(parent, color, x, y, z, geometry = cube) {
  if (!paints.has(color))
    paints.set(color, new T.MeshStandardMaterial({ color }))
  const mesh = new T.Mesh(geometry, paints.get(color))
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
function box(parent, color, x, y, z, w, h, d) {
  part(parent, color, x, y, z).scale.set(w, h, d)
}

const pillars = fixedSolids.filter((b) => b.kind === 'pillar')
const upperY = canopy.top + 0.24
const roofRise = 0.82
export const purnellRoofTop = upperY + 0.07 + roofRise
const windowY = (upperY + canopy.bottom) / 2

// The pillars and both wings meet a single upper floor at the same height.
// Leave just the stair run open, including when the bridge swaps sides.
function upperFloor(parent, deck, foot) {
  const { x, X, Z, bottom } = canopy
  const cx = (x + X) / 2,
    cz = (deck.Z + Z) / 2
  const plan = {
    x: (X - x) / 2,
    z: (Z - deck.Z) / 2,
    leftEdge: cx - deck.X,
    rightEdge: cx - deck.x,
    back: foot.Z - cz,
  }
  const overhang = 0.24
  const eaves = { ...plan, x: plan.x + overhang, z: plan.z + overhang }
  const upper = new T.Group()
  upper.position.set(cx, 0, cz)
  upper.rotation.y = Math.PI
  parent.add(upper)
  // Leave room for the recessed walls without moving the stair slot.
  const depth = 0.4
  const core = { ...plan, x: plan.x - depth, z: plan.z - depth }
  part(upper, brick, 0, bottom, 0, uFloor(core, upperY - bottom))
  part(upper, slate, 0, upperY, 0, uFloor(eaves, 0.07))
  part(
    upper,
    slate,
    0,
    upperY + 0.07,
    0,
    uRoof(eaves, 1.18, { cut: roofRise, hipped: true }),
  )
  function recessedWall(wx, wz, angle, left, right, bays) {
    const wall = new T.Group()
    wall.position.set(wx, 0, wz)
    wall.rotation.y = angle
    parent.add(wall)
    const facade = new T.Shape()
    facade.moveTo(left, bottom)
    facade.lineTo(right, bottom)
    facade.lineTo(right, upperY)
    facade.lineTo(left, upperY)
    facade.closePath()
    const height = 0.72
    for (const { center, width, posts = 1 } of bays) {
      const bay = new T.Path()
      bay.moveTo(center - width / 2, windowY - height / 2)
      bay.lineTo(center - width / 2, windowY + height / 2)
      bay.lineTo(center + width / 2, windowY + height / 2)
      bay.lineTo(center + width / 2, windowY - height / 2)
      bay.closePath()
      facade.holes.push(bay)
      box(wall, '#d1bc97', center, windowY, -depth + 0.01, width, height, 0.02)
      const post = 0.25
      const pitch = (width + post) / (posts + 1)
      for (let i = 0; i < posts; i++) {
        const axis = center + (i - (posts - 1) / 2) * pitch
        box(wall, brick, axis, windowY, -depth / 2, post, height, post)
      }
    }
    const face = new T.ExtrudeGeometry(facade, { depth, bevelEnabled: false })
    part(wall, brick, 0, 0, -depth, face)
  }
  const frontBays = []
  for (const [i, b] of pillars.entries()) {
    box(
      parent,
      brick,
      (b.x + b.X) / 2,
      bottom / 2,
      (b.z + b.Z) / 2,
      b.X - b.x,
      bottom,
      b.Z - b.z,
    )
    if (!i) continue
    const left = pillars[i - 1].X
    const width = (b.x - left) * 1.4
    const center = (left + b.x) / 2
    frontBays.push({ center, width })
  }
  recessedWall(0, Z, 0, x, X, frontBays)

  // Include both end walls when spacing the side openings.
  const width = frontBays[0].width
  const gap = (Z - deck.Z - 2 * width) / 3
  const offset = (width + gap) / 2
  const sideBays = [-offset, offset].map((center) => ({ center, width }))
  recessedWall(x, cz, -Math.PI / 2, -core.z, core.z, sideBays)
  recessedWall(X, cz, Math.PI / 2, -core.z, core.z, sideBays)

  // Mirror the long rear bay with the bridge, leaving the narrow wing solid.
  const wideLeft = deck.x - x > X - deck.X
  for (const [left, right, wide] of [
    [x, deck.x, wideLeft],
    [deck.X, X, !wideLeft],
  ]) {
    const half = (right - left) / 2
    const bays = wide ? [{ center: 0, width: 2 * (half - gap), posts: 2 }] : []
    recessedWall((left + right) / 2, deck.Z, Math.PI, -half, half, bays)
  }
}

function wing(parent, b) {
  const x = (b.x + b.X) / 2,
    z = (b.z + b.Z) / 2
  const w = b.X - b.x,
    d = b.Z - b.z
  const top = canopy.bottom
  // The two solid ground-floor wings also retain the underpass.
  box(parent, brick, x, (b.bottom + top) / 2, z, w, top - b.bottom, d)
}

// The two diffusers share one moving spectrum. Local coordinates keep the
// color aligned across both faces, regardless of the camera.
const phase = { value: 0 }
// Only the two long faces emit light. The short ends meet walls or glass.
const lightFaces = new T.BoxGeometry()
lightFaces.setDrawRange(0, 12)
export function animateBridge(seconds) {
  phase.value = (seconds / 16) % 1
}
const lightBar = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { phase },
  vertexShader: `
    varying vec3 local;
    void main() {
      local = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    uniform float phase;
    varying vec3 local;
    void main() {
      float hue = 0.18 * local.z + 0.53 - phase;
      vec3 wave = 0.5 + 0.5 * cos(6.2831853 * (hue - vec3(0., 0.33333, 0.66667)));
      vec3 rgb = smoothstep(vec3(0.16), vec3(0.86), wave);
      float crest = smoothstep(0.30, 0.50, local.y);
      float diffuse = 0.04 + 0.19 * crest + 0.07 * (0.5 + local.y);
      gl_FragColor = vec4(mix(rgb,vec3(1.),diffuse) * (0.72 + 0.28 * (local.y + 0.5)),0.82);
      #include <colorspace_fragment>
    }`,
})

const railHeight = 0.14
const railMaterial = new T.MeshStandardMaterial({ color: concrete })
const balconyGlass = new T.MeshStandardMaterial({
  color: '#5090a0',
  transparent: true,
  opacity: 0.28,
  depthWrite: false,
})

// Extrude a single perimeter so the corner has no internal glass faces.
// Each cap continues around the bend and along its entire bridge rail.
function guards(parent, deck, parts, offset) {
  const [straight, corner] = fixedSolids.filter((b) => b.kind === 'glass')
  const [left, right] = parts.filter((b) => b.kind === 'glass')
  const { bottom, top } = straight
  function strip(points, material, y, depth) {
    const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)))
    const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
    const mesh = new T.Mesh(geo.rotateX(-Math.PI / 2), material)
    mesh.position.y = y
    mesh.receiveShadow = true
    parent.add(mesh)
  }
  const pane = (points) =>
    strip(points, balconyGlass, bottom, top - bottom - railHeight)
  const cap = (points) =>
    strip(points, railMaterial, top - railHeight, railHeight)
  const rect = ({ x, z, X, Z }) => [
    [x, z],
    [X, z],
    [X, Z],
    [x, Z],
  ]
  const straightEdge = rect({ ...straight, Z: straight.Z + offset })
  pane(straightEdge)
  cap(straightEdge)
  const bend = [
    [corner.x, corner.z + offset],
    [corner.X, corner.z + offset],
    [corner.X, left.z],
  ]
  pane([...bend, [deck.x, left.z], [deck.x, deck.z], [corner.x, deck.z]])
  cap([
    ...bend,
    [deck.x, left.z],
    [deck.x, deck.Z],
    [deck.x - railWidth, deck.Z],
    [deck.x - railWidth, deck.z],
    [corner.x, deck.z],
  ])
  if (right) {
    pane(rect(right))
    cap([
      [deck.X, right.z],
      [right.X, right.z],
      [right.X, deck.z],
      [deck.X + railWidth, deck.z],
      [deck.X + railWidth, deck.Z],
      [deck.X, deck.Z],
    ])
  } else {
    cap(rect({ ...deck, x: deck.X, X: deck.X + railWidth }))
  }
}

export function addPurnellApproach(
  parent,
  { deck, parts, flights },
  stairOffsets,
) {
  const masonry = new T.Group()
  upperFloor(masonry, deck, flights[0][0])
  const railings = stairOffsets.map((offset) => {
    const group = new T.Group()
    guards(group, deck, parts, offset)
    parent.add(group)
    return group
  })
  for (const b of parts) {
    if (b.kind === 'wall') wing(masonry, b)
    if (b.kind !== 'parapet') continue
    const x = (b.x + b.X) / 2,
      z = (b.z + b.Z) / 2
    const w = b.X - b.x,
      d = b.Z - b.z
    const wall = new T.Mesh(lightFaces, lightBar)
    wall.scale.set(w, b.top - b.bottom - railHeight, d)
    wall.position.set(x, (b.bottom + b.top - railHeight) / 2, z)
    parent.add(wall)
  }
  box(
    masonry,
    concrete,
    (deck.x + deck.X) / 2,
    (deck.bottom + deck.top) / 2,
    (deck.z + deck.Z) / 2,
    deck.X - deck.x + 2 * railWidth,
    deck.top - deck.bottom,
    deck.Z - deck.z,
  )
  const landing = flights[0].at(-1)
  box(
    masonry,
    brick,
    (landing.x + landing.X) / 2,
    landing.bottom / 2,
    (landing.z + landing.Z) / 2,
    landing.X - landing.x,
    -landing.bottom,
    landing.Z - landing.z,
  )
  addFlight(masonry, flights[0], 0, {
    tread: brick,
    riser: brick,
    joint: '#ad926c',
    side: sill,
  })
  batch(masonry)
  parent.add(masonry)
  return railings
}
