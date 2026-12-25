import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  spawn,
  exitAxis,
  railWidth,
  move,
  layouts,
  route,
  level,
  visibility,
  radius,
} from './layout.mjs'
function walk(p, x, z) {
  for (let i = 0; i < 1000 && Math.hypot(x - p.x, z - p.z) > 0.001; i++) {
    const k = Math.min(1, 0.04 / Math.hypot(x - p.x, z - p.z))
    move(p, (x - p.x) * k, (z - p.z) * k)
  }
  assert.ok(Math.hypot(x - p.x, z - p.z) < 0.001, JSON.stringify(p))
}
test('Cut, stairs, bridge, hollow Gates, Mall, underpass', () => {
  for (const map of layouts) {
    const p = spawn(map)
    for (const [i, point] of map.route.entries()) {
      walk(p, ...point)
      assert.equal(p.y, i === 0 ? level : 0)
    }
  }
})
import { line, flights, half, solids, deck, canopy } from './layout.mjs'
import { tile } from '../race-themes/grid.mjs'
test('each stair is half a tile wide with a 45 degree pitch', () => {
  assert.equal(flights.length, 2)
  for (const flight of flights) {
    const north = flight.at(-1).z === deck.Z
    let height = 0
    for (const step of flight) {
      const width = north ? step.X - step.x : step.Z - step.z
      const run = north ? step.Z - step.z : step.X - step.x
      assert.ok(Math.abs(width - tile / 2) < 1e-8)
      assert.ok(Math.abs(run - (step.top - height)) < 1e-8)
      height = step.top
    }
    assert.equal(height, level)
    const foot = flight[0]
    const run = north ? foot.Z - deck.Z : line(5) - foot.x
    assert.ok(Math.abs(run - level) < 1e-8)
    assert.ok(
      Math.abs(
        north
          ? foot.x + foot.X - deck.x - deck.X
          : foot.z + foot.Z - 2 * line(2.5),
      ) < 1e-8,
    )
  }
})
test('Gates glass ends flush with both sides of the centered stair', () => {
  for (const map of layouts) {
    const landing = map.flights[1].at(-1)
    const guards = map.solids.filter(
      (b) =>
        b.kind === 'glass' && b.x === landing.X && b.Z - b.z > railWidth + 1e-8,
    )
    assert.equal(guards.length, 2)
    assert.equal(guards[0].Z, landing.z)
    assert.equal(guards[1].z, landing.Z)
  }
})
function follow(p, points) {
  for (const [i, j] of points) walk(p, line(i), line(j))
}
test('the vertical Fence blocks movement and sight', () => {
  const p = { x: line(4.5), z: line(4.25), y: 0 }
  const f = solids.find((b) => b.kind === 'fence')
  for (const map of layouts) {
    const bar = map.solids.find((b) => b.kind === 'fence')
    const center = line(map.fenceUp ? 3 : 4)
    assert.ok(Math.abs((bar.z + bar.Z) / 2 - center) < 1e-8)
    assert.ok(Math.abs(bar.Z - bar.z - 1.85 * tile) < 1e-8)
    assert.ok(Math.abs(bar.X - bar.x - 0.64) < 1e-8)
  }
  assert.ok(
    visibility(p, -Math.PI / 2).every(
      ([x, , z]) => z < f.z || z > f.Z || x >= f.X - 0.001,
    ),
  )
  for (let i = 0; i < 150; i++) move(p, -0.04, 0)
  assert.ok(p.x >= f.X + radius && p.x < f.X + radius + 0.05)
})
test('Purnell wings and bridge swap pillar gaps while the Gates stair stays fixed', () => {
  for (const { bridgeRight, deck, solids, flights: stairs } of layouts) {
    const gap = bridgeRight ? 6.5 : 5.5
    assert.equal(stairs[1], flights[1])
    assert.deepEqual([stairs[0][0].x, stairs[0][0].X], [deck.x, deck.X])
    assert.deepEqual(
      [deck.x, deck.X, deck.z, deck.Z],
      [line(gap), line(gap + 0.5), line(3), line(4)],
    )
    assert.deepEqual(
      [canopy.x, canopy.X, canopy.z, canopy.Z],
      [line(5), line(7.5), line(5), line(6)],
    )
    const wings = solids.filter((b) => b.kind === 'wall' && b.z === line(4))
    const [left, right] = solids.filter((b) => b.kind === 'parapet')
    assert.equal(left.X, wings[0].X)
    assert.equal(right.x, wings[1].x)
    for (const b of solids.filter(
      (b) => b.kind === 'glass' || b.kind === 'parapet',
    ))
      assert.ok(Math.abs(Math.min(b.X - b.x, b.Z - b.z) - railWidth) < 1e-8)
    assert.deepEqual(
      wings.map((b) => [b.x, b.X, b.Z]),
      [
        [line(5), line(gap), line(5)],
        [line(gap + 0.5), line(7.5), line(5)],
      ],
    )
  }
})
test('the alleys behind Gates, Hamerschlag and CFA connect via the Mall', () => {
  const p = spawn()
  follow(p, [
    [4.75, 6.65],
    [4.75, 3.5],
    [7.75, 3.5],
    [7.75, 0.25],
    [0.25, 0.25],
    [0.25, 3.25],
    [1.75, 3.25],
    [1.75, 2.75],
    [3.75, 2.75],
    [3.75, 0.25],
  ])
  follow(p, [
    [4.5, 0.25],
    [4.5, 1.25],
    [3.75, 1.25],
    [3.75, 2.75],
    [1.75, 2.75],
    [1.75, 5.725],
    [0.25, 5.725],
    [0.25, 7.75],
    [7.75, 7.75],
  ])
  for (let i = 0; i < 80; i++) move(p, 0.04, 0)
  assert.ok(p.x <= half - radius && p.x > half - radius - 0.05)
})
test('Purnell walkway runs past the three columns and both gaps are open', () => {
  const p = spawn()
  follow(p, [
    [5.75, 5.36],
    [4.75, 5.36],
    [7.75, 5.36],
    [6.75, 5.36],
    [6.75, 6.5],
  ])
  assert.equal(p.y, 0)
  assert.equal(solids.filter((b) => b.kind === 'pillar').length, 3)
  follow(p, [[6.25, 6.5]])
  for (let i = 0; i < 80; i++) move(p, 0, -0.04)
  assert.ok(p.z >= line(6) + radius)
})
test('bridge has distinct surfaces and the route works in reverse', () => {
  const p = spawn()
  follow(p, [
    [5.75, 5.35],
    [5.75, 3.5],
  ])
  assert.equal(p.y, level)
  for (const i of [0, 1, 0]) walk(p, ...route[i])
  follow(p, [
    [5.75, 6.65],
    [4.75, 6.65],
    [4.75, 3.5],
    [5.75, 3.5],
  ])
  assert.equal(p.y, -tile / 2)
})
test('Gates corner is walkable and glass stops movement while allowing sight', () => {
  const p = spawn()
  follow(p, [
    [5.75, 5.35],
    [5.75, 2.75],
    [6.85, 2.75],
    [5.25, 2.75],
  ])
  assert.equal(p.y, level)
  assert.ok(
    visibility(p, -Math.PI / 4).some(([x, , z]) => x < line(5) && z > line(3)),
  )
  for (let i = 0; i < 80; i++) move(p, -0.04, 0.04)
  assert.ok(p.x >= line(5) + railWidth + radius && p.x < line(5) + 0.5)
  assert.ok(p.z <= line(3) - railWidth - radius && p.z > line(3) - 0.5)
  follow(p, [
    [5.25, exitAxis],
    [3.5, exitAxis],
  ])
  assert.equal(p.y, 0)
})
test('the right balcony glass allows sight as far as Purnell', () => {
  const p = spawn()
  follow(p, [
    [5.75, 5.35],
    [5.75, 2.75],
    [6.85, 2.75],
  ])
  assert.equal(p.y, level)
  assert.ok(Math.abs(visibility(p, 0)[(rayCount - 1) / 2][2] - line(4)) < 1e-8)
  for (let i = 0; i < 80; i++) move(p, 0.04, 0.04)
  assert.ok(p.x <= line(7) - radius && p.x > line(7) - 0.5)
  assert.ok(p.z <= line(3) - railWidth - radius && p.z > line(3) - 0.5)
})
test('Gates has a two-tile square balcony bounded by the L on the back and right', () => {
  const p = { x: line(6), z: line(2), y: level }
  follow(p, [
    [6.75, 1.25],
    [5.25, 1.25],
    [6.75, 1.25],
  ])
  for (let i = 0; i < 60; i++) move(p, 0.04, -0.04)
  assert.ok(Math.abs(p.z - line(1) - radius) < 0.041)
  assert.ok(Math.abs(line(7) - p.x - radius) < 0.041)
  assert.ok(
    visibility(p, Math.PI * 0.75).every(
      ([x, , z]) =>
        (x <= line(7) + 1e-6 || z > line(3)) &&
        (z >= line(1) - 1e-6 || x < line(5)),
    ),
  )
})
test('the complete board and border share the square 8 by 8 grid', () => {
  const edges = solids.filter((b) => b.kind === 'border')
  for (const [lo, hi] of [
    ['x', 'X'],
    ['z', 'Z'],
  ]) {
    assert.equal(Math.max(...edges.map((b) => b[hi])), 4 * tile + 0.32)
    assert.equal(Math.min(...edges.map((b) => b[lo])), -4 * tile - 0.32)
  }
})
test('the west side stays open between Hamerschlag and CFA', () => {
  const p = { x: line(0.25), z: line(2.75), y: 0 }
  follow(p, [
    [0.25, 5.75],
    [0.25, 7.75],
  ])
})
test('Purnell pillars start on tile edges and the right alley is open', () => {
  const pillars = solids.filter((b) => b.kind === 'pillar')
  assert.deepEqual(
    pillars.map((b) => b.x),
    [5, 6, 7].map(line),
  )
  follow(spawn(), [
    [7.75, 6.65],
    [7.75, 3.5],
  ])
})

