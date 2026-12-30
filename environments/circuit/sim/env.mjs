import { random } from '../../lib/util/random.mjs'
import { size, tile, world } from '../../lib/sim/grid.mjs'
import { surfaces } from './tiles.mjs'
export { size, tile, boardWidth, world } from '../../lib/sim/grid.mjs'
export const lane = 0.54,
  radius = 1.52
const pi = Math.PI
const bridgeTiles = 3
const east = size - 2,
  mid = size / 2
const directions = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
const adjacentCells = Array.from({ length: size * size }, (_, i) =>
  directions
    .map(([dx, dz]) => [(i % size) + dx, Math.floor(i / size) + dz])
    .filter(([x, z]) => x >= 0 && z >= 0 && x < size && z < size)
    .map(([x, z]) => z * size + x),
)
export const paved = (c) => c?.kind === 'road' || c?.kind === 'bridge'

function landmarkSites(cells, at, rand, bridgeRow) {
  // In the default view z=0 is the front edge. Keep the lower bridge
  // approaches clear for a turn back toward the bay.
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const lots = cells.filter(
    ({ x, z }) => z < 2 && (z < bridgeRow - 1 || x < east - 2 || (x > east && z < bridgeRow)),
  )
  const { x } = pick(lots.filter((c) => c.z === 1 && lots.includes(at(c.x + 1, 1))))
  const campus = [at(x, 0), at(x + 1, 0), at(x, 1), at(x + 1, 1)]
  const singles = lots.filter((c) => !campus.includes(c))
  const fremont = pick(singles)
  const salesforce = pick(singles.filter((c) => Math.abs(c.x - fremont.x) >= 2))
  return { fremont, salesforce, campus }
}

function board(rand, bridgeRow, hairpin, landmarks) {
  const cells = Array.from({ length: size * size }, (_, i) => ({
    x: i % size,
    z: Math.floor(i / size),
    kind: 'grass',
  }))
  const at = (x, z) => (x >= 0 && z >= 0 && x < size && z < size ? cells[z * size + x] : undefined)
  const neighbors = (p) => adjacentCells[p.z * size + p.x].map((i) => cells[i])
  const sites = landmarks ? landmarkSites(cells, at, rand, bridgeRow) : null
  const reserved = new Set(sites ? Object.values(sites).flat() : [])
  const deck = Array.from({ length: bridgeTiles }, (_, i) => at(east, bridgeRow + i))
  // Grow a single path around the central bay, from one approach to the other.
  const first = at(east, bridgeRow - 1)
  const tiles = [first, ...deck, at(east, bridgeRow + bridgeTiles)]
  for (const c of tiles) c.kind = 'road'
  for (const c of deck) c.kind = 'bridge'
  const coversBoard = () =>
    tiles.some((t) => t.x <= 1) && tiles.some((t) => t.z <= 1) && tiles.some((t) => t.z >= size - 2)
  // A hairpin can supply the outermost two rows or columns when
  // the skyline takes up space on the near edge.
  const deferCoverage = landmarks && hairpin
  // Each new cell must touch just its predecessor until it closes the loop.
  // Limit the search per attempt so a trapped path is cheap to discard.
  let remaining = 300
  function extend() {
    if (--remaining < 0) return false
    const last = tiles.at(-1)
    const candidates = neighbors(last).filter(
      (c) =>
        !paved(c) &&
        !reserved.has(c) &&
        !(c.x >= mid - 1 && c.x <= mid && c.z >= mid - 1 && c.z <= mid) &&
        !(
          c.x >= (landmarks ? east - 1 : east + 1) &&
          c.z >= bridgeRow &&
          c.z < bridgeRow + bridgeTiles
        ),
    )
    while (candidates.length) {
      const [c] = candidates.splice(Math.floor(rand() * candidates.length), 1)
      const adjacent = neighbors(c).filter(paved)
      const closes = adjacent.includes(first)
      if (adjacent.length !== (closes ? 2 : 1)) continue
      c.kind = 'road'
      tiles.push(c)
      if (closes) {
        if (deferCoverage || coversBoard()) return true
      } else if (extend()) return true
      tiles.pop()
      c.kind = 'grass'
    }
    return false
  }
  if (!extend()) return
  const queue = [at(mid, mid)]
  for (const c of queue) {
    if (c.kind !== 'grass') continue
    if (reserved.has(c)) return
    if (!c.x || !c.z || c.x === size - 1 || c.z === size - 1) return
    c.kind = 'water'
    queue.push(...neighbors(c))
  }
  if (cells.filter((c) => c.kind === 'water').length < 8) return
  if (deck.some((c) => at(east - 1, c.z).kind !== 'water')) return
  for (const c of deck) for (let x = east + 1; x < size; x++) at(x, c.z).kind = 'water'
  if (hairpin) {
    // Replace one straight edge with an out-and-back through unused
    // grass. The two arms share tile edges but never share pavement.
    const options = []
    for (const [i, a] of tiles.entries()) {
      const b = tiles[(i + 1) % tiles.length]
      if (a.kind !== 'road' || b.kind !== 'road') continue
      const dx = b.x - a.x,
        dz = b.z - a.z
      const prev = tiles.at(i - 1),
        next = tiles[(i + 2) % tiles.length]
      if (a.x - prev.x !== dx || a.z - prev.z !== dz || next.x - b.x !== dx || next.z - b.z !== dz)
        continue
      const arms = []
      for (let depth = 1; ; depth++) {
        const pair = [a, b].map((c) => at(c.x + depth * dz, c.z - depth * dx))
        if (
          pair.some(
            (c) =>
              c?.kind !== 'grass' ||
              reserved.has(c) ||
              neighbors(c).some((t) => paved(t) && t !== a && t !== b),
          )
        )
          break
        arms.splice(depth - 1, 0, ...pair)
        if (depth >= 2) options.push({ i, arms: arms.slice() })
      }
    }
    if (!options.length) return
    const { i, arms } = options[Math.floor(rand() * options.length)]
    for (const c of arms) c.kind = 'road'
    tiles.splice(i + 1, 0, ...arms)
    if (deferCoverage && !coversBoard()) return
  }
  return { cells, tiles, at, deck, sites }
}

