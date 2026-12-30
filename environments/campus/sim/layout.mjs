import { layoutIndex } from './variant.mjs'
import { bodyContact, dragonHeight, sizeRatio } from './bodies.mjs'
import { boardWidth, tile, world } from '../../lib/sim/grid.mjs'
export const half = boardWidth / 2
// Grid lines are numbered 0 through 8. world() takes cell centers.
export const line = (i) => world(i - 0.5)
const risers = 10,
  stairWidth = tile / 2
const gatesStory = 2.55
// Boxes use the same bounds for rendering, movement and sight.
export const level = gatesStory,
  radius = 0.35 * sizeRatio,
  eye = 0.79 * sizeRatio
// SF Circuit's broadleaf trunk is 0.15 wide before scaling.
const treeScale = tile * 0.4
const treeRadius = (0.15 * treeScale) / 2
const treeShape = {
  scale: treeScale,
  radius: treeRadius,
  crownRadius: treeScale / 2,
  height: 2.3,
}
export const cornerTreeSites = [5.5, 6.5, 7.5].map((i, index) => ({
  bit: 1 << index,
  x: line(i),
  z: line(7.5),
  ...treeShape,
}))
export const cornerBench = { bit: 8, kind: 'bench', x: line(7.5), z: line(7.5) }
// The collision plane extends the short bench's front edge to both hedges.
export const benchFront = cornerBench.x + cornerBench.z - Math.SQRT2 * 0.325
const benchLimit = benchFront - Math.SQRT2 * radius
export function rollCornerProps(rand) {
  const props = []
  for (const site of cornerTreeSites) {
    const roll = rand()
    if (roll < 1 / 3) props.push(site)
    else if (site === cornerTreeSites[2] && roll < 2 / 3)
      props.push(cornerBench)
  }
  return props
}
// Signed distance to the closest variable obstacle in the southeast corner.
export function cornerGap(x, z, props) {
  let gap = Infinity
  for (const t of props)
    gap = Math.min(
      gap,
      t.kind === 'bench'
        ? (benchFront - x - z) / Math.SQRT2
        : Math.hypot(x - t.x, z - t.z) - t.radius,
    )
  return gap
}
export const treeColumn = 0.5 + treeRadius / tile
export const trees = [2.5, 3.875, 5.25].map((j) => ({
  x: line(treeColumn),
  z: line(j),
  ...treeShape,
}))
const fixed = []
export { fixed as fixedSolids }
function block(x, z, X, Z, top, bottom = 0, kind = 'wall') {
  const b = { x, z, X, Z, top, bottom, kind }
  fixed.push(b)
  return b
}
for (const sign of [-1, 1]) {
  const a = sign < 0 ? -half - 0.32 : half
  block(a, -half - 0.32, a + 0.32, half + 0.32, 1.3, 0, 'border')
  block(-half, a, half, a + 0.32, 1.3, 0, 'border')
}
function rect(i, j, w, d, ...args) {
  return block(line(i), line(j), line(i + w), line(j + d), ...args)
}
// Half-tile service lanes wrap around the outer walls.
export const hallScale = 2.5 / 3
export const hamerschlag = [
  rect(0.5, 0.5, 2.5, hallScale, 2.8 * hallScale),
  rect(0.5 + hallScale, 0.5 + hallScale, hallScale, hallScale, 2.8 * hallScale),
]
export const fineArts = rect(0.5, 6, 2.5, 1.5, 2.8)
const fenceInset = 0.075 * tile
export const fence = block(
  line(3.5) - 0.32,
  line(3) + fenceInset,
  line(3.5) + 0.32,
  line(5) - fenceInset,
  1.6,
  0,
  'fence',
)

const passage = stairWidth / tile
export const exitAxis = 2.5
export const stairOffsets = [0, -tile]
const exitMin = line(exitAxis) - stairWidth / 2
const exitMax = line(exitAxis) + stairWidth / 2
const depth = tile / 2
export const canopy = rect(5, 5, 2.5, 1, 3.64, 2.32, 'canopy')
for (const i of [5, 6, 7]) rect(i, 5.7, 0.5, 0.3, 2.32, 0, 'pillar')
// Gates wraps an open middle floor, with glass between the stair and bridge.
export const balconyFloor = rect(5, 0.5, 2.5, 2.5, level, -depth)