test('Hamerschlag and both approaches are level with the Mall', () => {
  const hall = solids.filter((b) => b.kind === 'wall' && b.x < 0 && b.z < 0)
  assert.equal(hall.length, 2)
  assert.ok(hall.every((b) => b.bottom === 0))
  const p = { x: line(4), z: line(2.25), y: 0 }
  for (const j of [2.25, 2.75, 3.5]) {
    walk(p, line(2.75), line(j))
    assert.equal(p.y, 0)
  }
})
import { trees } from './layout.mjs'
test('swapping the halls mirrors their walls and keeps the tree alley open', () => {
  for (const map of layouts) {
    const halls = map.solids.filter((b) => b.kind === 'wall' && b.x < 0)
    assert.equal(halls.filter((b) => b.z < 0).length, map.hallsSwapped ? 1 : 2)
    for (const [i, tree] of map.trees.entries()) {
      const shift = map.hallsSwapped ? tile / 4 : 0
      assert.equal(tree.z, trees[i].z + shift)
      assert.equal(tree.x, trees[i].x)
    }
    const p = { ...spawn(map), x: line(0.25), z: line(1.5) }
    walk(p, line(0.25), line(6.5))
    walk(p, line(0.25), line(1.5))
  }
})
test('Flagstaff Hill has three solid trees that occlude sight', () => {
  assert.equal(trees.length, 3)
  assert.deepEqual(
    trees.map((t) => t.z),
    [2.5, 3.875, 5.25].map(line),
  )
  assert.ok(trees.every((t) => Math.abs(t.x - t.radius - line(0.5)) < 1e-8))
  for (const t of trees) {
    const p = { x: t.x + tile, y: 0, z: t.z }
    assert.ok(
      visibility(p, -Math.PI / 2).some(
        ([x, , z]) =>
          Math.abs(x - t.x - t.crownRadius) < 1e-6 && Math.abs(z - t.z) < 1e-6,
      ),
    )
    for (let i = 0; i < 100; i++) move(p, -0.04, 0)
    assert.ok(Math.abs(p.x - t.x - t.radius - radius) < 0.04)
  }
})

