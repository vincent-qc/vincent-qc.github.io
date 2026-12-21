import test from 'node:test'
import assert from 'node:assert/strict'
import { course, world, paved, tile, boardWidth, size, lane, radius } from './env.mjs'
import {
  surfaces,
  asphalt,
  border,
  roadWidth,
  bridgeAsphalt,
  bridgeCut,
  bridgeRail,
  roadSections,
  halfSpan,
  carWidth,
} from './tiles.mjs'
import { bayCliffs, coast, rockRadius, rockY } from './coast.mjs'
import { banks, landHeight, lawnY } from './banks.mjs'
import { cellSize, courseWidth, waterLevel } from '../ski/env.mjs'

function onRoad(p, at, patches) {
  const index = (u) => Math.floor((u + boardWidth / 2) / tile)
  const c = at(index(p.x), index(p.z))
  if (!c) return false
  const x = p.x - world(c.x),
    z = p.z - world(c.z)
  const v = patches.get(c).road
  const inside = (i, j) =>
    (v[j] - v[i]) * (z - v[i + 2]) - (v[j + 2] - v[i + 2]) * (x - v[i]) <= 1e-8
  for (let i = 0; i < v.length; i += 9) {
    const area =
      (v[i + 3] - v[i]) * (v[i + 8] - v[i + 2]) - (v[i + 5] - v[i + 2]) * (v[i + 6] - v[i])
    if (area < -1e-10 && inside(i, i + 3) && inside(i + 3, i + 6) && inside(i + 6, i)) return true
  }
  return false
}

