import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { random } from '../ski/env.mjs'
import { dragonHeight, sizeRatio } from './bodies.mjs'
import { tile } from '../race-themes/grid.mjs'
import {
  half,
  groundHeight,
  visibility,
  line,
  level,
  flights,
  move,
  radius,
  trees,
  cornerTreeSites,
  rollCornerTrees,
  solids,
  layoutFor,
  layoutIndex,
  layouts,
} from './layout.mjs'
import {
  advance,
  allyOffset,
  coinOffset,
  coinSites,
  coinSitesFor,
  tileDistance,
  pathOffset,
  memoryOffset,
  opponentOffset,
  opponentSize,
  canTag,
  decision,
  drive,
  match,
  seconds,
  sensors,
  speedFor,
  tagRadius,
  frames,
  turnRate,
  nextYawRate,
  turnToward,
} from './game.mjs'
import { stairPose } from './stairs.mjs'
import { action, actor } from './policy.mjs'
import { mapPreview, surface } from './navigation.mjs'
import { selfPlay } from './selfplay.mjs'
const policy = JSON.parse(readFileSync(new URL('./ppo.json', import.meta.url)))
const pos = (x, z, y = 0) => ({ x, z, y, heading: 0 })
const idle = [
  [0, 0],
  [0, 0],
  [0, 0],
]

