import { test } from 'node:test'
import assert from 'node:assert/strict'
import { random } from '../ski/env.mjs'
import { dragonHeight } from './bodies.mjs'
import { tile } from '../race-themes/grid.mjs'
import { line, move, level, radius, solids, trees, half } from './layout.mjs'
import {
  advance,
  hiderTimeCost,
  coinOffset,
  memoryOffset,
  stallFraction,
  impactCost,
  speedFor,
  coinReward,
  coinSites,
  coinSitesFor,
  contactCost,
  decision,
  frames,
  match,
  seconds,
  sensors,
} from './game.mjs'

const idle = [
  [0, 0],
  [0, 0],
  [0, 0],
]
function at(i, j, y = 0) {
  return { x: line(i), z: line(j), y }
}
function setup() {
  const g = match(random(7))
  Object.assign(g.hiders[0], at(2.5, 4.5))
  Object.assign(g.hiders[1], at(1.5, 3.5))
  Object.assign(g.seeker, at(4.5, 6.5))
  g.coin = at(6, 2, level)
  return g
}

test('every full tile on the Cut and Mall, the balcony and the underpass are eligible', () => {
  for (let i = 3; i < 8; i++)
    for (const j of [6, 7])
      assert.ok(
        coinSites.some((c) => c.x === line(i + 0.5) && c.z === line(j + 0.5)),
      )
  for (const i of [1.5, 2.5])
    for (const j of [3.5, 4.5])
      assert.ok(coinSites.some((c) => c.x === line(i) && c.z === line(j)))
  assert.deepEqual(
    coinSites.filter((c) => c.z === line(3.5) && c.x >= line(5)),
    [at(6.5, 3.5, -tile / 2)],
  )
  assert.ok(
    coinSites.some((c) => c.x === line(6) && c.z === line(2) && c.y === level),
  )
  for (const c of coinSites) {
    assert.ok(
      !solids.some(
        (b) =>
          b.bottom < c.y + dragonHeight &&
          b.top > c.y &&
          c.x >= b.x - radius &&
          c.x <= b.X + radius &&
          c.z >= b.z - radius &&
          c.z <= b.Z + radius,
      ),
    )
    assert.ok(
      trees.every((t) => Math.hypot(c.x - t.x, c.z - t.z) > t.radius + radius),
    )
  }
})
test('every ground flag is centered and the only upper flag is at the four-tile intersection', () => {
  const centers = Array.from({ length: 8 }, (_, i) => line(i + 0.5))
  assert.deepEqual(
    coinSites.filter((p) => p.y > 0),
    [at(6, 2, level)],
  )
  for (const { x, y, z } of coinSites) {
    if (y <= 0) assert.ok(centers.includes(x) && centers.includes(z))
  }
})

test('a flag remains collectible after the old deadline and respawns only on pickup', () => {
  const g = setup()
  const first = g.coin
  for (let i = 0; i < (65 * frames) / seconds; i++) advance(g, idle)
  assert.equal(g.coin, first)
  assert.equal(g.done, false)
  assert.equal(g.end, null)
  Object.assign(g.hiders[1], g.coin)
  const rewards = decision(g, idle)
  assert.ok(Math.abs(rewards[1] - coinReward + hiderTimeCost * seconds) < 1e-9)
  assert.ok(Math.abs(rewards[0] + hiderTimeCost * seconds) < 1e-9)
  assert.equal(g.hiders[1].coins, 1)
  assert.ok(coinSitesFor(g).includes(g.coin))
  assert.notDeepEqual(g.coin, first)
  assert.ok(!g.done)
})
test('only active hiders pay the small time cost, including past 20 seconds', () => {
  const g = setup()
  g.hiders[1].caught = true
  let total = 0
  for (let i = 0; i < 21 / seconds; i++) {
    const rewards = decision(g, idle)
    total += rewards[0]
    assert.equal(rewards[1], 0)
  }
  assert.equal(g.time, 21)
  assert.equal(g.done, false)
  assert.equal(hiderTimeCost, 0.05)
  assert.ok(Math.abs(total + 21 * hiderTimeCost) < 1e-9)
})
test('both hiders know the flag position outside their view without a countdown', () => {
  const g = setup()
  for (const h of g.hiders) {
    h.heading = 0
    const obs = sensors(g, h)
    assert.ok(obs[coinOffset] > 0 && obs[coinOffset + 1] < 0)
    assert.equal(obs[coinOffset + 2], 1)
    assert.equal(obs[coinOffset + 3], 1)
    g.time += 25
    h.heading = Math.PI
    assert.deepEqual(
      sensors(g, h).slice(coinOffset, coinOffset + 4),
      obs.slice(coinOffset, coinOffset + 4),
    )
  }
})
test('seeker observation is independent of the coin and pickup count', () => {
  const g = setup()
  const x = sensors(g, g.seeker)
  for (const c of coinSites) {
    g.coin = c
    g.hiders[0].coins++
    assert.deepEqual(sensors(g, g.seeker), x)
  }
})
test('seekers, sleepers and hiders on a different level cannot collect', () => {
  const g = setup()
  g.coin = at(4.5, 6.5)
  advance(g, idle)
  assert.ok(g.coin)
  g.hiders[0].caught = true
  g.coin = at(2.5, 4.5)
  advance(g, idle)
  assert.ok(g.coin)
  g.coin = at(5.75, 3.5)
  Object.assign(g.hiders[1], at(5.75, 3.5, level))
  advance(g, idle)
  assert.ok(g.coin)
  Object.assign(g.hiders[1], at(5.75, 3.5))
  advance(g, idle)
  assert.equal(g.hiders[1].coins, 1)
  g.coin = at(6, 2, level)
  Object.assign(g.hiders[1], g.coin)
  advance(g, idle)
  assert.equal(g.hiders[1].coins, 2)
})
test('both roles pay for sustained wall contact, with no duplicate corner charge', () => {
  const g = setup()
  Object.assign(g.seeker, { x: half - radius, z: half - radius })
  Object.assign(g.hiders[0], { x: -half + radius, z: -half + radius })
  g.hiders[0].heading = -Math.PI * 0.75
  g.seeker.heading = Math.PI * 0.25
  const reward = decision(g, [
    [0, 1],
    [0, 0],
    [0, 1],
  ])
  assert.ok(
    Math.abs(reward[0] + (hiderTimeCost + contactCost) * seconds) < 1e-8,
  )
  assert.ok(
    Math.abs(reward[2] - (-0.1 * seconds - contactCost * seconds)) < 1e-8,
  )
  assert.equal(reward[1], -hiderTimeCost * seconds)
  assert.equal(g.hiders[1].contactTime, 0)
  const fence = solids.find((b) => b.kind === 'fence')
  assert.equal(move({ x: fence.X + radius, z: 0, y: 0 }, 0, 0.03), true)
  assert.equal(move(at(5.75, 3.5), 0.05, 0), false)
  assert.equal(move(at(5.75, 3.5, level), 0, 0.05), false)
})