test('ski grid, one connected loop, three bridge cells and clear lanes across 500 seeds', () => {
  assert.equal(size, 8)
  assert.equal(tile, cellSize)
  assert.equal(boardWidth, courseWidth)
  const towerLots = new Set()
  const salesforceLots = new Set()
  const campusLots = new Set()
  const layouts = new Set(),
    directions = new Set(),
    turns = new Set()
  const diagonals = new Set()
  const bridges = new Map()
  const hairpins = new Map()
  for (let seed = 0; seed < 500; seed++) {
    const track = course(seed)
    const { cells, tiles, pose, length, bridge, start, spans, at, deck } = track
    layouts.add(JSON.stringify(tiles))
    assert.equal(cells.length, 64)
    assert.equal(tiles.length, cells.filter(paved).length)
    assert.equal(new Set(tiles).size, tiles.length)
    let adjacentArms = false
    for (const [i, p] of tiles.entries()) {
      const q = tiles.at(i - 1)
      assert.equal(Math.abs(p.x - q.x) + Math.abs(p.z - q.z), 1)
      const neighbors = [at(p.x + 1, p.z), at(p.x - 1, p.z), at(p.x, p.z + 1), at(p.x, p.z - 1)]
      const across = neighbors.filter(
        (c) => paved(c) && c !== q && c !== tiles[(i + 1) % tiles.length],
      )
      assert.ok(across.length <= 1)
      if (across.length) {
        adjacentArms = true
        assert.equal(p.kind, 'road')
        const other = across[0]
        const against = (a, b) => Math.cos(a.angle - b.angle + (b.turn * Math.PI) / 180) < -0.99
        assert.ok(against(p, other) || against(other, p))
      }
    }
    assert.deepEqual(
      cells.filter((c) => c.kind === 'bridge'),
      deck,
    )
    assert.equal(deck.length, 3)
    const row = deck[0].z
    assert.ok([1, 2, 4].includes(row))
    assert.deepEqual(
      deck.map((p) => [p.x, p.z]),
      [
        [6, row],
        [6, row + 1],
        [6, row + 2],
      ],
    )
    bridges.set(row, (bridges.get(row) ?? 0) + 1)
    // A tight U has two same-direction quarter turns one tile apart.
    const tightU = spans.some((s, i) => {
      const next = spans[i + 2]
      return (
        s.k &&
        next?.k === s.k &&
        Math.abs(next.start - spans[i + 1].start - (tile - 2 * radius)) < 1e-6 &&
        Math.abs(Math.cos(spans[i + 3].angle - s.angle) + 1) < 1e-6
      )
    })
    assert.equal(tightU, adjacentArms, 'hairpin geometry on seed ' + seed)
    if (tightU) hairpins.set(row, (hairpins.get(row) ?? 0) + 1)
    const bridgeZ = world(row + 1)
    for (const p of deck) {
      assert.equal(at(p.x + 1, p.z).kind, 'water')
      assert.equal(at(p.x - 1, p.z).kind, 'water')
    }
    for (const [i, p] of spans.entries()) {
      if (p.k) turns.add(Math.round(((spans[i + 1].start - p.start) * p.k * 180) / Math.PI))
      else directions.add((Math.round((p.angle * 4) / Math.PI) + 8) % 8)
      for (const offset of [lane, -lane]) {
        const a = pose(p.start - 1e-6, offset),
          b = pose(p.start + 1e-6, offset)
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.00001)
        assert.ok(Math.cos(a.a - b.a) > 0.99999)
      }
    }
    assert.ok(Math.abs(pose(start).x) < 1e-6)
    assert.equal(pose(start).k, 0)
    for (const z of [-1.5 * tile, -tile, 0, tile, 1.5 * tile]) {
      const p = pose(bridge + z)
      assert.ok(Math.hypot(p.x - world(deck[0].x), p.z - bridgeZ - z) < 1e-6)
      assert.equal(p.k, 0)
    }
    const patches = surfaces(track)
    const { fremont, salesforce, campus } = track.sites
    assert.ok(!('pyramid' in track.sites))
    const reserved = [fremont, salesforce, ...campus]
    assert.equal(new Set(reserved).size, 6)
    assert.ok(Math.abs(fremont.x - salesforce.x) >= 2)
    salesforceLots.add(salesforce.x + ',' + salesforce.z)
    campusLots.add(campus[0].x)
    towerLots.add(fremont.x + ',' + fremont.z)
    const [{ x, z }] = campus
    assert.deepEqual(campus, [at(x, z), at(x + 1, z), at(x, z + 1), at(x + 1, z + 1)])
    for (const lot of reserved) {
      assert.ok(lot.z < 2)
      assert.equal(lot.kind, 'grass')
      assert.equal(patches.get(lot).road.length, 0)
      assert.equal(patches.get(lot).edge.length, 0)
    }
    for (const patch of patches.values()) if (patch.diagonal) diagonals.add(patch.diagonal)
    for (let s = 0; s < length; s += 0.12) {
      const p = pose(s)
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) + border < boardWidth / 2)
      const width = roadWidth(track, s)
      const outside = width < asphalt ? width - 0.18 : lane + 0.45
      for (const offset of [-outside, 0, outside]) {
        assert.ok(
          onRoad(pose(s, offset), at, patches),
          'missing pavement on seed ' + seed + ' at ' + s,
        )
      }
    }
  }
  assert.ok(border < tile / 2 && asphalt > lane + 0.45)
  assert.deepEqual([...diagonals].sort(), ['full', 'half'])
  assert.equal(bridges.size, 3)
  for (const [row, total] of bridges) {
    assert.ok(total >= 140 && total <= 195)
    assert.ok(hairpins.get(row) > total * 0.25 && hairpins.get(row) < total * 0.55)
  }
  assert.equal(directions.size, 8)
  assert.deepEqual(
    [...turns].sort((a, b) => a - b),
    [-135, -90, -45, 45, 90, 135],
  )
  assert.ok(towerLots.size > 6)
  assert.ok(salesforceLots.size > 6)
  assert.ok(campusLots.size > 2)
  assert.deepEqual(course(9).sites, course(9).sites)
  assert.ok(layouts.size > 300)
  assert.deepEqual(course(9).tiles, course(9).tiles)
})

test('two car envelopes fit the tightest arc and the tower bases', () => {
  const w = 0.45,
    l = 0.72
  assert.ok(Math.hypot(radius - lane + w, l) < radius + lane - w)
  assert.ok(lane + w < tile / 2 - 0.3)
})