test('tag requires range, facing and a clear line across the same space', () => {
  const s = pos(0, 0)
  assert.equal(tagRadius, 0.75 * tile)
  assert.ok(canTag(s, pos(0, tagRadius)))
  assert.ok(!canTag(s, pos(0, tagRadius + 0.01)))
  assert.ok(!canTag(s, pos(0, -1)))
  assert.ok(!canTag(s, pos(1, 0)))
  assert.ok(canTag(s, pos(1, 0.6)))
  assert.ok(!canTag(s, pos(1, 0.5)))
  const west = { ...pos(line(3.5) - 0.9, line(3.5)), heading: Math.PI / 2 }
  assert.ok(!canTag(west, pos(west.x + 1.8, 0)))
  const t = trees[1]
  assert.ok(!canTag(pos(t.x, t.z - 1.1), pos(t.x, t.z + 1.1)))
  assert.ok(
    !canTag(
      pos(line(5.75), line(3.5)),
      pos(line(5.75), line(3.5) + 0.1, level),
    ),
  )
})
test('two hiders share the map and a second tag ends the game', () => {
  const g = match(random(9))
  assert.deepEqual(
    g.players.map((p) => p.role),
    ['hider', 'hider', 'seeker'],
  )
  Object.assign(g.seeker, pos(0, 0))
  Object.assign(g.hiders[0], pos(0, 2.25))
  Object.assign(g.hiders[1], pos(0, -2.25))
  advance(g, idle)
  assert.equal(g.done, false)
  assert.deepEqual(
    g.hiders.map((h) => h.caught),
    [true, false],
  )
  advance(g, [
    [1, 0],
    [0, 0],
    [0, -1],
  ])
  assert.equal(g.hiders[0].x, 0)
  assert.ok(!g.done)
  for (let i = 0; i < 50 && !g.done; i++) advance(g, [null, [0, 0], [1, 0]])
  assert.ok(g.done)
  assert.equal(g.end, 'tagged')
  const end = g.time
  advance(g, idle)
  assert.equal(g.time, end)
})
test('both teams collide with sleeping dragons and can walk around them', () => {
  const sleeper = { ...pos(0, 0), caught: true }
  for (const role of ['hider', 'seeker']) {
    const p = { ...pos(0, -2.5), role }
    for (let i = 0; i < 40; i++) move(p, 0, 0.04, [sleeper])
    const gap = (0.68 + 0.36 + 0.44 + 0.5) * sizeRatio
    assert.ok(p.z <= -gap && p.z > -gap - 0.041)
    for (let i = 0; i < 38; i++) move(p, 0.04, 0, [sleeper])
    for (let i = 0; i < 85; i++) move(p, 0, 0.04, [sleeper])
    assert.ok(p.z > 1)
  }
})
test('acceleration, coasting and braking preserve speed between decisions', () => {
  for (const role of ['hider', 'seeker']) {
    const p = { ...pos(0, 0), speed: 0, yawRate: 0, heading: Math.PI / 4 }
    const step = (pedal) => drive(p, role, [0, pedal], seconds / frames)
    for (let i = 0; i < 5; i++) step(1)
    const max = speedFor(role)
    assert.ok(Math.abs(p.speed / max - 0.2) < 1e-8)
    for (let i = 5; i < 25; i++) step(1)
    assert.ok(Math.abs(p.speed - max) < 1e-8)
    assert.ok(Math.abs(Math.hypot(p.x, p.z) - max * 0.25) < 1e-8)
    const coasting = { ...p }
    for (let i = 0; i < 5; i++) {
      drive(coasting, role, [0, 0], seconds / frames)
      step(-1)
    }
    assert.ok(p.speed > 0 && p.speed < coasting.speed && coasting.speed < max)
    for (let i = 0; i < 15; i++) step(-1)
    assert.equal(p.speed, 0)
    const { x, z } = p
    step(-1)
    assert.deepEqual([p.x, p.z], [x, z])
  }
  assert.equal(speedFor('seeker'), speedFor('hider'))
  assert.equal(speedFor('hider'), 4)
})
test('local rays perceive a sleeper only when in sight', () => {
  for (const idx of [0, 2]) {
    const g = match(random(4))
    const observer = g.players[idx],
      sleeper = g.hiders[1]
    Object.assign(g.players[2 - idx], pos(0, -5))
    Object.assign(observer, pos(0, 0))
    Object.assign(sleeper, pos(0, 1.6), { caught: true })
    const x = sensors(g, observer, false)
    assert.ok(x[74] > 0 && x[16] > 0.5)
    assert.ok(!x.slice(33, 66).some(Boolean))
    observer.heading = Math.PI
    assert.ok(!sensors(g, observer, false).slice(73, 76).some(Boolean))
    Object.assign(observer, pos(line(3.5) - 1, line(3.5)), {
      heading: Math.PI / 2,
    })
    Object.assign(sleeper, pos(line(3.5) + 1, line(3.5)))
    assert.ok(!sensors(g, observer, false).slice(73, 76).some(Boolean))
  }
})
test('each hider knows teammate position, motion and sleep state behind it', () => {
  const g = match(random(25))
  for (const [i, p] of g.hiders.entries()) {
    const ally = g.hiders[1 - i]
    Object.assign(p, pos(0, 0))
    Object.assign(ally, pos(1, -3, level), { vx: 2, vz: -1, caught: false })
    const x = sensors(g, p)
    assert.ok(x[allyOffset] > 0 && x[allyOffset + 1] < 0)
    assert.deepEqual(
      [...x.slice(allyOffset + 2, allyOffset + 6)],
      [1, 0.5, -0.25, 0],
    )
    ally.caught = true
    assert.equal(sensors(g, p)[allyOffset + 5], 1)
    assert.ok(
      !sensors(g, g.seeker)
        .slice(coinOffset, allyOffset + 6)
        .some(Boolean),
    )
  }
})
test('global positions update independently of the walkability map', () => {
  const g = match(random(1))
  const [a, b] = g.hiders
  Object.assign(g.seeker, pos(0, 0))
  Object.assign(a, pos(0, -4))
  Object.assign(b, pos(line(6), line(2), level))
  const coords = (obs, i = 0) =>
    obs.slice(
      opponentOffset + i * opponentSize,
      opponentOffset + i * opponentSize + 3,
    )
  const expected = (p) => Float32Array.of(p.x / half, p.z / half, p.y / level)
  const first = sensors(g, g.seeker)
  assert.deepEqual(coords(first), expected(a))
  assert.deepEqual(coords(first, 1), expected(b))
  assert.ok(!sensors(g, g.seeker, false).slice(33, 66).some(Boolean))
  assert.ok(!first.slice(coinOffset).some(Boolean))
  a.z -= 1
  b.x -= 0.5
  const second = sensors(g, g.seeker)
  assert.deepEqual(
    second.slice(0, opponentOffset),
    first.slice(0, opponentOffset),
  )
  assert.notDeepEqual(coords(second), coords(first))
  assert.notDeepEqual(coords(second, 1), coords(first, 1))
  a.caught = true
  const asleep = sensors(g, g.seeker)
  assert.equal(asleep[opponentOffset + 5], 0)
  assert.equal(asleep[opponentOffset + opponentSize + 5], 1)
  assert.deepEqual(coords(asleep), expected(a))
  a.caught = false
  g.seeker.heading = Math.PI
  assert.ok(sensors(g, g.seeker, false).slice(33, 66).some(Boolean))
  for (const h of g.hiders) {
    h.heading = Math.PI
    const x = sensors(g, h)
    assert.deepEqual(coords(x), expected(g.seeker))
    assert.ok(!sensors(g, h, false).slice(33, 66).some(Boolean))
    assert.ok(!x.slice(opponentOffset + opponentSize, coinOffset).some(Boolean))
    g.seeker.x += 0.25
    const y = sensors(g, h)
    assert.deepEqual(coords(y), expected(g.seeker))
    assert.notDeepEqual(coords(y), coords(x))
    assert.deepEqual(x.slice(0, 66), y.slice(0, 66))
  }
})
test('a known opponent behind the Fence is still occluded and cannot be tagged', () => {
  const g = match(random(5))
  const h = g.hiders[0]
  Object.assign(g.seeker, pos(line(3.5) - 0.9, line(3.5)), {
    heading: Math.PI / 2,
  })
  Object.assign(h, pos(line(3.5) + 0.9, line(3.5)), { heading: -Math.PI / 2 })
  Object.assign(g.hiders[1], pos(-7, 0))
  for (const p of [h, g.seeker]) {
    const x = sensors(g, p)
    assert.equal(x[opponentOffset + 5], 1)
    assert.ok(x[opponentOffset + 4] > 0)
    assert.ok(!sensors(g, p, false).slice(33, 66).some(Boolean))
  }
  assert.equal(canTag(g.seeker, h), false)
})
test('both deployed policies respond to off-screen opponent movement', () => {
  const g = match(random(2))
  Object.assign(g.seeker, pos(0, 0))
  Object.assign(g.hiders[0], pos(0, -4), { heading: Math.PI })
  Object.assign(g.hiders[1], pos(0, -8), { heading: Math.PI })
  for (const p of g.players) {
    const net = policy.models[p.role]
    const opponents = p === g.seeker ? g.hiders : [g.seeker]
    for (const other of opponents) {
      const x = sensors(g, p)
      other.x += 1
      const y = sensors(g, p)
      assert.deepEqual(x.slice(0, opponentOffset), y.slice(0, opponentOffset))
      assert.notDeepEqual(actor(net, x), actor(net, y))
      other.x -= 1
    }
  }
})
test('ascending and descending use opposite pitches and a smooth incline on both staircases', () => {
  for (const [i, flight] of flights.entries()) {
    const step = flight[4]
    const p = pos((step.x + step.X) / 2, (step.z + step.Z) / 2, step.top)
    const up = i ? Math.PI / 2 : Math.PI
    assert.equal(stairPose(p, up).pitch, -Math.PI / 4)
    assert.equal(stairPose(p, up + Math.PI).pitch, Math.PI / 4)
    const y = stairPose(p, up).y
    if (i) p.x += 0.05
    else p.z -= 0.05
    assert.ok(Math.abs(stairPose(p, up).y - y - 0.05) < 1e-6)
  }
})
test('browser and PPO simulator agree on the same policy samples and game clock', () => {
  const rand = random(555),
    g = match(rand),
    demo = selfPlay(policy, 555)
  for (let i = 0; i < 40 && !g.done; i++) {
    decision(
      g,
      g.players.map((p) =>
        p.caught
          ? null
          : action(policy.models[p.role], sensors(g, p), rand, policy.std),
      ),
    )
    if (i % 2) demo.tick(seconds)
    else for (let j = 0; j < frames; j++) demo.tick(seconds / frames)
    assert.deepEqual(demo.game, g)
  }
})

