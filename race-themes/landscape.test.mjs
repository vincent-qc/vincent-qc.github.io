import test from 'node:test'
import assert from 'node:assert/strict'
import { course, world, boardWidth, tile } from './env.mjs'
import { surfaces } from './tiles.mjs'
import { district, districts } from './districts.mjs'
import { landscape, maxGrassSlope } from './landscape.mjs'
import { banks, landHeight, lawnY } from './banks.mjs'
import { terrain, waterLevel } from '../ski/env.mjs'

test('only Palace sites cut a level opening for the lagoon and leave the bay intact', () => {
  const bottom = waterLevel - landHeight - 0.62
  function area(vertices) {
    let sum = 0
    for (let i = 0; i < vertices.length; i += 9) {
      const [x, , z, bx, , bz, cx, , cz] = vertices.slice(i, i + 9)
      sum += ((bz - z) * (cx - x) - (bx - x) * (cz - z)) / 2
    }
    return sum
  }
  for (const [id, seed, palace] of [
    ['sf', 1, true],
    ['presidio', 0, true],
    ['sf', 5, false],
    ['downtown', 1, false],
  ]) {
    const track = course(seed)
    const patches = surfaces(track)
    const plan = landscape(track, patches, { id })
    const { vertices, shore, lagoon } = banks(track, patches, bottom, plan)
    assert.equal(Boolean(lagoon), palace)
    if (!palace) continue
    const full = banks(track, patches, bottom, { ...plan, lagoon: undefined })
    assert.deepEqual(shore, full.shore)
    const { x, z, halfWidth, front, back } = lagoon
    const opening = 2 * halfWidth * (back - front)
    assert.ok(Math.abs(area(full.vertices) - area(vertices) - opening) < 1e-7)
    for (const u of [x - halfWidth, x + halfWidth])
      for (const v of [z + front, z + back]) assert.equal(plan.rise(u, v), 0)
  }
})

test('headlands leave one connected bay and the whole bridge channel open', () => {
  for (let seed = 0; seed < 500; seed++) {
    const track = course(seed)
    const { inland, water, woods } = landscape(track, surfaces(track), { id: 'presidio' })
    const wet = track.cells.filter(
      (c) => c.kind === 'bridge' || (c.kind === 'water' && !inland.has(c)),
    )
    const connected = new Set([track.deck[0]])
    for (const a of connected)
      for (const b of wet) if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === 1) connected.add(b)
    assert.equal(connected.size, wet.length)
    for (const { x, z } of track.deck)
      for (const offset of [-1, 1]) assert.ok(connected.has(track.at(x + offset, z)))
    assert.ok(water.length > 0 && water.every((c) => connected.has(c)))
    assert.ok(woods.every((c) => inland.has(c)))
  }
})

test('slopes stay off the road and building pads and meet the cliff edges', () => {
  for (const seed of [0, 3, 8, 365, 3140000, 2461487]) {
    const track = course(seed)
    const patches = surfaces(track)
    const plan = landscape(track, patches, { id: 'residential' })
    const { vertices, rim, shore } = banks(track, patches, waterLevel - landHeight - 0.62, plan)
    assert.equal(shore.at(-1)[0], boardWidth / 2)
    assert.ok(Math.abs(shore.at(-1)[2] - shore[0][2] - 3 * tile) < 1e-6)
    const raised = new Set([...plan.lots, ...plan.woods, ...plan.row.cells])
    for (const [cell, patch] of patches)
      if (patch.diagonal === 'half' && (cell.kind !== 'water' || plan.inland.has(cell)))
        raised.add(cell)
    const heights = new Map()
    let peak = 0
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i],
        y = vertices[i + 1],
        z = vertices[i + 2]
      heights.set(x + ',' + z, y)
      assert.ok(Number.isFinite(y))
      peak = Math.max(peak, y)
      if (y <= lawnY + 1e-6) continue
      const index = (p) => Math.floor((p + boardWidth / 2) / tile)
      if (x < boardWidth / 2 && z < boardWidth / 2)
        assert.ok(raised.has(track.at(index(x), index(z))))
    }
    assert.ok(peak > 0.1)
    for (const [x, y, z] of [...rim, ...shore])
      if (y >= lawnY) assert.equal(y, heights.get(x + ',' + z))
    for (const { x, z } of [track.sites.salesforce, track.sites.fremont, ...plan.buildings])
      assert.equal(plan.rise(world(x), world(z)), 0)
  }
})

