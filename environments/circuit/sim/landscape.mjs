import { district, districts } from './districts.mjs'
import { random } from '../../lib/util/random.mjs'
import { compass, divisions, terrain } from '../../lib/sim/terrain.mjs'
import { size, tile, world } from '../../lib/sim/grid.mjs'

function headlands(track, rand) {
  const { at, cells, deck } = track
  const neighbors = ({ x, z }) => [at(x - 1, z), at(x + 1, z), at(x, z - 1), at(x, z + 1)]
  const water = new Set(cells.filter((c) => c.kind === 'water' || c.kind === 'bridge'))
  const mouth = deck[0].x - 1
  const pool = cells.filter((c) => c.x < mouth && water.has(c))
  const center = size / 2
  const inland = new Set()
  // Grow a wooded point from a bank, preserving the open channel and
  // a central pair of deep water cells even on the smallest courses.
  const row = rand() < 0.5 ? center : center - 1
  const target = Math.min(pool.length - 4, Math.ceil(pool.length * (0.29 + 0.15 * rand())))
  function connected() {
    const seen = new Set([deck[0]])
    for (const cell of seen) for (const next of neighbors(cell)) if (water.has(next)) seen.add(next)
    return seen.size === water.size
  }
  while (inland.size < target) {
    const candidates = []
    for (const cell of pool) {
      if (!water.has(cell) || (cell.z === row && cell.x >= center - 1)) continue
      const land = neighbors(cell).filter((c) => !water.has(c))
      if (!land.length) continue
      const adjacent = land.filter((c) => inland.has(c)).length
      candidates.push({ cell, score: 1.6 * adjacent + 0.36 * land.length + rand() })
    }
    const next = candidates
      .sort((a, b) => b.score - a.score)
      .find(({ cell }) => {
        water.delete(cell)
        if (connected()) return true
        water.add(cell)
        return false
      })
    if (!next) break
    inland.add(next.cell)
  }
  return inland
}

// Each right triangle has two orthogonal slope components. Limit both so
// even a diagonal fall line stays below the same rise/run limit.
export const maxGrassSlope = 0.8
const axisSlope = maxGrassSlope * Math.SQRT1_2
const heightScale = 0.7
const terraceStep = 1.52 * heightScale

// A half diagonal can lift just the corner opposite the entire paved
// wedge. Use the curb too, so the crease never crosses the gray edging.
function grassCorner({ diagonal, road, edge }) {
  if (diagonal !== 'half') return
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const clear = (mesh) => {
        for (let k = 0; k < mesh.length; k += 3)
          if (sx * mesh[k] + sz * mesh[k + 2] > 1e-6) return false
        return true
      }
      if (clear(road) && clear(edge)) return [sx, sz]
    }
}

// Only ungraded land is eligible. Its two ground triangles are level at
// street height exactly when all four shared terrain corners are zero.
function lampLots(track, patches, sites, levels) {
  const lots = []
  function flat({ x, z }) {
    const i = z * (size + 1) + x
    return !levels[i] && !levels[i + 1] && !levels[i + size + 1] && !levels[i + size + 2]
  }
  for (const site of sites) {
    const cell = site.cells[0]
    if (site.kind !== 'grove' || cell.kind !== 'grass' || !flat(cell)) continue
    const { x, z } = cell
    const adjacent = compass.map(([dx, dz]) => track.at(x + dx, z + dz))
    if (adjacent.some((c) => patches.get(c)?.diagonal === 'half')) continue
    for (const road of adjacent) {
      if (road?.kind !== 'road' || road.turn || patches.get(road).diagonal) continue
      const dx = road.x - x, dz = road.z - z
      // Only the long side of a straight, with the foot inside the grass.
      if (Math.abs(dx * Math.cos(road.angle) + dz * Math.sin(road.angle)) > 1e-6) continue
      const offset = 0.5 - 0.38 / tile
      lots.push({ cell, x: x + dx * offset, z: z + dz * offset })
    }
  }
  for (const [cell, patch] of patches) {
    if (patch.diagonal !== 'half' || cell.kind === 'water' || cell.kind === 'bridge' || !flat(cell))
      continue
    // The diagonal borrows this cell. Stay on its unpaved triangle,
    // just past the bisector opposite the clipped road and curb.
    const corner = grassCorner(patch)
    if (corner) lots.push({ cell, x: cell.x + corner[0] / 16, z: cell.z + corner[1] / 16 })
  }
  return lots
}