import { rayCount, seekerRange, eye } from './layout.mjs'
test('seeker vision turns with the dragon and stays within three tiles on both levels', () => {
  for (const p of [spawn(), { x: line(5.75), z: line(3.5), y: level }]) {
    for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.7]) {
      const points = visibility(p, heading)
      assert.equal(points.length, rayCount)
      for (const [x, y, z] of points) {
        const dx = x - p.x,
          dz = z - p.z
        const distance = Math.hypot(dx, dz)
        assert.equal(y, p.y + eye)
        assert.ok(distance > 0 && distance <= 3 * tile + 1e-8)
        const forward = dx * Math.sin(heading) + dz * Math.cos(heading)
        assert.ok(forward >= distance * 0.5 - 1e-8)
      }
    }
  }
  const p = { ...spawn(), x: line(6.5) }
  const east = visibility(p, Math.PI / 2)
  assert.ok(
    Math.abs(east[0][2] - p.z + (east[0][0] - p.x) * Math.sqrt(3)) < 1e-8,
  )
  const west = visibility(p, -Math.PI / 2)
  assert.equal(west[(rayCount - 1) / 2][0], p.x - seekerRange)
})

test('Pausch parapets block both sides only on the upper deck and leave its ends open', () => {
  const p = { x: line(5.75), z: line(3.5), y: level }
  const middle = (rayCount - 1) / 2
  for (const side of [-1, 1]) {
    const heading = (side * Math.PI) / 2
    const [x] = visibility(p, heading)[middle]
    assert.ok(Math.abs(x - (side < 0 ? deck.x : deck.X)) < 1e-8)
    const [below] = visibility({ ...p, y: 0 }, heading)[middle]
    assert.ok((below - p.x) * side > tile)
    const walker = { ...p }
    for (let i = 0; i < 50; i++) move(walker, side * 0.04, 0)
    assert.ok(Math.abs(walker.x - x) >= radius - 1e-8)
  }
  assert.ok(visibility(p, Math.PI)[middle][2] < deck.z)
  assert.ok(visibility(p, 0)[middle][2] > deck.Z)
})