test('banks slope into the bay without gaps, support road edges and leave the bridge open', () => {
  const bottom = waterLevel - landHeight - 0.62
  for (const seed of [0, 9, 4662936, 3015586, 674013]) {
    const track = course(seed),
      patches = surfaces(track)
    const { vertices, rim, shore } = banks(track, patches, bottom)
    const height = new Map()
    const key = (x, z) => x.toFixed(6) + ',' + z.toFixed(6)
    const center = track.pose(track.bridge)
    const faces = bayCliffs(shore, bottom)
    const points = faces.flatMap(([a, b, c]) => [a, b, c])
    const shell = new Set(points.map(([x, y, z]) => key(x, z) + ',' + y))
    assert.ok(points.some((p) => p[1] === bottom))
    assert.ok(points.some((p) => p[1] < lawnY && p[1] > waterLevel - landHeight))
    assert.equal(shore[0][0], boardWidth / 2)
    assert.equal(shore.at(-1)[0], boardWidth / 2)
    assert.ok(Math.abs(shore.at(-1)[2] - shore[0][2] - 3 * tile) < 1e-6)
    // Every section meets a level grass edge and submerges within half
    // a world unit of it, including the diagonal cuts at tight corners.
    for (const [x, y, z] of points) {
      assert.ok(y >= bottom && y <= lawnY)
      if (y === bottom) assert.ok(shore.some(([u, , v]) => Math.hypot(u - x, v - z) < 0.5))
      if (Math.abs(z - center.z) < 0.4 && x >= center.x - tile)
        assert.ok(y < waterLevel - landHeight)
    }
    for (let i = 1; i < shore.length; i++)
      assert.ok(faces.some(([a, b]) => a === shore[i - 1] && b === shore[i]))
    for (let i = 0; i < vertices.length; i += 3) {
      const x = vertices[i],
        y = vertices[i + 1],
        z = vertices[i + 2]
      const id = key(x, z)
      if (height.has(id)) assert.equal(y, height.get(id))
      height.set(id, y)
      assert.ok(y >= bottom && y <= lawnY)
      assert.equal(y, lawnY)
      if (Math.abs(z - center.z) < 0.4 && x >= center.x - tile)
        assert.ok(y < waterLevel - landHeight)
      const cell = track.at(
        Math.floor((x + boardWidth / 2) / tile),
        Math.floor((z + boardWidth / 2) / tile),
      )
      if (cell && cell.kind !== 'bridge' && onRoad({ x, z }, track.at, patches))
        assert.equal(y, lawnY)
    }
    for (const [x, , z] of shore) assert.equal(height.get(key(x, z)), lawnY)
    for (const [x, y, z] of rim) {
      assert.ok(Math.abs(Math.max(Math.abs(x), Math.abs(z)) - boardWidth / 2) < 1e-6)
      if (y === lawnY) assert.equal(y, height.get(key(x, z)))
      else if (y > bottom) assert.ok(shell.has(key(x, z) + ',' + y))
    }
  }
})

test('cliffs join the island and leave the water channel open in all three bridge positions', () => {
  const bottom = waterLevel - landHeight - 0.62
  const openings = new Set()
  for (const seed of [0, 10, 21]) {
    const track = course(seed)
    const center = track.pose(track.bridge)
    openings.add(center.z)
    const { rim } = banks(track, surfaces(track), bottom)
    const { cap, faces } = coast(rim, bottom)
    const points = new Set()
    function check([x, y, z]) {
      assert.ok(Number.isFinite(x + y + z))
      if (y === rockY) assert.ok(Math.abs(Math.max(Math.abs(x), Math.abs(z)) - rockRadius) < 1e-6)
      if (x >= boardWidth / 2 && Math.abs(z - center.z) < tile)
        assert.ok(y < waterLevel - landHeight)
      points.add([x, y, z].join())
    }
    for (let i = 0; i < cap.length; i += 3) {
      const [x, y, z] = cap.slice(i, i + 3)
      check([x, y, z])
      assert.equal(y, lawnY, 'the lawn must end before the bank drops into the channel')
      // The cap extends radially. Project back to the square to compare
      // every outer vertex to its original lawn or channel bank height.
      const scale = boardWidth / 2 / Math.max(Math.abs(x), Math.abs(z))
      const bank = rim.find(([u, , v]) => Math.hypot(u - x * scale, v - z * scale) < 1e-6)
      assert.equal(y, bank[1])
    }
    for (const [a, b, c] of faces) [a, b, c].forEach(check)
    for (const p of rim) if (p[1] > bottom) assert.ok(points.has(p.join()))
  }
  assert.equal(openings.size, 3)
})