const quadrant = (p) => Number(p.x >= 0) + 2 * Number(p.z >= 0)
const gate = coinSites.find((p) => p.y === level)
const sameSite = (a, b) => a.x === b.x && a.z === b.z && a.y === b.y

test('one seeker and two hiders start in different quadrants on clear tiles or Gates', () => {
  const seen = layouts.map(() => ({
    hider: new Set(),
    seeker: new Set(),
  }))
  const distribution = Array(layouts.length).fill(0)
  const counts = [0, 0, 0, 0]
  const rand = random(512)
  for (let k = 0; k < 10000; k++) {
    const g = match(rand)
    distribution[layoutIndex(g)]++
    assert.equal(g.players.length, 3)
    assert.equal(g.seekers.length, 1)
    assert.equal(g.hiders.length, 2)
    assert.equal(new Set(g.players.map(quadrant)).size, 3)
    assert.ok(tileDistance(g.hiders[0], g.hiders[1]) >= 2)
    counts[quadrant(g.seeker)]++
    for (const target of [...g.hiders, g.coin])
      assert.ok(tileDistance(target, g.seeker) >= 2)
    for (const p of g.players) {
      assert.ok(!sameSite(p, g.coin))
      assert.equal(layoutIndex(p), layoutIndex(g))
      seen[layoutIndex(g)][p.role].add([p.x, p.z].join())
      if (p.y === level) {
        assert.ok(sameSite(p, gate))
        continue
      }
      assert.equal(p.y, groundHeight(p.x, p.z))
      for (const u of [p.x, p.z])
        assert.ok(Math.abs(u / tile - 0.5 - Math.round(u / tile - 0.5)) < 1e-8)
      const r = tile / 2 - 1e-8
      assert.ok(
        !layoutFor(g).solids.some(
          (b) =>
            b.bottom < dragonHeight &&
            b.X > p.x - r &&
            b.x < p.x + r &&
            b.Z > p.z - r &&
            b.z < p.z + r,
        ),
      )
      for (const t of layoutFor(g).trees)
        assert.ok(
          Math.hypot(
            Math.max(0, Math.abs(t.x - p.x) - r),
            Math.max(0, Math.abs(t.z - p.z) - r),
          ) >= t.radius,
        )
    }
  }
  assert.deepEqual(gate, { x: line(6), y: level, z: line(2) })
  assert.equal(distribution.length, 8)
  assert.ok(distribution.every((n) => Math.abs(n - 1250) < 140))
  for (const variant of seen) {
    assert.equal(variant.seeker.size, 29)
    assert.equal(variant.hider.size, 29)
  }
  assert.ok(counts.every((count) => count > 2200 && count < 2800))
})