// Every lot touching a corner must allow it to move. A second step
// requires the entire ring around it to have already taken the first.
function terraces(track, patches, inland, woods, graded, rand, city) {
  const index = (i, j) => j * (size + 1) + i
  const levels = new Array((size + 1) ** 2).fill(0)
  const allowed = new Set(levels.keys())
  const flipped = new Set()
  for (const c of track.cells) {
    if (woods.has(c) || graded.get(c)?.kind === 'coit') continue
    const dry = c.kind !== 'bridge' && (c.kind !== 'water' || inland.has(c))
    const corner = dry && grassCorner(patches.get(c))
    if (corner && corner[0] !== corner[1]) flipped.add(c)
    for (const dx of [0, 1])
      for (const dz of [0, 1]) {
        if (corner && corner[0] === 2 * dx - 1 && corner[1] === 2 * dz - 1) continue
        allowed.delete(index(c.x + dx, c.z + dz))
      }
  }
  for (let step = 1; allowed.size && step <= size; step++) {
    for (const k of allowed) {
      const x = k % (size + 1),
        z = Math.floor(k / (size + 1))
      let floor = levels[k]
      for (let i = Math.max(0, x - 1); i <= Math.min(size, x + 1); i++)
        for (let j = Math.max(0, z - 1); j <= Math.min(size, z + 1); j++)
          floor = Math.min(floor, levels[index(i, j)])
      const hills = x <= size / 2 && z >= size / 2
      const chance = hills ? 0.9 : city ? 0.16 : 0.4
      if (floor === step - 1 && rand() < chance) levels[k]++
      else allowed.delete(k)
    }
  }
  const surface = { heights: levels.map((h) => h * terraceStep) }
  // Even the mirrored grass wedges use Ski Mountain's exact sampler.
  const reflected = {
    heights: surface.heights.map((_, k) => surface.heights[k + size - 2 * (k % (size + 1))]),
  }
  function ramp(x, z) {
    const c = track.at(Math.floor(x / tile + size / 2), Math.floor(z / tile + size / 2))
    if (!flipped.has(c)) return terrain(surface, x, z)
    const { y, gx, gz } = terrain(reflected, -x, z)
    return { y, gx: -gx, gz }
  }
  return { levels, flipped, ramp }
}

// A landmark needs a level footprint inside the cell. Keep the same
// two-plane interpolation, adding only the cuts needed at its foundation.
function landmark(site, slopes, track, woods, city) {
  const street = site.kind === 'ladies'
  // Leave ten of the sixteen terrain intervals level around Coit's footing.
  const margin = site.kind === 'sutro' ? 1 / 4 : 3 / 16
  const x = world(site.x),
    z = world(site.z)
  const base = (u, v) => slopes.ramp(x + u * tile, z + v * tile).y
  const floor = Math.min(base(-0.5, -0.5), base(-0.5, 0.5), base(0.5, -0.5), base(0.5, 0.5))
  const summit = site.kind === 'coit' ? floor + terraceStep : 3.1 * heightScale
  const vertical = site.d > site.w
  const length = Math.max(site.w, site.d)
  let uphill = 1
  if (street) {
    const room = (sign) => {
      const end = (length + 1) / 2
      const next = track.at(
        site.x + (vertical ? 0 : sign * end),
        site.z + (vertical ? sign * end : 0),
      )
      return woods.has(next) && (!city || district(next) === 'hills')
    }
    if (room(-1) && !room(1)) uphill = -1
  }
  // Anchor the grade at the uphill edge of the first house. The street
  // leaves 0.66 units at either end and has two houses per tile.
  const width = (length * tile - 1.32) / (2 * length)
  const firstEdge = -length / 2 + (0.66 + width) / tile
  const axis = (span, along) => {
    const start = -span / 2
    const knots = [start, start + margin]
    for (let k = 1; k < 2 * span; k++) knots.push(start + k / 2)
    knots.push(-start - margin, -start)
    if (street && along) {
      // Banks indexes the shoreline on a fixed grid. Begin the new plane
      // one grid interval past the flat end, just before the first footing.
      knots.push(uphill * (start + 0.5 + 1 / (2 * divisions)))
      knots.sort((a, b) => a - b)
    }
    return knots
  }
  const xs = axis(site.w, !vertical),
    zs = axis(site.d, vertical)
  function knot(u, v) {
    if (Math.abs(u) === site.w / 2 || Math.abs(v) === site.d / 2) return base(u, v)
    if (!street) return summit
    const along = uphill * (vertical ? v : u)
    const run = along + length / 2 - 0.5
    const t = Math.max(0, run + (along - firstEdge) / 3) / (length - 0.5 - margin)
    return heightScale * axisSlope * tile * margin * t
  }
  const grid = xs.map((u) => zs.map((v) => knot(u, v)))
  const cuts = (knots, offset) => knots.map((k) => k - offset + 0.5).filter((k) => k >= 0 && k <= 1)
  return {
    ...site,
    cuts(lot) {
      return [cuts(xs, lot.x - site.x), cuts(zs, lot.z - site.z)]
    },
    ramp(px, pz) {
      const u = (px - x) / tile,
        v = (pz - z) / tile
      const i = xs.findIndex((k) => k >= u) - 1,
        j = zs.findIndex((k) => k >= v) - 1
      // Reflect the X axis around the summit to put the crease on the
      // downhill diagonal. Return the plane gradient for lighting, too.
      const flip = u * v > 0
      const left = flip ? i + 1 : i,
        right = flip ? i : i + 1
      const dx = xs[right] - xs[left],
        dz = zs[j + 1] - zs[j]
      const a = (u - xs[left]) / dx,
        b = (v - zs[j]) / dz
      const nw = grid[left][j],
        ne = grid[right][j],
        sw = grid[left][j + 1],
        se = grid[right][j + 1]
      const top = a + b <= 1
      const dyX = top ? ne - nw : se - sw,
        dyZ = top ? sw - nw : se - ne
      const y = top ? nw + a * dyX + b * dyZ : se + (a - 1) * dyX + (b - 1) * dyZ
      // The toe follows the adjoining land, but just as with the ski
      // bank cuts, light the whole side as one undivided ramp.
      if (!street && Math.max(Math.abs(u), Math.abs(v)) > 0.5 - margin) {
        const sideX = Math.abs(u) > Math.abs(v)
        const sx = sideX ? Math.sign(u) : 0
        const sz = sideX ? 0 : Math.sign(v)
        const slope = (base(sx * 0.5, sz * 0.5) - summit) / (margin * tile)
        return { y, gx: sx * slope, gz: sz * slope }
      }
      return { y, gx: dyX / (dx * tile), gz: dyZ / (dz * tile) }
    },
  }
}