// Snap diagonals to tile centers. A diagonal crosses two opposite corners
// of a full tile and borrows one triangle from each flanking half tile.
function centerline(tiles) {
  const corners = []
  for (const [i, p] of tiles.entries()) {
    const prev = tiles.at(i - 1),
      next = tiles[(i + 1) % tiles.length]
    const incoming = Math.atan2(p.z - prev.z, p.x - prev.x)
    p.angle = Math.atan2(next.z - p.z, next.x - p.x)
    const d = p.angle - incoming
    p.turn = Math.round(Math.sin(d)) * 90
    if (p.turn)
      corners.push({ x: world(p.x), z: world(p.z), incoming, angle: p.angle, turn: p.turn })
  }
  const points = []
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]
    while (
      i + 1 < corners.length &&
      corners[i].turn === -corners[i + 1].turn &&
      Math.hypot(corners[i].x - corners[i + 1].x, corners[i].z - corners[i + 1].z) < tile * 1.01
    )
      i++
    const b = corners[i]
    if (a === b) points.push(a)
    else {
      // An even staircase needs one extra step on either end. Choose
      // the longer approach so nearby corners retain room to turn.
      const first = corners.indexOf(a)
      const prev = corners.at(first - 1),
        next = corners[(i + 1) % corners.length]
      const extend = (i - first) % 2 === 1
      const before =
        extend && Math.hypot(a.x - prev.x, a.z - prev.z) > Math.hypot(b.x - next.x, b.z - next.z)
      const after = extend && !before
      points.push({
        x: a.x - Number(before) * tile * Math.round(Math.cos(a.incoming)),
        z: a.z - Number(before) * tile * Math.round(Math.sin(a.incoming)),
      })
      points.push({
        x: b.x + Number(after) * tile * Math.round(Math.cos(b.angle)),
        z: b.z + Number(after) * tile * Math.round(Math.sin(b.angle)),
      })
    }
  }
  const turns = points.map((p, i) => {
    const prev = points.at(i - 1),
      next = points[(i + 1) % points.length]
    const incoming = Math.atan2(p.z - prev.z, p.x - prev.x),
      angle = Math.atan2(next.z - p.z, next.x - p.x)
    const d = angle - incoming
    const turn = Math.round((Math.atan2(Math.sin(d), Math.cos(d)) * 4) / pi) * 45
    return { ...p, incoming, angle, turn, trim: radius * Math.tan((Math.abs(turn) * pi) / 360) }
  })
  // A diagonal and a perpendicular corner can form one 135 degree
  // hairpin. Keep the apex on the outer tile centerline.
  const bends = []
  for (let i = 0; i < turns.length; i++) {
    const a = turns[i],
      b = turns[i + 1]
    const gap = b ? Math.hypot(b.x - a.x, b.z - a.z) : 0
    if (b && Math.abs(a.turn + b.turn) === 135 && Math.abs(gap - 2 * tile) < 1e-6) {
      const r = gap / Math.SQRT2
      const trim = (angle) =>
        r * Math.tan((3 * pi) / 8) - gap * (Math.abs(angle) === 45 ? Math.SQRT2 : 1)
      bends.push({ a, b, r, entry: trim(a.turn), exit: trim(b.turn), turn: a.turn + b.turn })
      i++
    } else bends.push({ a, b: a, r: radius, entry: a.trim, exit: a.trim, turn: a.turn })
  }
  const spans = []
  let length = 0
  for (const [i, { a, b, r, entry, exit, turn }] of bends.entries()) {
    const q = bends[(i + 1) % bends.length]
    const straight = Math.hypot(q.a.x - b.x, q.a.z - b.z) - exit - q.entry
    if (straight < 0) return
    spans.push({
      start: length,
      x: a.x - entry * Math.cos(a.incoming),
      z: a.z - entry * Math.sin(a.incoming),
      angle: a.incoming,
      k: Math.sign(turn) / r,
    })
    length += ((Math.abs(turn) * pi) / 180) * r
    spans.push({
      start: length,
      x: b.x + exit * Math.cos(b.angle),
      z: b.z + exit * Math.sin(b.angle),
      angle: b.angle,
      k: 0,
    })
    length += straight
  }
  function pose(distance, offset = 0) {
    const s = ((distance % length) + length) % length
    const p = spans.findLast((p) => p.start <= s),
      t = s - p.start,
      a = p.angle + p.k * t
    const dx = p.k ? (Math.sin(a) - Math.sin(p.angle)) / p.k : t * Math.cos(a)
    const dz = p.k ? (Math.cos(p.angle) - Math.cos(a)) / p.k : t * Math.sin(a)
    return { x: p.x + dx - offset * Math.sin(a), z: p.z + dz + offset * Math.cos(a), a, k: p.k }
  }

  return { length, pose, spans }
}

