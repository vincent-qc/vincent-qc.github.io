import test from 'node:test'
import assert from 'node:assert/strict'
import { course, lane, tile } from './env.mjs'
import { race, dt, laps, lineOffset } from './physics.mjs'
import { decisionTicks, observe, policy } from './agent.mjs'
import {
  duel,
  pairedRace,
  rollout,
  timePenalty,
  wallPenalty,
  grassPenalty,
  centerWeight,
  centerPenalty,
} from './rollout.mjs'
import solo from './base.json' with { type: 'json' }
import trained from './selfplay.json' with { type: 'json' }

const track = course(6450630)
const idle = [0, 0, 0]
test('a glancing impact rebounds and scrubs speed along the wall', () => {
  const sim = race(track, 1)
  const [c] = sim.cars
  c.z += tile / 2 - 0.46 - 0.002
  c.vx = -9
  c.vz = 3
  for (const w of c.wheels) w.speed = 9
  sim.step(idle)
  assert.ok(c.wall)
  assert.ok(c.vz < 0 && c.vz >= -3)
  assert.ok(Math.abs(c.vx) < 7)
  const z = c.z
  // A rotating rear corner can brush the wall for a few ticks.
  for (let i = 0; i < 10; i++) sim.step(idle)
  assert.ok(!c.wall && c.z < z - 0.02)
})

test('only 1 or 2 cars, with an empty or populated local opponent list', () => {
  for (const n of [0, 3, 4, 1.5]) assert.throws(() => race(track, n), RangeError)
  for (const n of [1, 2]) {
    const { cars } = race(track, n, { blueInside: false })
    assert.equal(cars.length, n)
    const o = observe(track, cars, cars[0])
    assert.equal(o.opponents.length, n - 1)
    const [s, g, b] = policy(o, trained.weights)
    assert.ok(s >= -1 && s <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1)
    if (n === 2) {
      assert.ok(o.opponents[0].side > 1)
      cars[1].progress += track.length
      assert.equal(observe(track, cars, cars[0]).opponents[0].gap, 0)
      cars[1].finished = 20
      assert.deepEqual(observe(track, cars, cars[0]).opponents, [])
    }
  }
})

test('crossing the stripe twice without completing a circuit cannot earn a lap', () => {
  const sim = race(track, 1)
  const [c] = sim.cars
  for (const direction of [1, -1, 1]) {
    for (let i = -40; i <= 40; i++) {
      const p = track.pose(track.start + lineOffset + (direction * i) / 50)
      Object.assign(c, { x: p.x, z: p.z, a: p.a })
      sim.step(idle)
    }
    assert.equal(c.lap, 0)
  }
})

test('the solo and self-play checkpoints drive three laps and stop the clock', () => {
  assert.equal(laps, 3)
  for (const n of [1, 2]) {
    const sim = race(track, n)
    const weights = n === 1 ? solo.weights : trained.weights
    let actions
    for (let t = 0; t < 50 / dt && !sim.cars.every((c) => c.finished); t++) {
      if (t % decisionTicks === 0)
        actions = sim.cars.map((c) => policy(observe(track, sim.cars, c), weights))
      sim.step(...actions)
    }
    for (const c of sim.cars) {
      assert.ok(c.finished > 0 && c.finished <= sim.time)
      assert.equal(c.lap, 3)
      assert.ok(c.progress >= 3 * track.length)
    }
    const time = sim.time
    const results = sim.cars.map((c) => c.finished)
    const distances = sim.cars.map((c) => c.progress)
    if (n === 2) {
      const winner = results.indexOf(Math.min(...results))
      assert.ok(distances[winner] > laps * track.length + 0.5)
    }
    for (let t = 0; t < 3 / dt; t++) {
      if (t % decisionTicks === 0)
        actions = sim.cars.map((c) => policy(observe(track, sim.cars, c), weights))
      sim.step(...actions)
    }
    assert.equal(sim.time, time)
    for (const [i, c] of sim.cars.entries()) {
      assert.equal(c.finished, results[i])
      assert.equal(c.lap, laps)
      assert.ok(c.progress > distances[i] + 10)
    }
    sim.reset()
    assert.equal(sim.time, 0)
    assert.ok(sim.cars.every((c) => !c.finished && !c.lap))
  }
})

