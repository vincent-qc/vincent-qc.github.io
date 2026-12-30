import { size } from '../../lib/sim/grid.mjs'

// The orbit camera starts south of the island, facing +Z with +X to its left.
export function district({ x, z }) {
  const half = size / 2
  if (z >= half) return x >= half ? 'downtown' : 'hills'
  return x >= half ? 'mission' : 'palace'
}

export function districts(free, rand, tower, waterfrontLayout) {
  const sites = []
  const open = new Set(free)
  function reserve(kind, cells) {
    for (const c of cells) open.delete(c)
    const xs = cells.map((c) => c.x),
      zs = cells.map((c) => c.z)
    const x = Math.min(...xs),
      z = Math.min(...zs)
    const w = Math.max(...xs) - x + 1,
      d = Math.max(...zs) - z + 1
    const site = { kind, cells, w, d, x: x + (w - 1) / 2, z: z + (d - 1) / 2 }
    sites.push(site)
    return site
  }
  // Keep a cluster intact. Try successively smaller footprints before
  // planting trees on the remaining lots.
  function fit(area, kind, sizes, score, eligible = () => true) {
    const available = [...open].filter((c) => district(c) === area)
    for (const [w, d] of sizes) {
      let best,
        high = -Infinity
      for (const { x, z } of available) {
        const cells = available.filter((c) => c.x >= x && c.x < x + w && c.z >= z && c.z < z + d)
        if (cells.length !== w * d || !eligible(cells)) continue
        const value = score(x, z) + rand() * 0.8
        if (value > high) {
          high = value
          best = cells
        }
      }
      if (best) return reserve(kind, best)
    }
  }
  const square = [[2, 2]], pair = [[2, 1], [1, 2]], single = [[1, 1]]
  // The portfolio uses a single frontage. Circuit-v0 fits larger blocks
  // and can reserve a neighboring park before planting the remaining lots.
  const downtown = fit(
    'downtown',
    'skyline',
    waterfrontLayout
      ? [[3, 1], [1, 3], ...pair, ...single]
      : [[4, 2], [2, 4], [3, 2], [2, 3], ...square, [3, 1], [1, 3], ...pair, ...single],
    (x, z) => z - 0.25 * x,
  )
  fit('mission', 'campus', [...square, [1, 2], [2, 1]], (x, z) => -z + 0.25 * x)
  const waterfront = (x, z) => -z + 0.18 * x
  if (!fit('palace', 'palace', square, waterfront))
    // Only the front edge has a clear, camera-facing two-lot frontage.
    fit('palace', 'ferry', [[2, 1]], waterfront, (cells) => cells.every((c) => c.z === 0))
  const hills = free.filter((c) => district(c) === 'hills')
  const ridge = (x, z) => z * 0.38 - x * 0.1
  // Both axes at each length, longest first. A lone lot stays green.
  const street = []
  for (let n = size / 2; n >= 2; n--) street.push([n, 1], [1, n])
  const row = rand() < 0.5 && fit('hills', 'ladies', street, ridge)
  if (!row || hills.length >= 7) fit('hills', tower, single, ridge)
  if (!waterfrontLayout && downtown && downtown.cells.length < 4)
    fit(
      'downtown',
      'park',
      pair,
      (x, z) => -z,
      (cells) =>
        cells.some((c) =>
          downtown.cells.some((p) => Math.abs(c.x - p.x) + Math.abs(c.z - p.z) === 1),
        ),
    )
  for (const c of open) reserve('grove', [c])
  return sites
}