function grade(track, patches, inland, hills, rand, sites, city) {
  const summits = sites.filter((s) => ['ladies', 'coit', 'sutro'].includes(s.kind))
  const graded = new Map(summits.flatMap((s) => s.cells.map((c) => [c, s])))
  const woods = new Set([...hills].filter((c) => !graded.has(c)))
  const slopes = terraces(track, patches, inland, woods, graded, rand, city)
  const pads = summits.map((s) => landmark(s, slopes, track, woods, city))
  for (const pad of pads) for (const c of pad.cells) graded.set(c, pad)
  function ramp(x, z) {
    for (const pad of pads)
      if (
        Math.abs(x - world(pad.x)) < (pad.w * tile) / 2 - 1e-6 &&
        Math.abs(z - world(pad.z)) < (pad.d * tile) / 2 - 1e-6
      )
        return pad.ramp(x, z)
    return slopes.ramp(x, z)
  }
  return { ...slopes, ramp, rise: (x, z) => ramp(x, z).y, graded }
}

export function landscape(track, patches, theme) {
  const rand = random(Math.imul(track.seed, 0x9e3779b1) ^ 0x14f37)
  const inland = headlands(track, rand)
  const waterfrontLayout = theme.id === 'waterfront'
  const city = waterfrontLayout || theme.id === 'sf'
  // Reuse the road generator's reserved pads as ordinary buildable land.
  const reserved = new Set(city ? [] : Object.values(track.sites).flat())
  const free = track.cells.filter((c) => {
    const p = patches.get(c)
    return !reserved.has(c) && !p.road.length && !p.edge.length
  })
  const lots = free.filter((c) => c.kind === 'grass')
  const water = free.filter(
    (c) => c.kind === 'water' && c.x < track.deck[0].x - 1 && !inland.has(c),
  )
  if (city) {
    // Keep the 80/20 tower draw independent of layout and tree placement.
    const tower = random(Math.imul(track.seed, 0x9e3779b1) ^ 0x53555452)() < 0.2 ? 'sutro' : 'coit'
    const sites = districts(
      free.filter((c) => c.kind === 'grass' || inland.has(c)),
      rand,
      tower,
      waterfrontLayout,
    )
    const hills = new Set(
      sites.filter((s) => s.kind === 'grove' || district(s) === 'hills').flatMap((s) => s.cells),
    )
    const lagoon = sites.find((s) => s.kind === 'palace')
    const ground = grade(track, patches, inland, hills, rand, sites, true)
    return {
      sites,
      lampLots: waterfrontLayout ? lampLots(track, patches, sites, ground.levels) : [],
      water,
      inland,
      lagoon,
      ...ground,
    }
  }
  const buildings = []
  const count = ['mission', 'wharf', 'valley'].includes(theme.id)
    ? Math.min(5, Math.round(lots.length * 0.28))
    : 0
  for (let i = 0; i < count; i++)
    buildings.push(...lots.splice(Math.floor(rand() * lots.length), 1))
  const woods = free.filter((c) => inland.has(c))
  const hills = new Set([...lots, ...woods])
  const result = { inland, buildings, lots, woods, water }
  if (theme.id === 'presidio') {
    const [corner] = track.sites.campus
    result.lagoon = { x: corner.x + 0.5, z: corner.z + 0.5 }
  }
  if (theme.id === 'residential') {
    const cells = track.sites.campus
    const row = { kind: 'ladies', cells, w: 2, d: 2, x: cells[0].x + 0.5, z: cells[0].z + 0.5 }
    return { ...result, row, ...grade(track, patches, inland, hills, rand, [row], false) }
  }
  return { ...result, ...grade(track, patches, inland, hills, rand, [], false) }
}
