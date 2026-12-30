import { random } from '../../lib/util/random.mjs'
import { tile, world } from '../../lib/sim/grid.mjs'
import { district } from './districts.mjs'

export const themeIds = ['sf', 'downtown', 'mission', 'presidio', 'wharf', 'residential', 'valley']

export const lampRadius = 0.18

// Match the broadleaf in CMU Hide and Seek, with no second scale on the lot.
export const largeTree = tile * 0.4
function sfGrove({ x, z }, rand) {
  const turn = rand()
  const layout = rand()
  // Preserve the original side draw on every former pair so the next
  // landmark and Alcatraz keep their seeded colors and locations.
  const side = layout >= 0.48 ? rand() : 0
  const paired = layout >= 0.8
  const trees = [{ x: 0, z: paired ? -1.04 : 0, size: largeTree }]
  let angle = turn * 2 * Math.PI
  if (paired) {
    // Pick the large tree's corner, then plant the smaller one opposite.
    // The larger crown needs more room at the edge. Leave a kart's width
    // between the two collision boxes along both axes.
    trees.push({ x: 0, z: 1.34, size: largeTree * 0.72 })
    angle = Math.PI / 4 + Math.floor(side * 4) * (Math.PI / 2)
  }
  return { kind: 'grove', x, z, trees, scale: 1, angle }
}

function sfPlanting(plan, seed, rand) {
  // Two independent draws. On eligible islands the chance of missing
  // both is sqrt(1/2) squared, so half the maps have at least one lamp.
  const chance = 1 - Math.SQRT1_2
  const posts = random(seed ^ 0x1a6e5)
  const count = Number(posts() < chance) + Number(posts() < chance)
  const lamps = []
  let lots = plan.lampLots ?? []
  while (lots.length && lamps.length < count) {
    const { cell, x, z } = lots[Math.floor(posts() * lots.length)]
    lamps.push({ kind: 'lamp', cell, x, z })
    lots = lots.filter((lot) => lot.cell !== cell)
  }

  // Keep the seeded number of occupied plots. Select without replacement
  // so the order of lots on the board doesn't favor any quadrant.
  const plant = random(seed ^ 0x1a4d)
  const pool = []
  let target = 0
  for (const site of plan.sites) {
    if (site.kind !== 'grove') continue
    const grove = sfGrove(site, rand)
    if (plant() < 0.6) target++
    if (!lamps.some((lamp) => lamp.cell === site.cells[0])) pool.push(grove)
  }
  const trees = new Map()
  const groves = []
  const species = random(seed ^ 0xf173)
  while (pool.length && groves.length < target) {
    const weights = pool.map((g) => 0.25 ** (trees.get(district(g)) ?? 0))
    let ticket = plant() * weights.reduce((sum, w) => sum + w, 0)
    const i = weights.findIndex((w) => (ticket -= w) < 0)
    const [grove] = pool.splice(i, 1)
    const area = district(grove)
    trees.set(area, (trees.get(area) ?? 0) + grove.trees.length)
    // The 80% single plots split 5:3, giving 50% broadleaf, 30% fir and 20% pairs.
    if (grove.trees.length === 1 && species() < 3 / 8) grove.trees[0].fir = true
    groves.push(grove)
  }
  return [...groves, ...lamps]
}