test('the cliff underside has a downward point at each tile and shared corner', () => {
  const bottom = waterLevel - landHeight - 0.62
  const track = course(9)
  const { rim } = banks(track, surfaces(track), bottom)
  const { faces } = coast(rim, bottom)
  const lower = faces.flatMap(([a, b, c]) => [a, b, c]).filter((p) => p[1] < rockY)
  for (let i = 0; i < 8 * size; i++) {
    const [x, , z] = rim[(i * rim.length) / (8 * size)]
    const p = lower.find(([u, , v]) => Math.abs(x * v - z * u) < 1e-6 && x * u + z * v > 0)
    assert.ok(p)
    assert.equal(p[1] < rockY - 1, i % 2 === 0)
  }
})

test('bridge approaches clip straight roads and stay flush outside immediate turns', () => {
  assert.ok(bridgeAsphalt > carWidth && bridgeAsphalt < asphalt)
  assert.ok(bridgeCut < tile * 0.15)
  const approaches = new Set()
  for (const seed of [0, 1, 5, 6, 11, 21, 63, 15907]) {
    const t = course(seed)
    const patches = surfaces(t)
    const deck = t.pose(t.bridge)
    const sections = [...roadSections(t)]
    for (const dir of [-1, 1]) {
      const edge = t.bridge + dir * halfSpan
      const turn = t.pose(edge + dir * bridgeCut).k
      approaches.add(Math.sign(turn))
      const z = deck.z + dir * halfSpan
      assert.ok(Math.abs(roadWidth(t, edge) - bridgeAsphalt) < 1e-7)
      if (!turn) assert.equal(roadWidth(t, edge + dir * tile * 0.15), asphalt)
      for (const side of [-1, 1]) {
        const point = (run, width) => ({ x: deck.x + side * width, z: z + dir * run })
        const inside = turn * side < 0
        if (turn && !inside) {
          for (const run of [0, bridgeCut, tile * 0.25, tile * 0.5]) {
            assert.ok(onRoad(point(run, bridgeAsphalt - 0.01), t.at, patches))
            assert.ok(!onRoad(point(run, bridgeAsphalt + 0.01), t.at, patches))
          }
          for (const { a } of sections) {
            const [u, v] = a(-side * border)
            const run = dir * (v - z)
            if (run >= -1e-6 && run <= tile * 0.55 && Math.abs(u - deck.x) < tile / 2)
              assert.ok(Math.abs(u - deck.x - side * bridgeRail) < 1e-6)
          }
          continue
        }
        const cut = inside ? tile / 2 - asphalt : bridgeCut
        for (const f of [0, 0.4, 0.8]) {
          const run = cut * f
          assert.ok(onRoad(point(run, bridgeAsphalt + run - 0.01), t.at, patches))
          assert.ok(!onRoad(point(run, bridgeAsphalt + run + 0.01), t.at, patches))
        }
        if (inside) {
          // The inside bevel joins the cross street without a notch.
          for (const w of [asphalt, tile / 2, tile * 0.6]) {
            assert.ok(onRoad(point(cut + 0.01, w), t.at, patches))
            assert.ok(!onRoad(point(cut - 0.01, w), t.at, patches))
          }
        } else {
          for (const run of [bridgeCut, tile * 0.25]) {
            assert.ok(onRoad(point(run, asphalt - 0.01), t.at, patches))
            assert.ok(!onRoad(point(run, asphalt + 0.01), t.at, patches))
          }
        }
        assert.ok(
          sections.some(({ a }) => {
            const [u, v] = a(-side * border)
            return Math.hypot(u - deck.x - side * bridgeRail, v - z) < 1e-7
          }),
        )
      }
    }
  }
  assert.deepEqual(approaches, new Set([-1, 0, 1]))
})