test('interleaved rounds use their own fence for movement, tagging, sight and flag tiles', () => {
  const games = [false, true].map((fenceUp) => match(random(19), { fenceUp }))
  for (const g of [...games, games[0]]) {
    for (const row of [2.5, 4.5]) {
      const blocked = (row === 2.5) === g.fenceUp
      const x = line(3.5),
        z = line(row)
      const p = Object.assign(g.seeker, pos(x - 1, z), { heading: Math.PI / 2 })
      const target = Object.assign(g.hiders[0], pos(x + 1, z))
      assert.equal(canTag(p, target), !blocked)
      const rays = visibility(p, p.heading)
      assert.equal(rays[(rays.length - 1) / 2][0] < x, blocked)
      assert.equal(
        surface(x, z, false, layoutIndex(g)).clearance === 0,
        blocked,
      )
      assert.equal(
        coinSitesFor(g).some((q) => q.x === x && q.z === z),
        !blocked,
      )
      for (let i = 0; i < 50; i++) move(p, 0.04, 0)
      assert.equal(p.x < x, blocked)
    }
  }
})

test('distance uses occupied cells, including diagonals and all four cells at Gates', () => {
  const cell = (i, j) => pos(line(i), line(j))
  const p = cell(3.99, 3.99)
  assert.equal(tileDistance(p, cell(3.01, 3.01)), 0)
  assert.equal(tileDistance(p, cell(4.99, 4.99)), 1)
  assert.equal(tileDistance(p, cell(5.01, 4.01)), 2)
  const onBridge = pos(line(5.75), line(3.5), level)
  assert.equal(tileDistance(onBridge, cell(5.5, 3.5)), 0)
  assert.equal(tileDistance(onBridge, cell(6.5, 3.5)), 1)
  for (const i of [-1, 1])
    for (const j of [-1, 1])
      for (const d of [0, 1, 2]) {
        const q = cell(6 + i * (d + 0.5), 2 + j * 0.5)
        assert.equal(tileDistance(q, gate), d)
        assert.equal(tileDistance(gate, q), d)
      }
})