import { observe } from './layout.mjs'
test('the hider fan spans exactly the forward semicircle at any heading', () => {
  const p = spawn()
  for (const heading of [0, 0.74, Math.PI, -Math.PI / 2]) {
    const rays = visibility(p, heading, 'hider')
    assert.equal(rays.length, rayCount)
    for (const [i, [x, , z]] of rays.entries()) {
      const dx = x - p.x,
        dz = z - p.z
      const angle = heading + Math.PI * (0.5 - i / (rayCount - 1))
      const d = Math.hypot(dx, dz)
      assert.ok(Math.abs(dx / d - Math.sin(angle)) < 1e-8)
      assert.ok(Math.abs(dz / d - Math.cos(angle)) < 1e-8)
    }
  }
})

test('hiders spot distant seekers only within the forward arc and through clear lanes', () => {
  const p = { x: line(4), y: 0, z: line(7) }
  const other = { x: line(4), y: 0, z: line(1) }
  const front = observe(p, Math.PI, 'hider', [other])
  const mid = (rayCount - 1) / 2
  assert.equal(front.opponentHits[mid], 1)
  assert.ok(front.distances[mid] > seekerRange)
  assert.ok(!('hiderPositions' in front))
  assert.ok(!observe(p, 0, 'hider', [other]).opponentHits.some(Boolean))
  p.x = other.x = line(3.5)
  assert.ok(!observe(p, Math.PI, 'hider', [other]).opponentHits.some(Boolean))
  const onDeck = { x: line(5.75), y: level, z: line(3.5) }
  assert.ok(
    Math.abs(visibility(onDeck, -Math.PI / 2, 'hider')[mid][0] - deck.x) < 1e-8,
  )
})
test('seekers have only local opponent hits, including range, direction and cover', () => {
  const s = { x: 0, z: 0, y: 0 }
  const clear = observe(s, 0, 'seeker')
  assert.deepEqual(Object.keys(clear), [
    'distances',
    'opponentHits',
    'sleeperProximity',
  ])
  for (const other of [
    { x: 0, z: -tile, y: 0 },
    { x: 0, z: 3.5 * tile, y: 0 },
    { x: tile, z: 0, y: 0 },
  ])
    assert.deepEqual(observe(s, 0, 'seeker', [other]), clear)
  const west = -Math.PI / 2
  assert.deepEqual(
    observe(s, west, 'seeker', [{ x: -tile, z: 0, y: 0 }]),
    observe(s, west, 'seeker'),
  )
  const target = { x: 0, z: tile, y: 0 }
  const middle = (rayCount - 1) / 2
  assert.equal(observe(s, 0, 'seeker', [target]).opponentHits[middle], 1)
  target.caught = true
  const sleeping = observe(s, 0, 'seeker', [target])
  assert.equal(sleeping.opponentHits[middle], 0)
  assert.ok(sleeping.distances[middle] < tile)
  assert.ok(sleeping.sleeperProximity[1] > 0)
  for (const dir of [-1, 1]) {
    target.x = dir * 0.33 * tile
    target.z = 0.4 * tile
    const sectors = observe(s, 0, 'seeker', [target]).sleeperProximity
    assert.deepEqual(Array.from(sectors, Boolean), [dir > 0, false, dir < 0])
  }
})

const sightPoint = (x, z, y = 0) => ({ x: line(x), z: line(z), y })
function spots(a, b, role) {
  const heading = Math.atan2(b.x - a.x, b.z - a.z)
  return observe(a, heading, role, [b]).opponentHits.some(Boolean)
}