// The Gates and Purnell foundations retain both sides. The bridge deck
// remains a separate surface above the recessed east-west corridor.
export const underpass = {
  x: balconyFloor.x,
  left: line(5.5),
  right: line(7),
  X: balconyFloor.X,
  z: line(3),
  Z: line(4),
  depth,
}
export function groundHeight(x, z) {
  const u = underpass
  if (z < u.z || z > u.Z || x <= u.x || x >= u.X) return 0
  if (x < u.left) return -(x - u.x)
  if (x > u.right) return -(u.X - x)
  return -u.depth
}
export const gatesCeiling = level + gatesStory
export const gatesWalls = [
  rect(5, 0.5, 2.5, 0.5, gatesCeiling, level),
  rect(7, 1, 0.5, 2, gatesCeiling, level),
]
// Leave openings exactly as wide as the two landings.
const glass = (...bounds) => block(...bounds, level + 1, level, 'glass')
export const railWidth = 0.1
const upperGuard = glass(line(5), line(1), line(5) + railWidth, exitMin)
const lowerGuard = glass(
  line(5),
  exitMax,
  line(5) + railWidth,
  line(3) - railWidth,
)
export const gatesUpper = rect(
  5,
  0.5,
  2.5,
  2.5,
  gatesCeiling + gatesStory,
  gatesCeiling,
  'lid',
)

// Anchor each flight at the upper landing. Each tread is as deep as its rise.
function stairs(landing, min, max, north) {
  const flight = []
  for (let k = 0; k < risers; k++) {
    const top = (level * (k + 1)) / risers
    const near = level - top
    const far = level - (level * k) / risers
    const bounds = north
      ? { x: min, X: max, z: landing + near, Z: landing + far }
      : { x: landing - far, X: landing - near, z: min, Z: max }
    flight.push({ ...bounds, top, bottom: 0, kind: 'step' })
  }
  return flight
}
const westStairs = stairs(line(5), exitMin, exitMax, false)
fixed.push(...westStairs)

// Only the Purnell wings, first flight, bridge and south glass change sides.
function bridgeParts(bridgeRight) {
  const left = bridgeRight ? 6.5 : 5.5
  const right = left + passage
  const axis = (left + right) / 2
  const parts = []
  function part(x, z, X, Z, top, bottom, kind) {
    const b = { x, z, X, Z, top, bottom, kind }
    parts.push(b)
    return b
  }
  const { x, X, z, Z } = underpass
  const deck = part(
    line(left),
    z,
    line(right),
    Z,
    level,
    level - 0.25,
    'bridge',
  )
  // The raised landing must still have solid Purnell walls on both sides.
  part(x, Z, deck.x, line(5), canopy.top, -depth, 'wall')
  part(deck.X, Z, X, line(5), canopy.top, -depth, 'wall')
  // Keep the full stair width clear between the inside faces of the rails.
  part(deck.x - railWidth, z, deck.x, Z, level + 1, level, 'parapet')
  part(deck.X, z, deck.X + railWidth, Z, level + 1, level, 'parapet')
  part(x, z - railWidth, deck.x, z, level + 1, level, 'glass')
  // The right opening ends flush against the east wing.
  if (deck.X < line(7))
    part(deck.X, z - railWidth, line(7), z, level + 1, level, 'glass')
  const first = stairs(Z, deck.x, deck.X, true)
  first.at(-1).bottom = -depth
  parts.push(...first)
  const route = [
    [axis, exitAxis],
    [4, exitAxis],
    [4, 3.25],
    [7.75, 3.25],
  ].map(([i, j]) => [line(i), line(j)])
  return { bridgeRight, axis, parts, deck, flights: [first, westStairs], route }
}
export const bridges = [bridgeParts(false), bridgeParts(true)]
export const { deck, flights, route } = bridges[0]
export const northFence = { ...fence, z: fence.z - tile, Z: fence.Z - tile }
// Both halls are symmetric across the path. Reflecting the Z bounds is
// equivalent to rotating the pair half a turn about the Mall's center.
const swappedHalls = new Map(
  [...hamerschlag, fineArts].map((b) => [b, { ...b, z: -b.Z, Z: -b.z }]),
)
const shiftedTrees = trees.map((t) => ({ ...t, z: t.z + tile / 4 }))
function stairLayouts(offset) {
  const stairUp = offset !== 0
  const flight = stairUp
    ? westStairs.map((b) => ({ ...b, z: b.z + offset, Z: b.Z + offset }))
    : westStairs
  const shifted = new Map([
    [upperGuard, { ...upperGuard, Z: upperGuard.Z + offset }],
    [lowerGuard, { ...lowerGuard, z: lowerGuard.z + offset }],
    ...westStairs.map((step, i) => [step, flight[i]]),
  ])
  const blocks = stairUp ? fixed.map((b) => shifted.get(b) ?? b) : fixed
  return [false, true].flatMap((hallsSwapped) => {
    const base = hallsSwapped
      ? blocks.map((b) => swappedHalls.get(b) ?? b)
      : blocks
    return bridges.flatMap((bridge) =>
      [false, true].map((fenceUp) => {
        const solids = [
          ...base.map((b) => (b === fence && fenceUp ? northFence : b)),
          ...bridge.parts,
        ]
        const rails = solids.filter((b) => b.kind === 'parapet')
        const cover = solids.filter(
          (b) =>
            b !== balconyFloor && ['wall', 'fence', 'pillar'].includes(b.kind),
        )
        const flights = [bridge.flights[0], flight]
        return {
          ...bridge,
          stairUp,
          exitAxis: exitAxis + offset / tile,
          flights,
          route: bridge.route.map(([x, z], i) => [x, i < 2 ? z + offset : z]),
          hallsSwapped,
          trees: hallsSwapped ? shiftedTrees : trees,
          fenceUp,
          solids,
          rails,
          cover,
          withRails: [...cover, ...rails],
        }
      }),
    )
  })
}
export const layouts = stairOffsets.flatMap(stairLayouts)
export { layoutIndex }
// Share permanent geometry across all twelve corner arrangements.
const variants = layouts.map(() => new Map())
export function layoutFor(p) {
  const i = layoutIndex(p),
    base = layouts[i],
    props = p.cornerProps
  if (!props?.length) return base
  let key = 0
  for (const prop of props) key |= prop.bit
  const cache = variants[i]
  if (!cache.has(key))
    cache.set(key, {
      ...base,
      cornerProps: props,
      trees: base.trees.concat(props.filter((t) => t.kind !== 'bench')),
    })
  return cache.get(key)
}
// Every motion probe must use the same map as the actor it predicts.
export function motionProbe({
  x,
  y,
  z,
  fenceUp,
  bridgeRight,
  hallsSwapped,
  stairUp,
  cornerProps,
}) {
  return { x, y, z, fenceUp, bridgeRight, hallsSwapped, stairUp, cornerProps }
}
const inside = (b, x, z, r = 0) =>
  x >= b.x - r && x <= b.X + r && z >= b.z - r && z <= b.Z + r