test('corner trees roll separately and only occupied tiles lose flag eligibility', () => {
  for (let mask = 0; mask < 8; mask++) {
    let i = 0
    const cornerTrees = rollCornerTrees(() =>
      mask & (1 << i++) ? 1 / 3 - 1e-6 : 1 / 3,
    )
    assert.equal(i, 3)
    for (const layout of layouts) {
      const sites = coinSitesFor({ ...layout, cornerTrees })
      cornerTreeSites.forEach((tree, j) => {
        assert.equal(tree.x, line(5.5 + j))
        assert.equal(tree.z, line(7.5))
        const occupied = Boolean(mask & (1 << j))
        assert.equal(cornerTrees.includes(tree), occupied)
        assert.equal(
          sites.some((s) => s.x === tree.x && s.z === tree.z),
          !occupied,
        )
      })
    }
  }
})

test('initial and replacement flags avoid corner trees and the current seeker cell', () => {
  const rand = random(543)
  for (let i = 0; i < 1000; i++) {
    const cornerTrees = rollCornerTrees(rand)
    const g = match(rand, { cornerTrees })
    const first = g.coin
    assert.ok(coinSitesFor(g).includes(first))
    assert.ok(
      g.players.every(
        (p) => !cornerTrees.some((t) => t.x === p.x && t.z === p.z),
      ),
    )
    const sites = coinSitesFor(g).filter(
      (s) =>
        tileDistance(s, first) >= 2 &&
        !sameSite(s, g.hiders[1]) &&
        !sameSite(s, g.seeker),
    )
    Object.assign(g.seeker, sites[Math.floor(rand() * sites.length)])
    Object.assign(g.hiders[0], first)
    advance(g, idle)
    assert.notEqual(g.coin, first)
    assert.ok(coinSitesFor(g).includes(g.coin))
    assert.ok(tileDistance(g.coin, g.seeker) >= 2)
    assert.ok(g.players.every((p) => !sameSite(p, g.coin)))
  }
})

test('light steering stays gentle while full steering reaches 360 degrees per second', () => {
  const degrees = 180 / Math.PI
  assert.equal(turnRate * degrees, 360)
  for (const side of [-1, 1]) {
    const rate = (s) => nextYawRate(0, side * s, 2) * degrees * side
    assert.ok(Math.abs(rate(0.1) - 24) < 0.15)
    assert.ok(Math.abs(rate(1) - 360) < 0.01)
    assert.equal(rate(1), rate(2))
  }
})

test('both roles turn continuously under the same cap and move where they face', () => {
  assert.equal(seconds, 0.1)
  assert.equal(frames, 5)
  const g = match(random(27))
  const dt = seconds / frames
  for (const [i, p] of g.players.entries())
    Object.assign(p, pos(0, (i - 1) * 5))
  const actions = g.players.map(() => [1, 1])
  for (let i = 1; i <= 5; i++) {
    const before = g.players.map((p) => ({ ...p }))
    advance(g, actions)
    g.players.forEach((p, j) => {
      assert.ok(p.yawRate > before[j].yawRate && p.yawRate <= turnRate)
      assert.ok(p.heading - before[j].heading <= turnRate * dt)
      const angle = Math.atan2(p.x - before[j].x, p.z - before[j].z)
      assert.ok(Math.abs(p.heading - angle) < 1e-8)
    })
  }
  assert.equal(g.time, seconds)
  assert.ok(
    Math.abs(
      turnToward(Math.PI - 0.01, -Math.PI + 0.01, dt) - (Math.PI + 0.01),
    ) < 1e-8,
  )
  assert.ok(Math.abs(turnToward(0, Math.PI, dt) - turnRate * dt) < 1e-8)
})

test('draw poses interpolate between ticks without changing the simulator', () => {
  const demo = selfPlay(policy, 555)
  const start = demo.game.players.map((p) => ({ ...p }))
  demo.tick(0.02)
  const before = structuredClone(demo.game)
  demo.tick(0.01)
  assert.deepEqual(demo.game, before)
  for (const [i, pose] of demo.poses.entries()) {
    const p = demo.game.players[i]
    for (const key of ['x', 'z', 'heading'])
      assert.ok(Math.abs(pose[key] - (start[i][key] + p[key]) / 2) < 1e-9)
  }
})