test('movement history tracks personal motion and wall contact without sharing state', () => {
  const g = setup(),
    [a, b] = g.hiders
  a.heading = Math.PI / 2
  const control = setup()
  decision(control, idle)
  decision(g, [
    [0, 1],
    [0, 0],
    [0, 0],
  ])
  assert.ok(a.history[0] > a.history[3] && a.history[3] > 0)
  assert.ok(b.history.every((v) => v === 0))
  assert.deepEqual(
    sensors(g, b).slice(memoryOffset, memoryOffset + 6),
    sensors(control, control.hiders[1]).slice(memoryOffset, memoryOffset + 6),
  )
  Object.assign(a, { x: half - radius, z: half - radius })
  decision(g, [
    [0, 1],
    [0, 0],
    [0, 0],
  ])
  assert.ok(a.history[2] > a.history[5] && a.history[5] > 0)
  assert.deepEqual(
    sensors(g, a).slice(memoryOffset, memoryOffset + 6),
    a.history,
  )
  assert.ok(setup().players.every((p) => p.history.every((v) => v === 0)))
})
test('training progress never pays out from relocation of the coin', () => {
  const g = setup()
  Object.assign(g.hiders[0], g.coin)
  const previous = g.coin
  const rewards = decision(g, idle, 0.26)
  assert.notEqual(g.coin, previous)
  assert.deepEqual(rewards, [
    coinReward - hiderTimeCost * seconds,
    -hiderTimeCost * seconds,
    -0.1 * seconds,
  ])
})

test('wall impacts cost proportionally to entry speed once, even at a corner', () => {
  for (const fraction of [0.25, 1]) {
    const g = setup()
    Object.assign(g.hiders[0], {
      x: -half + radius,
      z: -half + radius,
      heading: -0.75 * Math.PI,
      speed: fraction * speedFor('hider'),
    })
    Object.assign(g.seeker, {
      x: half - radius,
      z: half - radius,
      heading: 0.25 * Math.PI,
      speed: fraction * speedFor('seeker'),
    })
    const throttle = [
      [0, 1],
      [0, 0],
      [0, 1],
    ]
    const hit = decision(g, throttle)
    const push = decision(g, throttle)
    for (const i of [0, 2]) {
      const p = g.players[i]
      assert.equal(p.impacts, 1)
      assert.equal(p.fastImpacts, Number(fraction > 0.75))
      assert.ok(Math.abs(push[i] - hit[i] - impactCost * fraction) < 1e-8)
      assert.ok(Math.abs(p.contactTime - 2 * seconds) < 1e-8)
    }
    Object.assign(g.hiders[0], at(2.5, 4.5))
    for (let i = 0; i < 3; i++) decision(g, idle)
    Object.assign(g.hiders[0], {
      x: -half + radius,
      z: -half + radius,
      speed: speedFor('hider'),
    })
    decision(g, throttle)
    assert.equal(g.hiders[0].impacts, 2)
  }
})
test('training stall cost allows braking, tapers with displacement and skips sleepers', () => {
  const g = setup(),
    control = setup()
  const rate = 0.78
  for (let i = 1; i < 1 / seconds; i++)
    assert.deepEqual(decision(g, idle, 0, 0, rate), decision(control, idle))
  const base = decision(control, idle),
    rewards = decision(g, idle, 0, 0, rate)
  for (const [i, p] of g.players.entries()) {
    assert.equal(stallFraction(p), 1)
    assert.ok(Math.abs(base[i] - rewards[i] - rate * seconds) < 1e-8)
    p.z += (line(1) - line(0)) / 8
    assert.ok(Math.abs(stallFraction(p) - 0.5) < 1e-8)
    p.z += 1
    assert.equal(stallFraction(p), 0)
  }
  const h = g.hiders[0]
  h.caught = true
  assert.equal(decision(g, idle, 0, 0, rate)[0], 0)
})
