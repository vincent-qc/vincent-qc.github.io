import test from 'node:test'
import assert from 'node:assert/strict'
import { course, lane, tile } from './env.mjs'
import { race, dt, laps, lineOffset, handling, lowSpeedExtraLock } from './physics.mjs'
import { bridgeAsphalt } from './tiles.mjs'
import { bridgeLine, decisionTicks, observe, policy } from './agent.mjs'
import {
  duel,
  pairedRace,
  rollout,
  timePenalty,
  wallPenalty,
  grassPenalty,
  centerWeight,
  centerPenalty,
  steeringCorrection,
  steeringPenalty,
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

test('the shared policy observes actual steering travel and respects both racks', () => {
  const { cars } = race(track)
  for (const car of cars) {
    const limit = car.color === 'blue' ? handling.blueSteer : handling.redSteer
    car.steer = 0.12
    const stopped = observe(track, cars, car)
    assert.equal(stopped.steer, car.steer)
    assert.equal(stopped.steeringLimit, limit + lowSpeedExtraLock)
    car.vx = -10
    const moving = observe(track, cars, car)
    assert.equal(moving.steeringLimit, limit)
    for (const heading of [-1.5, 1.5]) {
      const [s] = policy({ ...moving, heading }, trained.weights)
      assert.ok(Math.abs(s) * moving.steeringRange <= limit + 1e-10)
    }
  }
  // Change only the available lock, leaving the road and pose identical.
  const obs = { ...observe(track, cars, cars[0]), heading: 1.5 }
  const command = (steeringLimit) => policy({ ...obs, steeringLimit }, trained.weights)[0]
  assert.ok(Math.abs(command(handling.blueSteer)) > Math.abs(command(handling.redSteer)))
})

test('red releases the wheel progressively while racing alongside blue through the first bend', () => {
  const map = course(5633856)
  const sim = race(map)
  const red = sim.cars.find((c) => c.color === 'red')
  let actions,
    previous = 0,
    peak = 0,
    held = 0,
    release = 0
  for (let t = 0; t * dt < 1.5; t++) {
    if (t % decisionTicks === 0) {
      actions = sim.cars.map((c) => policy(observe(map, sim.cars, c), trained.weights))
      release = Math.max(release, previous - red.steer)
      previous = red.steer
    }
    peak = Math.max(peak, red.steer)
    if (red.steer >= 0.98 * red.steeringLock) held++
    sim.step(...actions)
  }
  // The old driver held the stop for 0.23 s and dropped over 7 degrees
  // in one decision. Still take the turn and straighten on exit.
  assert.ok(peak > 0.8 * red.steeringLock && red.steer < 0)
  assert.ok(held * dt < 0.21)
  assert.ok(release < (6.8 * Math.PI) / 180)
})

test('steering cost ignores held lock and small changes, and penalizes sudden reversals', () => {
  assert.ok(steeringPenalty > 0)
  assert.equal(steeringCorrection(1, 1), 0)
  assert.equal(steeringCorrection(0.25, 0.05), 0)
  assert.ok(steeringCorrection(1, -1) > steeringCorrection(1, 0))
  assert.equal(steeringCorrection(1, -1), steeringCorrection(-1, 1))
})

test('on the bridge, keep separate lanes alongside and fall in behind a clear leader', () => {
  const obs = { bridgeEntry: 0, speed: 12, road: [] }
  for (const sign of [-1, 1]) {
    const opponents = [{ gap: 0.4, side: sign * bridgeAsphalt, closing: 0 }]
    const { line, target } = bridgeLine({ ...obs, opponents }, 12, 0)
    assert.equal(line, (-sign * bridgeAsphalt) / 2)
    assert.equal(target, 12)
  }
  const opponents = [{ gap: 2, side: 0, closing: 0 }]
  const behind = bridgeLine({ ...obs, opponents }, 12, lane)
  assert.equal(behind.line, 0)
  assert.ok(behind.target < 12)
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
  // Replay the original pileups on both pre-city and landmark layouts.
  const maps = [3771953, 3771102, 3771341].map((seed) => course(seed, { landmarks: false }))
  maps.push(course(3771964), course(3771341))
  // Include squeezes at the narrower bridge and its tapered approaches.
  maps.push(course(7), course(12), course(16), course(18))
  // Force a glancing strike in four more runs, so clean driving on the
  // original layouts never removes coverage of recovery after a crash.
  const impacts = [6450630, 0, 7, 16].map((seed) => course(seed))
  for (const map of [...maps, ...impacts]) {
    const { seed } = map
    const sim = race(map)
    const slow = [0, 0]
    let struck
    if (impacts.includes(map)) {
      struck = sim.cars.find((c) => c.z > map.pose(map.start).z)
      assert.ok(struck)
      struck.z = map.pose(map.start).z + tile / 2 - 0.46 - 0.002
      struck.vx = -9
      struck.vz = 3
      for (const wheel of struck.wheels) wheel.speed = 9
    }
    let actions
    for (let t = 0; t < 30 / dt && sim.cars.some((c) => !c.finished); t++) {
      if (t % decisionTicks === 0)
        actions = sim.cars.map((c) => policy(observe(map, sim.cars, c), trained.weights))
      sim.step(...actions)
      if (struck && t === 0) assert.ok(struck.wall)
      for (const [i, c] of sim.cars.entries()) {
        if (c.finished) continue
        if (Math.hypot(c.vx, c.vz) >= 2) slow[i] = 0
        else if (c.wall || slow[i]) slow[i]++
        assert.ok(slow[i] * dt < 0.8, c.color + ' stalled on ' + seed)
      }
    }
    assert.ok(sim.cars.every((c) => c.finished))
  }
})

test('both drivers can finish after a squeeze between the bridge rails', () => {
  assert.equal(duel(course(115057, { landmarks: false }), trained.weights).finish, 1)
  assert.equal(duel(course(115057), trained.weights).finish, 1)
})

test('both drivers finish the bends that pinned a car with open outside grass', () => {
  for (const seed of [730113, 730160])
    assert.equal(pairedRace(course(seed), trained.weights).finish, 1, String(seed))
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

test('training penalizes each wall strike and time off track, even with one wheel', () => {
  assert.equal(wallPenalty, 0.75 * timePenalty)
  assert.equal(grassPenalty / 4, 3 * timePenalty)
  // Fixed aggressive driver exercises all five costs across checkpoint changes.
  const weights = [20, 10, -0.35, 0, 20, 1.5, 0.25, 1.5, 0.04, 0.33, 0.04]
  const runs = [0, 2, 13].map((seed) => rollout(course(seed), [weights]))
  assert.ok(runs.some((r) => r.walls > 0))
  assert.ok(runs.some((r) => r.grassSeconds > 0 && !r.walls))
  for (const result of runs) {
    assert.ok(result.finish && result.centerSeconds > 0 && result.corrections > 0)
    assert.equal(
      result.score,
      155 -
        timePenalty * result.time -
        wallPenalty * result.walls -
        grassPenalty * result.grassSeconds -
        centerPenalty * result.centerSeconds -
        steeringPenalty * result.corrections,
    )
  }
})

test('paired results count both lane assignments on the same course', () => {
  const pair = pairedRace(track, trained.weights)
  const runs = [true, false].map((blueInside) => duel(track, trained.weights, { blueInside }))
  for (const key of [
    'passes',
    'lateChange',
    'comeback',
    'wallStrikes',
    'grassSeconds',
    'contacts',
    'corrections',
  ])
    assert.equal(pair[key], (runs[0][key] + runs[1][key]) / 2)
  for (const [i, result] of runs.entries()) {
    const blueInside = i === 0
    const grid = blueInside ? 'blueInside' : 'redInside'
    assert.equal(result.finish, 1)
    assert.equal(pair[grid + 'BlueWin'], result.blueWin / 2)
    assert.equal(pair[grid + 'RedWin'], result.redWin / 2)
  }
})