export function move(p, dx, dz, sleepers = []) {
  if (p.caught) return false
  const { solids, trees } = layoutFor(p)
  let contact = false
  const bench = p.cornerProps?.some((t) => t.kind === 'bench')
  const startX = p.x,
    startZ = p.z
  if (bench && startX + dx + startZ + dz > benchLimit) {
    // Remove only the inward component so glancing approaches slide along it.
    const excess = (startX + dx + startZ + dz - benchLimit) / 2
    dx -= excess
    dz -= excess
    contact = true
  }
  // Resolve one axis at a time so the dragon can slide along cover.
  for (const [x, z] of [
    [p.x + dx, p.z],
    [null, p.z + dz],
  ]) {
    const X = x ?? p.x
    if (trees.some((t) => Math.hypot(t.x - X, t.z - z) < t.radius + radius))
      continue
    let floor = groundHeight(X, z)
    for (const b of solids) {
      if (b.top <= p.y + level / risers + 0.001 && inside(b, X, z))
        floor = Math.max(floor, b.top)
    }
    if (Math.abs(floor - p.y) > level / risers + 0.001) continue
    if (
      sleepers.some((b) => {
        if (!b.caught || b === p) return false
        const hit = bodyContact({ x: X, z, y: floor, heading: p.heading }, b)
        return hit && hit.depth > (bodyContact(p, b)?.depth ?? 0)
      })
    )
      continue
    // A foot can span two risers. The center still climbs one step at a time.
    if (
      solids.some((b) => {
        const clearance =
          b.kind === 'step' || b.top === level
            ? (2 * level) / risers + 0.001
            : 0.2
        if (b.top <= floor + clearance || b.bottom >= floor + dragonHeight)
          return false
        if (b.kind !== 'step' && inside(b, X, z, radius + 1e-6)) contact = true
        return inside(b, X, z, radius)
      })
    )
      continue
    Object.assign(p, { x: X, z, y: floor })
  }
  // At a hedge or sleeper, only one axis of the slide may have succeeded.
  if (bench && p.x + p.z > benchLimit + 1e-8) {
    p.x = startX
    p.z = startZ
    return true
  }
  return contact
}
// Sample a fixed arc from the dragon's left to right. Heading zero faces +Z.