test('seeker movement cost depends on actual travel and leaves hider rewards unchanged', () => {
  const baseline = match(random(311)),
    g = match(random(311))
  const rewards = decision(baseline, idle),
    idleRewards = decision(g, idle, 0, 0.36)
  assert.deepEqual(idleRewards.slice(0, 2), rewards.slice(0, 2))
  assert.ok(Math.abs(rewards[2] - idleRewards[2] - 0.36 * seconds) < 1e-9)
  for (const game of [baseline, g])
    Object.assign(game.seeker, pos(0, 0), { speed: speedFor('seeker') })
  const forward = [
    [0, 0],
    [0, 0],
    [0, 1],
  ]
  assert.deepEqual(decision(g, forward, 0, 0.36), decision(baseline, forward))
})

test('path observations anticipate turns and braking without moving the dragon', () => {
  const g = match(random(125))
  const wall = solids.find((b) => b.kind === 'border' && b.x > 0)
  for (const p of [g.seeker, g.hiders[0]]) {
    const sense = () => sensors(g, p).slice(pathOffset, memoryOffset)
    Object.assign(p, pos(wall.x - radius - 0.5, 9.5))
    const before = structuredClone(p)
    const left = sense()
    assert.deepEqual(p, before)
    assert.ok(left[0] > 0 && left[1] === 0 && left[2] === 0)
    assert.ok(left[3] > 0 && left[4] === 0)
    p.heading = Math.PI
    const right = sense()
    assert.ok(right[0] === 0 && right[2] > 0)
    p.heading = Math.PI / 2
    assert.ok(sense()[5] > 0)
    p.speed = speedFor(p.role)
    assert.ok(sense()[5] < 0)
    p.x = wall.x - radius - 0.05
    assert.equal(sense()[1], 1)
  }
})

test('clearance respects deck level, balcony glass and walkable stairs', () => {
  for (const bridgeRight of [false, true]) {
    const g = match(random(77), { bridgeRight })
    const { axis } = layoutFor(g)
    const p = g.hiders[0]
    const hazard = (i, j, y, heading) => {
      Object.assign(p, pos(line(i), line(j), y), { heading })
      return sensors(g, p)[pathOffset + 1]
    }
    assert.equal(hazard(axis, 3.5, -tile / 2, Math.PI / 2), 0)
    assert.ok(hazard(axis, 3.5, level, Math.PI / 2) > 0)
    assert.ok(hazard(bridgeRight ? 5.75 : 6.5, 2.7, level, 0) > 0)
    // Probe from ground just before the first riser.
    assert.equal(hazard(axis, 4 + level / tile + 0.02, 0, Math.PI), 0)
  }
})

test('exported policies receive the path inputs and only hiders see team data', () => {
  for (const [role, net] of Object.entries(policy.models)) {
    const hidden = net[0],
      width = hidden.weight.length / hidden.bias.length
    assert.equal(width, role === 'hider' ? allyOffset + 6 : coinOffset)
  }
})