test('drivers steer out of slow wall contacts and two-car pileups', () => {
  // Replay the original pileups on their exact pre-city layouts, plus
  // two landmark layouts where the drivers still make wall contact.
  const maps = [3771953, 3771102, 3771341].map((seed) => course(seed, { landmarks: false }))
  maps.push(course(3771964), course(3771341))
  for (const map of maps) {
    const { seed } = map
    const sim = race(map)
    const slow = [0, 0]
    let hit = false,
      actions
    for (let t = 0; t < 30 / dt && sim.cars.some((c) => !c.finished); t++) {
      if (t % decisionTicks === 0)
        actions = sim.cars.map((c) => policy(observe(map, sim.cars, c), trained.weights))
      sim.step(...actions)
      for (const [i, c] of sim.cars.entries()) {
        if (c.finished) continue
        hit ||= c.wall
        if (Math.hypot(c.vx, c.vz) >= 2) slow[i] = 0
        else if (c.wall || slow[i]) slow[i]++
        assert.ok(slow[i] * dt < 0.8, c.color + ' stalled on ' + seed)
      }
    }
    assert.ok(hit && sim.cars.every((c) => c.finished))
  }
})

test('both drivers can finish after a squeeze between the bridge rails', () => {
  assert.equal(duel(course(115057, { landmarks: false }), trained.weights).finish, 1)
  assert.equal(duel(course(115057), trained.weights).finish, 1)
})

test('standing still scores worse than driving, and a stopped rival can be passed', () => {
  const w = trained.weights
  const parked = rollout(track, ['parked', w])
  const pass = rollout(track, ['parked', w], 1)
  assert.ok(parked.score < 0)
  assert.ok(pass.finish && pass.score > parked.score)
})

test('center cost is small and symmetric, and drops to zero in either lane', () => {
  assert.equal(centerPenalty / timePenalty, 0.025)
  assert.equal(centerWeight(0), 1)
  for (const side of [-1, 1]) {
    assert.equal(centerWeight(side * lane * 0.375), 0.5)
    assert.equal(centerWeight(side * lane), 0)
    assert.equal(centerWeight(side * tile), 0)
  }
})

test('solo scoring charges a small cost per wall strike alongside time, grass and lane position', () => {
  assert.ok(wallPenalty > 0 && wallPenalty <= 0.2 * timePenalty)
  // Fixed aggressive driver exercises all four costs across checkpoint changes.
  const weights = [20, 10, -0.35, 0, 20, 1.5, 0.25, 1.5, 0.04, 0.33, 0.04]
  const runs = [2, 13].map((seed) => rollout(course(seed), [weights]))
  assert.ok(runs.some((r) => r.grassSeconds > 0))
  for (const result of runs) {
    assert.ok(result.finish && result.walls > 0 && result.centerSeconds > 0)
    assert.equal(
      result.score,
      155 -
        timePenalty * result.time -
        wallPenalty * result.walls -
        grassPenalty * result.grassSeconds -
        centerPenalty * result.centerSeconds,
    )
  }
})

test('paired results count both lane assignments on the same course', () => {
  const pair = pairedRace(track, trained.weights)
  for (const blueInside of [true, false]) {
    const result = duel(track, trained.weights, { blueInside })
    const grid = blueInside ? 'blueInside' : 'redInside'
    assert.equal(result.finish, 1)
    assert.equal(pair[grid + 'BlueWin'], result.blueWin / 2)
    assert.equal(pair[grid + 'RedWin'], result.redWin / 2)
  }
})