test('downtown paving stays level and outlying groves can follow the terrain', () => {
  const raised = new Set()
  for (let seed = 0; seed < 80; seed++) {
    const track = course(seed)
    const patches = surfaces(track)
    for (const id of ['sf', 'downtown']) {
      const plan = landscape(track, patches, { id })
      const downtown = plan.sites?.filter((s) => district(s) === 'downtown')
      const paved = downtown
        ? downtown.filter((s) => s.kind !== 'grove').flatMap((s) => s.cells)
        : Object.values(track.sites).flat()
      for (const { x, z } of paved)
        for (const dx of [-0.5, 0.5])
          for (const dz of [-0.5, 0.5])
            assert.ok(Math.abs(plan.rise(world(x + dx), world(z + dz))) < 1e-8)
      const trees = downtown?.filter((s) => s.kind === 'grove') ?? [...plan.woods, ...plan.lots]
      if (trees.some(({ x, z }) => plan.rise(world(x), world(z)) > 0.1)) raised.add(id)
    }
  }
  assert.equal(raised.size, 2)
})

test('shared ski steps stay within one level and only raise the grass side of a diagonal', () => {
  const directions = new Set()
  let raised = 0,
    available = 0,
    high = 0
  for (let seed = 0; seed < 250; seed++) {
    const t = course(seed),
      patches = surfaces(t)
    const plan = landscape(t, patches, { id: 'sf' })
    const { levels, rise, sites } = plan
    const surface = { heights: levels.map((h) => h * (1.52 * 0.7)) }
    const clear = new Set(
      sites.filter((s) => ['coit', 'grove'].includes(s.kind)).flatMap((s) => s.cells),
    )
    for (let i = 0; i <= 4; i++)
      for (let j = 4; j <= 8; j++) {
        const touching = [t.at(i - 1, j - 1), t.at(i - 1, j), t.at(i, j - 1), t.at(i, j)]
        if (touching.every((c) => !c || clear.has(c))) {
          available++
          if (levels[9 * j + i] > 0) raised++
        }
      }
    for (const [c, { road, edge, diagonal }] of patches) {
      const k = c.z * 9 + c.x
      const corners = [k, k + 1, k + 9, k + 10].map((i) => levels[i])
      const peak = Math.max(...corners)
      assert.ok(peak - Math.min(...corners) <= 1)
      high = Math.max(high, peak)
      if (diagonal === 'half' && peak) {
        assert.equal(
          corners.reduce((a, b) => a + b),
          1,
        )
        directions.add(plan.flipped.has(c))
        const i = corners.indexOf(1)
        const x = world(c.x + ((i % 2) - 0.5) * 0.8),
          z = world(c.z + ((i >> 1) - 0.5) * 0.8)
        assert.ok(Math.abs(rise(x, z) - 0.8 * 1.52 * 0.7) < 1e-7)
      } else if (!clear.has(c)) assert.equal(peak, 0)
      else if (!plan.graded.has(c) && !plan.flipped.has(c)) {
        for (const d of [-0.2, 0.2]) {
          const x = world(c.x + d),
            z = world(c.z + d)
          assert.deepEqual(plan.ramp(x, z), terrain(surface, x, z))
        }
      }
      for (const mesh of [road, edge])
        for (let i = 0; i < mesh.length; i += 3)
          assert.ok(Math.abs(rise(world(c.x) + mesh[i], world(c.z) + mesh[i + 2])) < 1e-7)
    }
  }
  assert.ok(high >= 2)
  assert.equal(directions.size, 2)
  assert.ok(available > 100 && raised / available > 0.8 && raised / available < 0.98)
})

test('broad grass faces match the height used to plant trees throughout each triangle', () => {
  const track = course(3140000)
  const patches = surfaces(track)
  const plan = landscape(track, patches, { id: 'presidio' })
  const { vertices } = banks(track, patches, waterLevel - landHeight - 0.62, plan)
  let broadSlopes = 0
  for (let i = 0; i < vertices.length; i += 9) {
    const [x, y, z, bx, by, bz, cx, cy, cz] = vertices.slice(i, i + 9)
    const area = ((bz - z) * (cx - x) - (bx - x) * (cz - z)) / 2
    assert.ok(area > 0)
    if (area >= (tile * tile) / 8 - 1e-8 && Math.max(y, by, cy) > lawnY + 0.1) broadSlopes++
    const rise = plan.rise((x + bx + cx) / 3, (z + bz + cz) / 3)
    assert.ok(Math.abs(lawnY + rise - (y + by + cy) / 3) < 1e-8)
  }
  assert.ok(broadSlopes > 0)
})