test('controls are clipped, personal, newest first and recorded once per decision', () => {
  const g = match(random(81)),
    p = g.hiders[0]
  const slice = (p) => sensors(g, p).slice(memoryOffset + 6, memoryOffset + 12)
  const cmds = [
    [1.5, -1.4],
    [0, 0.5],
    [-0.5, 0],
    [0.25, 1],
  ]
  const expected = []
  for (const cmd of cmds) {
    decision(g, [cmd, idle[1], idle[2]])
    expected.unshift(...cmd.map((v) => Math.min(1, Math.max(-1, v))))
    const obs = slice(p)
    assert.deepEqual([...obs], [...expected, 0, 0, 0, 0, 0, 0].slice(0, 6))
    assert.deepEqual(slice(p), obs)
    for (const other of g.players.slice(1))
      assert.ok(slice(other).every((v) => v === 0))
  }
  const fresh = match(random(81))
  for (const p of fresh.players)
    assert.ok(
      !sensors(fresh, p).slice(memoryOffset, opponentOffset).some(Boolean),
    )
})
test('short and long memory track net displacement, rotate with heading and wrap safely', () => {
  const g = match(random(36)),
    p = g.seeker
  Object.assign(p, pos(0, -6))
  g.hiders.forEach((h, i) => Object.assign(h, pos(-8 - i, 0)))
  const samples = []
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6)
  for (let t = 0; t < 32; t++) {
    samples.push(p.z)
    const obs = sensors(g, p)
    for (const [n, offset] of [
      [5, 12],
      [20, 15],
    ]) {
      const dz =
        (p.z - samples[Math.max(0, t - n)]) / (n * seconds * speedFor(p.role))
      near(obs[memoryOffset + offset], 0)
      near(obs[memoryOffset + offset + 1], dz)
      near(obs[memoryOffset + offset + 2], Math.abs(dz))
    }
    decision(g, [idle[0], idle[1], [0, t < 17 ? 1 : -1]])
  }
  p.heading = Math.PI / 2
  const obs = sensors(g, p)
  near(obs[memoryOffset + 13], 0)
  near(obs[memoryOffset + 14], 0)
  assert.ok(obs[memoryOffset + 15] < 0)
  near(obs[memoryOffset + 16], 0)
  near(obs[memoryOffset + 17], -obs[memoryOffset + 15])
})
test('a blocked forward command stays distinguishable from resting', () => {
  const g = match(random(36)),
    p = g.seeker
  const wall = solids.find((b) => b.kind === 'border' && b.x > 0)
  Object.assign(p, pos(wall.x - radius, 9.5), { heading: Math.PI / 2 })
  decision(g, [idle[0], idle[1], [0, 1]])
  const x = sensors(g, p)
  assert.ok(x[memoryOffset + 2] > 0)
  assert.equal(x[memoryOffset + 7], 1)
  assert.ok(
    x.slice(memoryOffset + 12, opponentOffset).every((v) => Math.abs(v) < 1e-6),
  )
})
test('both deployed actors respond to controls and displacement independently', () => {
  const g = match(random(121))
  for (const p of [g.hiders[0], g.seeker]) {
    const obs = sensors(g, p),
      net = policy.models[p.role],
      base = actor(net, obs)
    for (const feature of [6, 7, 12, 13, 15, 16]) {
      const x = obs.slice()
      x[memoryOffset + feature] = 0.5
      assert.notDeepEqual(actor(net, x), base)
    }
  }
})

test('each eligible tile gets one flag draw and all four Gates draws use the midpoint', () => {
  const gatesDraws = new Set()
  for (let i = 0; i < 1000; i++) {
    const seed = Math.imul(i, 0x9e3779b1) >>> 0
    const { game } = selfPlay(policy, seed)
    assert.deepEqual(game, match(random(seed)))
    const eligible = coinSitesFor(game).filter(
      (site) =>
        !game.players.some((p) => sameSite(p, site)) &&
        tileDistance(game.seeker, site) >= 2,
    )
    const ground = eligible.filter((site) => site !== gate)
    const count = ground.length + (eligible.includes(gate) ? 4 : 0)
    const draw = Math.floor((game.coinSeed / 2 ** 32) * count)
    assert.equal(game.coin, ground[draw] ?? gate)
    if (game.coin === gate) gatesDraws.add(draw - ground.length)
  }
  assert.equal(gatesDraws.size, 4)
})

test('local replay uses the same start and private data but no opponent coordinates', () => {
  const local = JSON.parse(
    readFileSync(new URL('./local.json', import.meta.url)),
  )
  assert.equal(local.globalTracking, false)
  const a = selfPlay(policy, 4321),
    b = selfPlay(local, 4321)
  assert.deepEqual(a.game, b.game)
  for (const p of a.game.players) {
    const tracked = sensors(a.game, p, true)
    const blind = sensors(a.game, p, false)
    assert.ok(tracked.slice(opponentOffset, coinOffset).some(Boolean))
    assert.ok(!blind.slice(opponentOffset, coinOffset).some(Boolean))
    assert.notDeepEqual(tracked.slice(0, 66), blind.slice(0, 66))
    assert.deepEqual(
      tracked.slice(66, opponentOffset),
      blind.slice(66, opponentOffset),
    )
    assert.deepEqual(tracked.slice(coinOffset), blind.slice(coinOffset))
  }
  a.tick(0.5)
  b.tick(0.5)
  assert.notDeepEqual(a.game.players, b.game.players)
})