export function course(seed, { landmarks = true } = {}) {
  const rand = random(seed)
  // Choose before retries so the easier layouts don't get extra weight.
  const layout = random(Math.imul(seed, 0x9e3779b1))
  const bridgeRows = [1, 4, 2]
  const bridgeRow = bridgeRows[Math.floor(layout() * bridgeRows.length)]
  const hairpin = layout() < 0.4
  const bridgeZ = world(bridgeRow + (bridgeTiles - 1) / 2)
  const halfSpan = (bridgeTiles * tile) / 2
  for (;;) {
    const map = board(rand, bridgeRow, hairpin, landmarks)
    if (!map) continue
    const path = centerline(map.tiles)
    if (!path) continue
    const { spans } = path
    const bridge = spans.find(
      (s, i) =>
        !s.k &&
        Math.abs(s.x - world(east)) < 1e-6 &&
        s.z <= bridgeZ - halfSpan &&
        spans[(i + 1) % spans.length].z >= bridgeZ + halfSpan,
    )
    const grid = spans.find(
      (s, i) =>
        !s.k &&
        Math.abs(Math.abs(s.angle) - pi) < 1e-6 &&
        s.x > 1 &&
        s.z > 0 &&
        spans[(i + 1) % spans.length].x < -1,
    )
    if (!bridge || !grid) continue
    // Reject any smoothed diagonal that would borrow a corner of a lot.
    if (map.sites) {
      const lots = surfaces({ ...path, cells: Object.values(map.sites).flat() })
      if ([...lots.values()].some((p) => p.road.length || p.edge.length)) continue
    }
    return {
      ...map,
      ...path,
      seed,
      bridge: bridge.start + bridgeZ - bridge.z,
      start: grid.start + grid.x,
    }
  }
}
