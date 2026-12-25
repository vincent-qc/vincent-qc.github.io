import { bodyContact, dragonHeight, sizeRatio } from './bodies.mjs'
import { boardWidth, tile, world } from '../race-themes/grid.mjs'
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
export const cornerTreeSites = [5.5, 6.5, 7.5].map((i) => ({
  x: line(i),
  z: line(7.5),
  scale: treeScale,
}))
export const rollCornerTrees = (rand) =>
  cornerTreeSites.filter(() => rand() < 1 / 3)
const treeRadius = (0.15 * treeScale) / 2
export const treeColumn = 0.5 + treeRadius / tile
export const trees = [2.5, 3.875, 5.25].map((j) => ({
  x: line(treeColumn),
  z: line(j),
  scale: treeScale,
  // Dragons can walk under the foliage, which still provides cover.
  crownRadius: treeScale / 2,
  radius: treeRadius,
  height: 2.3,
}))
const fixed = []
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
glass(line(5), line(1), line(5) + railWidth, exitMin)
glass(line(5), exitMax, line(5) + railWidth, line(3) - railWidth)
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
export const fixedSolids = fixed
// Both halls are symmetric across the path. Reflecting the Z bounds is
// equivalent to rotating the pair half a turn about the Mall's center.
const swappedHalls = new Map(
  [...hamerschlag, fineArts].map((b) => [b, { ...b, z: -b.Z, Z: -b.z }]),
)
const shiftedTrees = trees.map((t) => ({ ...t, z: t.z + tile / 4 }))
export const layouts = [false, true].flatMap((hallsSwapped) => {
  const base = hallsSwapped ? fixed.map((b) => swappedHalls.get(b) ?? b) : fixed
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
      return {
        ...bridge,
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
export const layoutIndex = (p) =>
  (p.hallsSwapped ? 4 : 0) + (p.bridgeRight ? 2 : 0) + (p.fenceUp ? 1 : 0)
export const layoutFor = (p) => layouts[layoutIndex(p)]
export const solids = layouts[0].solids
export const spawn = ({
  fenceUp = false,
  bridgeRight = false,
  hallsSwapped = false,
} = {}) => ({
  hallsSwapped,
  fenceUp,
  bridgeRight,
  x: line(bridges[Number(bridgeRight)].axis),
  z: line(6.65),
  y: 0,
})
const inside = (b, x, z, r = 0) =>
  x >= b.x - r && x <= b.X + r && z >= b.z - r && z <= b.Z + r
export function move(p, dx, dz, sleepers = []) {
  if (p.caught) return false
  const { solids, trees } = layoutFor(p)
  let contact = false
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
  return contact
}
// Sample a fixed arc from the dragon's left to right. Heading zero faces +Z.
export const fieldOfView = (role) => (role === 'hider' ? 180 : 120)
export const rayCount = 129
export const seekerRange = 3 * tile
function circleDistance(p, dx, dz, center, r) {
  const x = center.x - p.x,
    z = center.z - p.z
  const along = x * dx + z * dz,
    cross = x * dz - z * dx
  if (along <= 0 || Math.abs(cross) > r + 1e-9) return Infinity
  return Math.max(0, along - Math.sqrt(Math.max(0, r * r - cross * cross)))
}
function wallDistance(p, dx, dz, b) {
  // Parallel rays on an edge should not produce 0/0.
  if (!dx && (p.x < b.x || p.x > b.X)) return Infinity
  if (!dz && (p.z < b.z || p.z > b.Z)) return Infinity
  const x0 = dx ? (b.x - p.x) / dx : -Infinity,
    x1 = dx ? (b.X - p.x) / dx : Infinity
  const z0 = dz ? (b.z - p.z) / dz : -Infinity,
    z1 = dz ? (b.Z - p.z) / dz : Infinity
  const near = Math.max(Math.min(x0, x1), Math.min(z0, z1))
  return near >= 0 && near <= Math.min(Math.max(x0, x1), Math.max(z0, z1))
    ? near
    : Infinity
}

export function visibility(p, heading, role = 'seeker') {
  // Only the underpass has open space below a sight barrier.
  const { cover, withRails, trees } = layoutFor(p)
  const walls = p.y > 0 ? withRails : cover
  const y = p.y + eye
  const arc = (fieldOfView(role) * Math.PI) / 180
  return Array.from({ length: rayCount }, (_, i) => {
    const a = heading + (0.5 - i / (rayCount - 1)) * arc
    const dx = Math.sin(a),
      dz = Math.cos(a)
    let dist = Math.min(
      role === 'hider' ? Infinity : seekerRange,
      dx ? (Math.sign(dx) * half - p.x) / dx : Infinity,
      dz ? (Math.sign(dz) * half - p.z) / dz : Infinity,
    )
    for (const t of trees)
      dist = Math.min(dist, circleDistance(p, dx, dz, t, t.crownRadius))
    for (const b of walls) dist = Math.min(dist, wallDistance(p, dx, dz, b))
    return [p.x + dx * dist, y, p.z + dz * dist]
  })
}

// Both roles receive only line-of-sight hits, ordered by ray.
export function observe(
  p,
  heading,
  role,
  opponents = [],
  points = visibility(p, heading, role),
  hitIds,
) {
  const { rails } = layoutFor(p)
  const distances = new Float32Array(rayCount)
  const opponentHits = new Uint8Array(rayCount)
  // Optional one-based body indices for associating a sighting across decisions.
  hitIds?.fill(0)
  const sleeperProximity = new Float32Array(3)
  points.forEach(([x, , z], i) => {
    let distance = Math.hypot(x - p.x, z - p.z)
    const dx = (x - p.x) / distance,
      dz = (z - p.z) / distance
    let sleeper = false
    for (let j = 0; j < opponents.length; j++) {
      const other = opponents[j]
      const hit = circleDistance(p, dx, dz, other, radius)
      if (hit < distance) {
        // A ground ray can pass under a parapet to a ground target, but
        // cannot see a dragon on the deck through the same parapet.
        if (
          p.y <= 0 &&
          other.y > 0 &&
          rails.some((b) => wallDistance(p, dx, dz, b) <= hit)
        )
          continue
        distance = hit
        sleeper = !!other.caught
        opponentHits[i] = sleeper ? 0 : 1
        if (hitIds) hitIds[i] = sleeper ? 0 : j + 1
      }
    }
    if (sleeper) {
      // Pool only the closest visible surface in each third of the field of view.
      const sector = Math.floor((i * 3) / rayCount)
      sleeperProximity[sector] = Math.max(
        sleeperProximity[sector],
        tile / (tile + distance),
      )
    }
    distances[i] = distance
  })
  return { distances, opponentHits, sleeperProximity }
}