test('walkability separates deck and underpass, and accounts for glass and body width', () => {
  const at = (x, z, upper = false) => surface(line(x), line(z), upper)
  const under = at(5.75, 3.5),
    deck = at(5.75, 3.5, true)
  assert.equal(under.height, -tile / 2)
  assert.ok(Math.abs(deck.height - level) < 1e-6)
  assert.ok(under.clearance > deck.clearance && deck.clearance > 0)
  assert.ok(at(5.55, 3.5).clearance > 0)
  assert.equal(at(5.55, 3.5, true).clearance, 0)
  assert.equal(at(6, 2).clearance, 0)
  assert.ok(at(6, 2, true).clearance > 0)
  assert.equal(at(6.5, 2.96, true).clearance, 0)
  assert.equal(at(5.75, 2.96, true).height, deck.height)
  assert.equal(at(2.5, 4.5, true).clearance, 0)
  for (const flight of flights)
    for (const step of flight) {
      const x = (step.x + step.X) / 2,
        z = (step.z + step.Z) / 2
      for (const upper of [false, true]) {
        const cell = surface(x, z, upper)
        assert.ok(cell.clearance > 0)
        assert.ok(Math.abs(cell.height - step.top) < 1e-5)
      }
    }
})

test('map preview distinguishes stair approaches from walls and rotates with each dragon', () => {
  for (const bridgeRight of [false, true]) {
    const g = match(random(123), { bridgeRight })
    const { axis } = layoutFor(g)
    assert.equal(policy.observation, 'campus-map-v1')
    for (const p of [g.seeker, g.hiders[0]]) {
      const net = policy.models[p.role]
      Object.assign(p, pos(line(axis), line(4.8)), { heading: Math.PI })
      const x = sensors(g, p)
      assert.ok(x[2 * 7 + 3] > 0)
      assert.ok(x[49 + 1] > 0)
      assert.ok(Math.abs(x[58]) < 1e-6 && x[59] > 0)
      for (const [start, end] of [
        [0, 49],
        [49, 58],
        [58, 66],
      ]) {
        const masked = x.slice()
        masked.fill(0, start, end)
        assert.notDeepEqual(actor(net, masked), actor(net, x))
      }
      p.heading = 0
      assert.ok(sensors(g, p)[59] < 0)
    }
  }
})

test('sleepers block map cells on the same floor, even behind a player', () => {
  const g = match(random(2))
  for (const p of [g.hiders[0], g.seeker]) {
    Object.assign(p, pos(0, 0))
    const other = g.hiders[1]
    Object.assign(other, pos(0, -0.35 * tile), { caught: false })
    assert.ok(sensors(g, p)[3] > 0)
    other.caught = true
    const blocked = sensors(g, p)
    assert.equal(blocked[3], -1)
    assert.ok(blocked[74] < 0)
    other.y = level
    assert.ok(sensors(g, p)[3] > 0)
  }
})

test('map movement probes anticipate sleeping bodies without changing the local comparison', () => {
  const g = match(random(32))
  const obstacle = g.hiders[1]
  for (const p of [g.hiders[0], g.seeker]) {
    Object.assign(p, pos(0, 0))
    Object.assign(obstacle, pos(0, 1.1), { caught: false })
    assert.equal(sensors(g, p)[pathOffset + 1], 0)
    obstacle.caught = true
    assert.ok(sensors(g, p)[pathOffset + 1] > 0.5)
    assert.equal(sensors(g, p, false)[pathOffset + 1], 0)
    obstacle.y = level
    assert.equal(sensors(g, p)[pathOffset + 1], 0)
  }
})

test('underpass slopes show up as walkable below ground in the map preview', () => {
  const g = match(random(915))
  const p = g.hiders[0]
  for (const [x, heading] of [
    [5.25, Math.PI / 2],
    [7.25, -Math.PI / 2],
  ]) {
    Object.assign(p, { x: line(x), z: line(3.5), y: -tile / 4, heading })
    const out = new Float32Array(76)
    mapPreview(p, g.hiders, out)
    assert.ok(out[10] > 0 && out[17] > 0)
    assert.ok(out[50] < 0)
    assert.ok(Math.abs(surface(p.x, p.z).height - p.y) < 1e-6)
  }
})