// Generate the same placements in a headless rollout and in Three.js.
// Keep every grove's individual offsets, scale and rotation, so a kart
// can drive between trees rather than hitting an invisible square lot.
export function placements(track, plan, id) {
  const seed = Math.imul(track.seed, 0x9e3779b1)
  const rand = random(seed ^ 0xcaa11)
  const forest = id === 'presidio'
  const downtown = id === 'downtown'
  const items = []
  function plant({ x, z }, scale, accent = false) {
    const city = downtown || id === 'sf'
    const n = city ? (rand() < 0.48 ? 1 : 2) : forest ? 4 : 2 + Math.floor(rand() * 2)
    const radius = city ? (n === 1 ? 0.04 : 0.63) : 0.79
    const trees = []
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n + rand() * 0.3
      trees.push({
        x: Math.cos(a) * radius,
        z: Math.sin(a) * radius,
        pine: forest && rand() > 0.24,
        size: city ? (n === 1 ? 1.27 : 0.95) + rand() * 0.13 : 0.56 + rand() * 0.38,
      })
    }
    items.push({
      kind: 'grove',
      x,
      z,
      trees,
      scale,
      angle: accent ? 0 : rand() * Math.PI * 2,
      accent,
    })
  }

  if (id === 'waterfront') {
    for (const site of plan.sites) {
      if (site.kind === 'grove') continue
      if (site.kind === 'ladies') items.push({ ...site, color: rand() })
      else if (site.kind === 'coit') items.push({ ...site, scale: 1.125 })
      else if (site.kind === 'skyline' && site.cells.length === 2) {
        // Pick the omitted tower independently so groves keep their seeded positions.
        items.push({ ...site, spare: Math.floor(random(seed ^ 0x70ae2)() * 3) })
      } else items.push(site)
    }
    items.push(...sfPlanting(plan, seed, rand))
  } else if (plan.sites) {
    for (const site of plan.sites) {
      if (site.kind === 'grove') plant(site, 0.94 + rand() * 0.09)
      else if (site.kind === 'ladies') items.push({ ...site, color: rand() })
      else items.push(site)
    }
  } else {
    const { campus, fremont, salesforce } = track.sites
    const flip = rand() < 0.5
    const third = rand() < 0.65
    const { x, z } = campus[0]
    if (plan.row) {
      const color = rand()
      const trees = [-2, -0.95, 0.3, 1.6, 2.4].map((u) => ({
        x: u,
        z: world(plan.row.z) < 0 ? -1.84 : 1.84,
        size: 0.62 + rand() * 0.15,
      }))
      items.push({ ...plan.row, color, trees })
    } else items.push({ kind: 'main', x: x + 0.5, z: z + 0.5, flip })
    const [a, b] = rand() < 0.5 ? [fremont, salesforce] : [salesforce, fremont]
    if (third || !downtown) items.push({ kind: 'side', x: a.x, z: a.z, flip })
    else plant(a, 1, true)
    if (third && !downtown) items.push({ kind: 'extra', x: b.x, z: b.z })
    else plant(b, 1, true)
    for (const { x, z } of plan.buildings) {
      const variant = id === 'mission' ? [rand(), rand()] : id === 'valley' ? [rand()] : []
      items.push({ kind: 'fill', x, z, variant, scale: 0.8 + rand() * 0.18 })
    }
    for (const cell of plan.woods) plant(cell, 0.69 + rand() * 0.19)
    const lots = [...plan.lots]
    const total = Math.min(lots.length, (forest ? 16 : 12) - plan.buildings.length)
    for (let i = 0; i < total; i++)
      plant(lots.splice(Math.floor(rand() * lots.length), 1)[0], 0.78 + rand() * 0.17)
  }
  return { items, rand }
}

// Solid ground-level footprints in world units. The axis-aligned podiums
// include their planted beds, but leave the grass around them accessible.
export function obstacles(track, plan, id) {
  const result = []
  for (const item of placements(track, plan, id).items) {
    const { kind, w, d, scale = 1, angle = 0 } = item
    const x = world(item.x),
      z = world(item.z)
    const add = (width, depth, dx = 0, dz = 0, type = 'building') =>
      result.push({ type, x: x + dx, z: z + dz, width, depth })
    const tree = (dx, dz, s) => add(0.68 * s, 0.68 * s, dx, dz, 'tree')
    if (item.trees) {
      const c = Math.cos(angle) * scale,
        s = Math.sin(angle) * scale
      for (const t of item.trees) tree(t.x * c + t.z * s, t.z * c - t.x * s, t.size * scale)
    }
    if (kind === 'grove') continue
    if (kind === 'lamp') add(2 * lampRadius, 2 * lampRadius, 0, 0, 'lamp')
    else if (kind === 'ladies') add(w >= d ? w * tile - 1.32 : 1.94, d > w ? d * tile - 1.32 : 1.94)
    else if (kind === 'coit' || kind === 'sutro') add(1.6 * scale, 1.6 * scale)
    else if (kind === 'park') add(w > d ? 5.56 : 1.84, w > d ? 1.84 : 5.56)
    else if (kind === 'skyline') add(w * tile - 0.27, d * tile - 0.27)
    else if (kind === 'campus') {
      if (w === 2 && d === 2) {
        add(2.8, 6.2, -tile / 2)
        add(2.96, 2.96, tile / 2, -tile / 2)
        tree(tile / 2, tile / 2, 1)
      } else add(w > d ? 6.2 : 2.8, w > d ? 2.8 : 6.2)
    } else if (kind === 'palace' || (kind === 'main' && id === 'presidio')) {
      add(3.1, 3.1, 0, 1.02)
      for (const sign of [-1, 1]) {
        if (id === 'waterfront') {
          add(1.2, 0.85, sign * 2.12, 1.84)
          add(0.76, 1.64, sign * 2.79, 0.69)
          continue
        }
        tree(sign * 2.29, 2.19, 0.87)
        add(1.2, 0.85, sign * 2, 1.28)
        add(0.76, 1.64, sign * 2.67, 0.13)
      }
    } else if (kind === 'ferry') add(5.92, 2.92)
    else if (kind === 'main') {
      if (id === 'wharf') {
        add(5.92, 2.92, 0, -tile / 2)
        for (const sign of [-1, 1]) tree(sign * 2.13, 1.46, 0.92)
      } else if (id === 'mission') add(2.84, 6.28)
      else add(2 * tile - 0.27, 2 * tile - 0.27)
    } else if (kind === 'extra' && id === 'residential') add(3, 1.68)
    else add(2.95 * scale, 2.95 * scale)
  }
  return result
}