test('SF fills only clear lots with intact four-quadrant clusters', () => {
  const footprints = new Set()
  let coit = 0,
    sutro = 0
  for (let seed = 0; seed < 500; seed++) {
    const track = course(seed),
      patches = surfaces(track)
    const { sites, inland, rise } = landscape(track, patches, { id: 'sf' })
    const free = new Set(
      track.cells.filter(
        (c) =>
          (c.kind === 'grass' || inland.has(c)) &&
          !patches.get(c).road.length &&
          !patches.get(c).edge.length,
      ),
    )
    const districts = new Set([...free].map(district))
    for (const [area, kinds] of Object.entries({
      hills: ['coit', 'sutro', 'ladies'],
      downtown: ['skyline'],
    }))
      assert.equal(
        sites.some((s) => kinds.includes(s.kind) && district(s) === area),
        districts.has(area),
      )
    const mission = [...free].filter((c) => district(c) === 'mission')
    const hasPair = mission.some((a) =>
      mission.some((b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === 1),
    )
    assert.equal(
      sites.some((s) => s.kind === 'campus'),
      hasPair,
    )
    const waterfront = [...free].filter((c) => district(c) === 'palace')
    const fits = (w, d) =>
      waterfront.some(
        ({ x, z }) =>
          waterfront.filter((c) => c.x >= x && c.x < x + w && c.z >= z && c.z < z + d).length ===
          w * d,
      )
    const venue = sites.find((s) => s.kind === 'palace' || s.kind === 'ferry')
    const frontage = waterfront.some(
      ({ x, z }) => z === 0 && waterfront.includes(track.at(x + 1, 0)),
    )
    if (fits(2, 2)) {
      assert.equal(venue.kind, 'palace')
      assert.equal(venue.cells.length, 4)
    } else if (frontage) {
      assert.equal(venue.kind, 'ferry')
      assert.deepEqual([venue.w, venue.d, venue.z], [2, 1, 0])
    } else assert.equal(venue, undefined)
    for (const s of sites) {
      footprints.add(s.kind + s.cells.length)
      if (s.kind === 'coit') coit++
      if (s.kind === 'sutro') sutro++
      if (district(s) === 'mission') assert.ok(s.kind === 'campus' || s.kind === 'grove')
      if (district(s) === 'downtown') assert.ok(['grove', 'park', 'skyline'].includes(s.kind))
      if (s.kind === 'park') {
        const skyline = sites.find((other) => other.kind === 'skyline')
        assert.equal(s.cells.length, 2)
        assert.ok(skyline.cells.length < 4)
        assert.ok(
          s.cells.some((a) =>
            skyline.cells.some((b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === 1),
          ),
        )
      }
      assert.notEqual(s.kind, 'house')
      assert.notEqual(s.kind, 'houses')
      if (s.kind === 'ladies') {
        assert.equal(Math.min(s.w, s.d), 1)
        assert.ok(s.cells.length >= 2)
        const lots = sites
          .filter((other) => district(other) === 'hills')
          .flatMap((other) => other.cells)
        for (const { x, z } of lots) {
          for (const [dx, dz] of [
            [1, 0],
            [0, 1],
          ]) {
            let n = 1
            while (lots.includes(track.at(x + n * dx, z + n * dz))) n++
            assert.ok(n <= s.cells.length)
          }
        }
      }
      assert.equal(s.w * s.d, s.cells.length)
      for (const c of s.cells) {
        assert.ok(free.delete(c))
        assert.equal(district(s), district(c))
        if (district(c) !== 'hills' && s.kind !== 'grove')
          assert.ok(Math.abs(rise(world(c.x), world(c.z))) < 1e-8)
      }
      if (s.kind === 'coit') {
        const height = rise(world(s.x), world(s.z))
        const corners = [-0.5, 0.5].flatMap((dx) =>
          [-0.5, 0.5].map((dz) => rise(world(s.x + dx), world(s.z + dz))),
        )
        assert.ok(Math.abs(height - Math.min(...corners) - 1.52 * 0.7) < 1e-7)
      }
      if (s.kind === 'sutro') assert.ok(Math.abs(rise(world(s.x), world(s.z)) - 2.17) < 1e-6)
    }
    assert.equal(free.size, 0)
  }
  assert.ok(Math.abs(sutro / (sutro + coit) - 0.2) < 0.06)
  assert.ok(footprints.has('park2'))
  assert.ok(footprints.has('palace4'))
  assert.ok(footprints.has('ferry2'))
  for (const key of ['campus2', 'campus4', 'skyline1', 'skyline4', 'skyline8', 'ladies4'])
    assert.ok(footprints.has(key), key)
})

test('landmark slopes use broad faces even with a neighboring shoreline', () => {
  const seen = new Set()
  for (const seed of [7187507, 20, 26]) {
    const track = course(seed)
    const patches = surfaces(track)
    const plan = landscape(track, patches, { id: 'sf' })
    const { vertices: v } = banks(track, patches, waterLevel - landHeight - 0.62, plan)
    for (const site of plan.sites) {
      if (!['coit', 'sutro', 'ladies'].includes(site.kind)) continue
      seen.add(site.kind)
      let faces = 0
      for (let i = 0; i < v.length; i += 9) {
        const x = (v[i] + v[i + 3] + v[i + 6]) / 3
        const z = (v[i + 2] + v[i + 5] + v[i + 8]) / 3
        if (
          Math.abs(x - world(site.x)) < (site.w * tile) / 2 &&
          Math.abs(z - world(site.z)) < (site.d * tile) / 2
        )
          faces++
      }
      // The old shoreline grid used 512 triangles for each dry lot.
      assert.ok(faces > 0 && faces < 160 * site.cells.length, site.kind + ' on ' + seed)
    }
  }
  assert.equal(seen.size, 3)
})

test('Coit has a level stone footing and shared slopes on tight and open sites', () => {
  for (const seed of [1724578, 303, 14, 26, 3784569, 8147460]) {
    const track = course(seed)
    const patches = surfaces(track)
    const plan = landscape(track, patches, { id: 'sf' })
    const site = plan.sites.find((s) => s.kind === 'coit')
    const x = world(site.x),
      z = world(site.z)
    const peak = plan.rise(x, z)
    for (let i = 0; i < 40; i++) {
      const a = (2 * Math.PI * i) / 40
      const foot = plan.rise(x + 0.8 * Math.cos(a), z + 0.8 * Math.sin(a))
      assert.ok(Math.abs(peak - foot) < 1e-7)
    }
    const { vertices: v } = banks(track, patches, waterLevel - landHeight - 0.62, plan)
    const normals = new Set()
    let area = 0
    for (let i = 0; i < v.length; i += 9) {
      const u = (v[i] + v[i + 3] + v[i + 6]) / 3
      const w = (v[i + 2] + v[i + 5] + v[i + 8]) / 3
      if (Math.max(Math.abs(u - x), Math.abs(w - z)) > tile / 2) continue
      const [ax, , az, bx, , bz, cx, , cz] = v.slice(i, i + 9)
      area += ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) / 2
      const y = (v[i + 1] + v[i + 4] + v[i + 7]) / 3
      const ramp = plan.ramp(u, w)
      normals.add([ramp.gx.toFixed(7), ramp.gz.toFixed(7)].map(Number).join(','))
      assert.ok(Math.abs(y - lawnY - ramp.y) < 1e-7)
    }
    // An adjoining terrace at summit height shares the landing's normal.
    const edges = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    const slopes = edges.filter(
      ([dx, dz]) => plan.rise(x + (dx * tile) / 2, z + (dz * tile) / 2) < peak - 1e-7,
    )
    assert.equal(normals.size, 1 + slopes.length)
    if (seed === 26) assert.ok(area > tile * tile * 0.9 && area < tile * tile)
    else assert.ok(Math.abs(area - tile * tile) < 1e-6)
  }
})

test('the Painted Ladies follow an inclined grass surface with individual footings', () => {
  for (const [seed, id] of [
    [9720570, 'sf'],
    [2676309, 'sf'],
    [3, 'residential'],
  ]) {
    const track = course(seed),
      patches = surfaces(track)
    const plan = landscape(track, patches, { id })
    const row = plan.row ?? plan.sites.find((s) => s.kind === 'ladies')
    const { vertices } = banks(track, patches, waterLevel - landHeight - 0.62, plan)
    const ridge = (along) =>
      row.w >= row.d
        ? plan.rise(world(row.x) + along, world(row.z))
        : plan.rise(world(row.x), world(row.z) + along)
    assert.ok(Math.abs(ridge(2) - ridge(-2)) > 0.02)
    let samples = 0
    for (let i = 0; i < vertices.length; i += 3) {
      const dx = vertices[i] - world(row.x),
        dz = vertices[i + 2] - world(row.z)
      const [along, across] = row.w >= row.d ? [dx, dz] : [dz, dx]
      if (Math.abs(along) > (Math.max(row.w, row.d) * tile) / 2 - 0.66 || Math.abs(across) > 0.95)
        continue
      samples++
      assert.ok(Math.abs(vertices[i + 1] - lawnY - ridge(along)) < 1e-6)
    }
    assert.ok(samples > 0)
  }
})

test('towers stay on summits and the Painted Ladies climb from ground level', () => {
  for (const seed of [2676309, ...Array.from({ length: 500 }, (_, i) => i)]) {
    const track = course(seed)
    const { sites, rise } = landscape(track, surfaces(track), { id: 'sf' })
    for (const s of sites) {
      if (district(s) !== 'hills' || s.kind === 'grove') continue
      const tower = s.kind === 'coit' || s.kind === 'sutro'
      const length = Math.max(s.w, s.d)
      const sample = (along, across) =>
        s.d > s.w
          ? rise(world(s.x) + across, world(s.z) + along)
          : rise(world(s.x) + along, world(s.z) + across)
      const width = (length * tile - 1.32) / (2 * length)
      const uphill = tower ? 0 : Math.sign(sample(width, 0) - sample(-width, 0))
      const footings = []
      for (let i = 0; i < (tower ? 1 : 2 * length); i++) {
        const along = tower ? 0 : (i + 0.5 - length) * width
        const peak = sample(along, 0)
        if (!tower)
          footings.push(Math.max(sample(along - width / 2, 0), sample(along + width / 2, 0)))
        for (const side of [-1, 1]) {
          if (s.kind === 'sutro' || uphill * along > 0)
            assert.ok(
              peak > sample(along, (side * tile) / 2) + 0.14 * 0.7,
              'edge of hill on seed ' + seed,
            )
          for (let j = 1; j <= 8; j++) {
            assert.ok(sample(along, (side * tile * j) / 16) <= peak + 1e-6)
          }
          if (s.kind === 'coit') assert.ok(peak + 1e-6 >= sample((side * tile) / 2, 0))
          if (s.kind === 'sutro') assert.ok(peak > sample((side * tile) / 2, 0))
        }
      }
      if (tower) continue
      if (footings[0] > footings.at(-1)) footings.reverse()
      assert.ok(footings[0] < 0.09 * 0.7)
      assert.ok(footings.at(-1) - footings[0] >= 0.3 * 0.7)
      for (let i = 1; i < footings.length; i++) {
        const step = footings[i] - footings[i - 1]
        assert.ok(step > 0.03 * 0.7 && step < 0.28 * 0.7, 'step on seed ' + seed)
      }
    }
  }
})

test('downtown reserves the largest available two-lot-deep block in either direction', () => {
  for (const [w, d] of [
    [4, 2],
    [2, 4],
    [3, 2],
    [2, 3],
  ]) {
    const lots = Array.from({ length: w * d }, (_, i) => ({
      x: 4 + (i % w),
      z: 4 + Math.floor(i / w),
    }))
    const [site] = districts(lots, () => 0.5)
    assert.equal(site.kind, 'skyline')
    assert.deepEqual([site.w, site.d], [w, d])
  }
})

test('the Painted Ladies slope limit holds across the full street, including the ends', () => {
  for (const seed of [0, 1, 2, 5, 12, 21, 63, 123, 15907, 2676309, 9720570]) {
    const t = course(seed),
      patches = surfaces(t)
    const plan = landscape(t, patches, { id: 'sf' })
    const row = plan.sites.find((s) => s.kind === 'ladies')
    if (!row) continue
    const { vertices: v } = banks(t, patches, waterLevel - landHeight - 0.62, plan)
    for (let i = 0; i < v.length; i += 9) {
      const x = (v[i] + v[i + 3] + v[i + 6]) / 3,
        z = (v[i + 2] + v[i + 5] + v[i + 8]) / 3
      if (
        Math.abs(x - world(row.x)) > (row.w * tile) / 2 ||
        Math.abs(z - world(row.z)) > (row.d * tile) / 2
      )
        continue
      const ax = v[i + 3] - v[i],
        ay = v[i + 4] - v[i + 1],
        az = v[i + 5] - v[i + 2]
      const bx = v[i + 6] - v[i],
        by = v[i + 7] - v[i + 1],
        bz = v[i + 8] - v[i + 2]
      const slope = Math.hypot(ay * bz - by * az, ax * by - bx * ay) / Math.abs(ax * bz - bx * az)
      assert.ok(slope <= maxGrassSlope + 1e-6, 'slope on seed ' + seed)
    }
  }
})