test('both roles see up and down each stair through every tread and across the landing', () => {
  const lanes = [
    [sightPoint(5.75, 5.35), sightPoint(5.75, 2.65, level)],
    [sightPoint(3.75, exitAxis), sightPoint(5.5, exitAxis, level)],
  ]
  for (const [i, flight] of flights.entries()) {
    const [low, high] = lanes[i]
    const points = [
      low,
      ...flight.map((b) => ({
        x: (b.x + b.X) / 2,
        y: b.top,
        z: (b.z + b.Z) / 2,
      })),
      high,
    ]
    for (const role of ['hider', 'seeker']) {
      for (const a of points)
        for (const b of points) {
          if (a === b) continue
          assert.ok(
            spots(a, b, role),
            role + ' on flight ' + i + ' from height ' + a.y + ' to ' + b.y,
          )
        }
    }
  }
})

test('all balcony panes allow cross-floor sightings in both directions', () => {
  for (const [above, below] of [
    [sightPoint(5.4, 1.5, level), sightPoint(4, 1.5)],
    [sightPoint(5.3, 2.85, level), sightPoint(4.1, 2.85)],
    [sightPoint(5.25, 2.65, level), sightPoint(5.25, 3.6)],
    [sightPoint(6.6, 2.5, level), sightPoint(6.6, 3.5)],
  ])
    for (const role of ['hider', 'seeker']) {
      assert.ok(spots(above, below, role))
      assert.ok(spots(below, above, role))
    }
})

test('sight through glass stops at the first opaque building in either direction', () => {
  const middle = (rayCount - 1) / 2
  for (const role of ['hider', 'seeker']) {
    const south = sightPoint(6.6, 2.5, level)
    const west = sightPoint(5.5, 1.2, level)
    const [, , z] = visibility(south, 0, role)[middle]
    const [x] = visibility(west, -Math.PI / 2, role)[middle]
    assert.ok(Math.abs(z - line(4)) < 1e-8) // Purnell
    assert.ok(Math.abs(x - line(3)) < 1e-8) // Hamerschlag
    const behind = sightPoint(6.6, 5.3)
    assert.ok(!spots(south, behind, role))
    assert.ok(!spots(behind, south, role))
  }
})

test('Pausch rails still block cross-floor sightings above the underpass', () => {
  const above = sightPoint(5.75, 3.5, level)
  const below = sightPoint(4.5, 3.5)
  for (const role of ['hider', 'seeker']) {
    assert.ok(!spots(above, below, role))
    assert.ok(!spots(below, above, role))
  }
  assert.ok(spots(sightPoint(4.5, 3.5), sightPoint(6.5, 3.5), 'seeker'))
})

test('elevation never bypasses the fence, buildings or trees, or extends role range', () => {
  for (const y of [0, ...flights[1].map((step) => step.top)]) {
    for (const [a, b] of [
      [sightPoint(4.75, exitAxis, y), sightPoint(3, 3.95)],
      [sightPoint(5.75, 4.25, y), sightPoint(7.75, 4.25)],
      [sightPoint(4.75, exitAxis, y), sightPoint(0.2, 2.55)],
    ])
      assert.ok(!spots(a, b, 'hider'))
  }
  const top = sightPoint(6.5, 2.25, level),
    far = sightPoint(2.5, 2.25)
  assert.ok(spots(top, far, 'hider'))
  assert.ok(spots(far, top, 'hider'))
  assert.ok(!spots(top, far, 'seeker'))
  assert.ok(!spots(far, top, 'seeker'))
})

test('Pausch corridor slopes down and back up between the two building faces', () => {
  const p = { x: line(4.75), z: line(3.5), y: 0 }
  const samples = [
    [5, 0],
    [5.25, -0.25],
    [5.5, -0.5],
    [5.75, -0.5],
    [6, -0.5],
    [6.5, -0.5],
    [7, -0.5],
    [7.25, -0.25],
    [7.5, 0],
    [7.75, 0],
  ]
  for (const [i, y] of [...samples, ...samples.slice(0, -1).reverse()]) {
    walk(p, line(i), line(3.5))
    assert.ok(Math.abs(p.y - y * tile) < 1e-6)
  }
})

test('Gates, the back of the Purnell staircase and both wings retain the cut', () => {
  for (const x of [5.32, 5.75, 6.5, 7.18]) {
    for (const sign of [-1, 1]) {
      const p = { x: line(4.75), z: line(3.5), y: 0 }
      walk(p, line(x), line(3.5))
      const y = p.y
      for (let i = 0; i < 100; i++) move(p, 0, 0.04 * sign)
      const gap = sign > 0 ? line(4) - p.z : p.z - line(3)
      assert.ok(gap >= radius && gap < radius + 0.041)
      assert.equal(p.y, y)
    }
  }
})
