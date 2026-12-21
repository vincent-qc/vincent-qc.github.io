import test from 'node:test'
import assert from 'node:assert/strict'
import { course, world, tile, boardWidth } from './env.mjs'
import { race, dt, maxSpeed, lineOffset, handling, lowSpeedExtraLock } from './physics.mjs'
import { limits } from './limits.mjs'
import { banks } from './banks.mjs'
import { surfaces, border, bridgeRail, bridgeAsphalt, carWidth, halfSpan } from './tiles.mjs'

const idle = [0, 0, 0],
  gas = [0, 1, 0],
  brake = [0, 0, 1]
function run(sim, seconds, blue, red = idle) {
  for (let i = 0; i < Math.round(seconds / dt); i++) sim.step(blue, red)
}

test('independent controls, throttle ramp, progressive stop and repeatable reset', () => {
  const sim = race(course(6450630))
  const [blue, red] = sim.cars
  const initial = structuredClone(sim.cars)
  sim.step(gas, idle)
  assert.ok(blue.gas > 0 && blue.gas < 1)
  assert.ok(blue.wheels[1].speed > blue.wheels[0].speed)
  run(sim, 0.6, gas)
  assert.deepEqual(red, initial[1])
  assert.ok(blue.vx < -7)
  const x = blue.x
  run(sim, 0.7, brake, gas)
  assert.ok(blue.x < x - 2 && blue.x > x - 3.5)
  assert.ok(Math.hypot(blue.vx, blue.vz) < 0.001)
  assert.ok(blue.wheels.every((w) => w.speed === 0))
  assert.ok(red.vx < -2)
  sim.reset()
  assert.deepEqual(sim.cars, initial)
})

test('pedals are independent continuous values and a tap leaves the wheels rolling', () => {
  // Stress progressive braking at the same high entry speed for both cars.
  const entrySpeed = 20
  const sim = race(course(6450630), 2, {
    setup: { ...handling, blueSpeed: entrySpeed, redSpeed: entrySpeed },
  })
  const [blue, red] = sim.cars
  run(sim, 0.4, [0, 0.65, 0.21], [0, -1, 2])
  assert.equal(blue.gas, 0.65)
  assert.equal(blue.brake, 0.21)
  assert.equal(red.gas, 0)
  assert.equal(red.brake, 1)
  sim.reset()
  for (const c of sim.cars) {
    c.x = 6
    c.vx = -entrySpeed
    for (const w of c.wheels) w.speed = entrySpeed
  }
  run(sim, 0.1, brake, [0, 0, 0.25])
  assert.ok(blue.brake > 0 && blue.brake < 0.4)
  assert.ok(blue.wheels.every((w) => w.speed > 15))
  run(sim, 0.25, brake, [0, 0, 0.25])
  assert.ok(blue.brake === 1 && red.brake === 0.25)
  assert.ok(blue.vx > red.vx && blue.vx < -9)
  run(sim, 0.85, brake, brake)
  assert.equal(blue.vx, 0)
  assert.ok(blue.x < -3 && blue.x > -5)
  run(sim, 0.15, idle)
  assert.equal(blue.brake, 0)
})

test('continuous signed steering and pedals respect limits', () => {
  const track = course(6450630)
  const sim = race(track)
  run(sim, 0.35, [-1, 1, 0], [1, 1, 0])
  const [blue, red] = sim.cars
  assert.ok(blue.a < Math.PI && red.a > Math.PI)
  const limited = race(track)
  run(limited, 0.35, [-2, 2, -1], [2, 2, 0])
  assert.deepEqual(sim.cars, limited.cars)
  sim.reset()
  run(sim, 0.35, [0.5, 0.5, 0], gas)
  assert.ok(blue.a > Math.PI && blue.steer > 0 && blue.steer < handling.blueSteer)
  assert.ok(Math.abs(blue.vx) < Math.abs(red.vx))
})

test('tires can overlap during a pass but the car bodies still separate', () => {
  const sim = race(course(6450630))
  const [a, b] = sim.cars
  a.x = 2
  a.vx = -10
  for (const w of a.wheels) w.speed = 10
  b.z = a.z - 0.72
  for (let i = 0; i < 75; i++) {
    sim.step(gas, idle)
    assert.ok(!a.contact && !b.contact)
    assert.equal(b.vx, 0)
  }
  assert.ok(a.x < b.x - 1.44)
  sim.reset()
  b.z = a.z - 0.65
  sim.step(idle, idle)
  assert.ok(a.contact && b.contact)
  assert.ok(a.z - b.z >= 0.7)
})

test('a rear impact transfers momentum without either car passing through', () => {
  const sim = race(course(6450630))
  const [blue, red] = sim.cars
  red.x = blue.x - 2.1
  red.z = blue.z
  for (let i = 0; i < 120; i++) {
    sim.step(gas, idle)
    assert.ok(blue.x - red.x >= 1.44 - 1e-6)
  }
  assert.ok(red.vx < -0.5)
})

test('only the trailing kart gains top speed, with the full bonus one tile back', () => {
  const track = course(0)
  const sim = race(track)
  for (const seat of [0, 1]) {
    for (const [gap, fraction] of [
      [0, 0],
      [tile / 2, 0.5],
      [tile, 1],
      [track.length, 1],
    ]) {
      sim.reset()
      const trailing = sim.cars[seat]
      const other = sim.cars[1 - seat]
      other.progress += gap
      // A rolling start above both caps isolates the limiter from the drivetrain.
      for (const c of sim.cars) c.vx = -20
      sim.step(gas, gas)
      const bonus = handling.trailingBoost * fraction
      assert.ok(Math.abs(-trailing.vx - trailing.topSpeed - bonus) < 1e-8)
      assert.ok(Math.abs(-other.vx - other.topSpeed) < 1e-8)
    }
  }
  sim.reset()
  const [blue, red] = sim.cars
  red.finished = 20
  red.progress += 3 * track.length
  blue.vx = -20
  sim.step(gas, null)
  assert.ok(Math.abs(-blue.vx - blue.topSpeed) < 1e-8)
})

test('a moving wake builds speed for either kart and fades after pulling out', () => {
  const track = course(0)
  for (const seat of [0, 1]) {
    const grid = (slipstream) => {
      const sim = race(track, 2, { setup: { ...handling, slipstream } })
      const follower = sim.cars[seat]
      const leader = sim.cars[1 - seat]
      const passingLane = follower.z
      follower.z = leader.z
      for (const c of sim.cars) {
        const back = c === follower ? 2 * tile : tile
        c.x += back
        c.progress -= back
        c.vx = -14
        c.gas = 1
        for (const w of c.wheels) w.speed = 14
      }
      return { sim, follower, leader, passingLane }
    }
    const { sim, follower, leader, passingLane } = grid(true)
    const control = grid(false)
    run(sim, 0.25, gas, gas)
    run(control.sim, 0.25, gas, gas)
    assert.equal(leader.draft, 0)
    assert.equal(follower.draft, 1)
    assert.ok(-follower.vx > -control.follower.vx)
    assert.equal(leader.vx, control.leader.vx)
    follower.z = passingLane
    run(sim, 0.1, gas, gas)
    assert.ok(follower.draft > 0 && follower.draft < 1)
    assert.ok(-follower.vx > follower.topSpeed + handling.trailingBoost)
    run(sim, 0.66, brake, brake)
    assert.ok(!follower.contact && !follower.wall)
    assert.equal(follower.draft, 0)
    follower.draft = 1
    sim.reset()
    assert.ok(sim.cars.every((c) => c.draft === 0))
  }
})

test('slipstream requires aligned moving karts on the same stretch of road', () => {
  const track = course(0)
  const sim = race(track)
  for (const situation of ['other lane', 'far along route', 'opposite', 'parked', 'finished']) {
    sim.reset()
    const [a, b] = sim.cars
    a.x += tile
    a.progress -= tile
    if (situation !== 'other lane') a.z = b.z
    a.vx = b.vx = -12
    if (situation === 'far along route') b.progress += track.length
    if (situation === 'opposite') a.a += Math.PI
    if (situation === 'parked') b.vx = 0
    if (situation === 'finished') b.finished = 20
    sim.step(gas, gas)
    assert.equal(a.draft, 0, situation)
    assert.equal(b.draft, 0, situation)
  }
})

test('red can pass in the other lane and reach its higher limit without a boost', () => {
  const sim = race(course(0), 2, { setup: { ...handling, trailingBoost: 0 } })
  const [blue, red] = sim.cars
  const startZ = red.z
  red.x = 5
  red.vx = -14
  for (const w of red.wheels) w.speed = -red.vx
  let peak = 0
  while (red.x > -9) {
    sim.step(idle, gas)
    assert.ok(red.vx < -13)
    assert.ok(Math.abs(red.z - startZ) < 1e-6)
    assert.equal(blue.vx, 0)
    peak = Math.max(peak, -red.vx)
  }
  assert.equal(peak, maxSpeed)
})

test('swapping the grid keeps both handling limits with their colors', () => {
  const track = course(6450630)
  const inside = race(track, 2, { blueInside: true })
  const outside = race(track, 2, { blueInside: false })
  assert.ok(inside.cars[0].z < inside.cars[1].z)
  const oppositeBend = race(course(4), 2, { blueInside: true })
  assert.ok(oppositeBend.cars[0].z > oppositeBend.cars[1].z)
  assert.equal(inside.cars[0].z, outside.cars[1].z)
  assert.equal(inside.cars[1].z, outside.cars[0].z)
  for (const sim of [inside, outside]) {
    const [blue, red] = sim.cars
    assert.ok(red.topSpeed > blue.topSpeed && blue.steeringLock > red.steeringLock)
    const initial = structuredClone(sim.cars)
    for (const direction of [-1, 1]) {
      run(sim, 0.35, [direction, 0, 0], [direction, 0, 0])
      assert.equal(blue.steer, direction * (handling.blueSteer + lowSpeedExtraLock))
      assert.equal(red.steer, direction * (handling.redSteer + lowSpeedExtraLock))
      sim.reset()
      assert.deepEqual(sim.cars, initial)
    }
  }
})

test('both cars turn tightly on open road with less steering travel at racing speed', () => {
  const sim = race(course(6450630))
  const [blue, red] = sim.cars
  for (const c of sim.cars) {
    c.vx = -10
    for (const w of c.wheels) w.speed = 10
  }
  // Offset them longitudinally so both can turn in the same direction.
  red.x = 4
  blue.z = red.z = 11.25
  const turn = [1, 1, 0]
  run(sim, 0.2, turn, turn)
  for (const c of sim.cars) {
    assert.ok(!c.wall && !c.contact && Math.hypot(c.vx, c.vz) > 5)
    assert.equal(c.steer, c.steeringLock)
    assert.ok(c.a - Math.PI > 0.65)
  }
  assert.ok(blue.a > red.a)
})

test('both colors accelerate, brake and steer identically below the limits', () => {
  const sim = race(course(6450630))
  const [blue, red] = sim.cars
  for (const action of [gas, gas, gas, [0.3, 0.4, 0], brake]) {
    run(sim, 0.15, action, action)
    for (const key of ['gas', 'brake', 'vx', 'vz', 'yaw', 'steer', 'wheels'])
      assert.deepEqual(blue[key], red[key])
  }
})

test('a bumper hit separates the cars at about 30% of the closing speed', () => {
  const sim = race(course(6450630))
  const [a, b] = sim.cars
  b.x = a.x - 1.45
  b.z = a.z
  a.vx = -10
  for (const w of a.wheels) w.speed = 10
  sim.step(idle, idle)
  assert.ok(a.contact && b.contact)
  assert.ok(a.vx - b.vx > 2.9 && a.vx - b.vx < 3.1)
})

test('slow bumper contact settles without a kick', () => {
  const sim = race(course(6450630))
  const [a, b] = sim.cars
  b.x = a.x - 1.441
  b.z = a.z
  a.vx = -0.5
  for (const w of a.wheels) w.speed = 0.5
  sim.step(idle, idle)
  assert.ok(a.contact && b.contact)
  assert.ok(Math.abs(a.vx - b.vx) < 1e-6)
})

test('a rolling start reaches the blue speed limit without exceeding it', () => {
  const sim = race(course(6450630), 1)
  const [c] = sim.cars
  Object.assign(c, { x: 6, vx: -14, gas: 1 })
  for (const w of c.wheels) w.speed = 14
  for (let i = 0; i < 120; i++) {
    sim.step(gas)
    assert.ok(Math.hypot(c.vx, c.vz) <= handling.blueSpeed + 1e-8)
  }
  assert.equal(-c.vx, handling.blueSpeed)
})

test('head-on impact rebounds without spinning even on a tile seam', () => {
  for (const x of [0, 1]) {
    const sim = race(course(6450630), 1)
    const [c] = sim.cars
    c.z += tile / 2 - 0.72 - 0.02
    Object.assign(c, { x, a: Math.PI / 2, vz: maxSpeed })
    for (const w of c.wheels) w.speed = maxSpeed
    sim.step(gas)
    assert.ok(c.wall && c.vz < -3 && c.vz >= -3.3 && Math.abs(c.yaw) < 0.01)
    const z = c.z
    run(sim, 0.05, gas)
    assert.ok(!c.wall && c.z < z - 0.05)
  }
})

test('front wheels can pull a stopped car away from a barrier in either direction', () => {
  for (const side of [-1, 1]) {
    const sim = race(course(6450630), 1)
    const [c] = sim.cars
    const initial = structuredClone(c)
    c.z += tile / 2 - 0.72 - 0.001
    Object.assign(c, { a: Math.PI / 2, vz: 1 })
    sim.step(idle)
    assert.ok(c.wall)
    run(sim, 0.4, [side, 0, 1])
    assert.ok(Math.abs(c.a - Math.PI / 2) < 0.01)
    run(sim, 0.75, [side, 1, 0])
    assert.ok((c.a - Math.PI / 2) * side > 1.2)
    assert.ok(!c.wall)
    sim.reset()
    assert.deepEqual(c, initial)
  }
})

test('holding full throttle against a wall scrubs sliding speed', () => {
  const sim = race(course(6450630), 1)
  const [c] = sim.cars
  c.z += tile / 2 - 0.46 - 0.002
  Object.assign(c, { x: 3, vx: -10, vz: 0.8 })
  for (const w of c.wheels) w.speed = 10
  run(sim, 0.5, [-0.12, 1, 0])
  assert.ok(c.wall && c.vx < 0 && Math.abs(c.vx) < 4)
})

test('a car cannot jump between adjacent hairpin arms at full speed', () => {
  const track = course(63)
  const sim = race(track, 1)
  const [car] = sim.cars
  // On this map the U runs up column 1, then back down column 2.
  const x = world(1),
    z = world(1)
  const arm = track.spans.find(
    (s, i) =>
      !s.k &&
      Math.abs(s.x - x) < 1e-6 &&
      s.z > z &&
      track.spans[i + 1]?.z < z &&
      s.angle === -Math.PI / 2,
  )
  const progress = arm.start + arm.z - z - track.start - lineOffset
  Object.assign(car, { x, z, a: 0, vx: maxSpeed, progress })
  let bounced = false
  for (let i = 0; i < 1 / dt; i++) {
    sim.step(gas)
    if (car.wall && car.vx < 0) bounced = true
    assert.ok(car.x <= x + tile / 2 - 0.72 + 1e-6)
    assert.ok(Math.abs(car.progress - progress) < 0.01)
  }
  assert.ok(bounced)
})

test('a direct run at the other arm of a U stops at the inside edge and can steer away', () => {
  const sim = race(course(0))
  const [c] = sim.cars
  Object.assign(c, { x: -8, z: 11.25, a: -Math.PI / 2, vz: -maxSpeed })
  for (let i = 0; i < 2 / dt; i++) {
    sim.step(gas, idle)
    assert.ok(c.z >= 11.25 - tile / 2 + 0.72 - 1e-6)
  }
  assert.ok(Math.abs(c.vz) < 0.1)
  run(sim, 1.2, [1, 1, 0])
  assert.ok(c.x > -7.5)
})

test('outside grass is open all the way to the cliff, with no road-edge bounce', () => {
  const track = course(6450630)
  const sim = race(track, 1)
  const [c] = sim.cars
  Object.assign(c, { x: world(2), z: world(6), a: Math.PI, vx: -maxSpeed })
  for (const wheel of c.wheels) wheel.speed = maxSpeed
  const { onRoad } = limits(track)
  assert.ok(onRoad(c.x, c.z))
  run(sim, 0.35, gas)
  assert.ok(c.x < world(1) && !onRoad(c.x, c.z) && !c.wall && c.vx < 0)
  for (let i = 0; i < 1 / dt && !c.wall; i++) sim.step(gas)
  assert.ok(c.wall && c.vx > 0)
  assert.ok(Math.abs(c.x - 0.72 + boardWidth / 2) < 1e-5)
})

test('the Palace lagoon stops a kart crossing outside grass only where there is water', () => {
  const track = course(6450630)
  for (const id of ['sf', 'downtown']) {
    const sim = race(track, 1, { theme: { id } })
    const [c] = sim.cars
    Object.assign(c, { x: world(2), z: world(2), a: -Math.PI / 2, vz: -maxSpeed })
    for (const wheel of c.wheels) wheel.speed = maxSpeed
    for (let i = 0; i < 1 / dt && !c.wall; i++) sim.step(gas)
    assert.ok(c.wall && c.vz > 0)
    if (id === 'sf') assert.ok(c.z > world(0.5) && c.z < world(1))
    else assert.ok(Math.abs(c.z - 0.72 + boardWidth / 2) < 1e-5)
  }
})

test('a grass gap between opposing arms still blocks a shortcut', () => {
  const track = course(6450630)
  const sim = race(track, 1)
  const [c] = sim.cars
  const edge = world(5) + tile / 2
  assert.equal(track.at(6, 1).kind, 'grass')
  Object.assign(c, { x: edge - 0.72, z: world(1), a: 0, vx: maxSpeed })
  for (const wheel of c.wheels) wheel.speed = maxSpeed
  sim.step(gas)
  assert.ok(!c.wall && c.x + 0.72 > edge)
  sim.step(gas)
  assert.ok(c.wall && c.vx < 0)
  assert.ok(!limits(track).onRoad(c.x + 0.415, c.z))
  assert.ok(c.x + 0.72 <= edge + tile * 0.05 + 1e-6)
})

test('wheels can roll over the curb onto grass without hitting an asphalt wall', () => {
  const track = course(6450630),
    sim = race(track, 1)
  const { onRoad } = limits(track)
  const [c] = sim.cars
  const center = c.z
  c.z += 1.12
  assert.ok(c.z + 0.306 > center + border)
  for (let t = 0; t < 90; t++) {
    sim.step(gas)
    assert.ok(onRoad(c.x, c.z))
    assert.ok(!onRoad(c.x, c.z + 0.306))
    assert.equal(c.wall, false)
    assert.ok(Math.abs(c.z - center - 1.12) < 1e-6)
  }
})

function dryLand(track) {
  const { shore } = banks(track, surfaces(track), -2)
  const deck = track.pose(track.bridge)
  return (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) > boardWidth / 2 + 1e-6) return false
    if (Math.abs(x - deck.x) < bridgeRail + 1e-5 && Math.abs(z - deck.z) <= tile * 1.5) return true
    let wet = false
    for (let i = 1; i < shore.length; i++) {
      const [u, , v] = shore[i - 1],
        [a, , b] = shore[i]
      if (v > z !== b > z && x > u + ((a - u) * (z - v)) / (b - v)) wet = !wet
    }
    return !wet
  }
}

test('two karts can cross the full deck side by side without touching a rail', () => {
  const track = course(0)
  const sim = race(track)
  const offset = bridgeAsphalt / 2
  assert.ok(2 * offset > carWidth)
  for (const [i, c] of sim.cars.entries()) {
    const distance = track.bridge - halfSpan + 0.75
    Object.assign(c, track.pose(distance, i ? offset : -offset))
    c.progress = distance - track.start - lineOffset
    c.vz = 10
    for (const w of c.wheels) w.speed = 10
  }
  const end = track.pose(track.bridge + halfSpan - 0.75).z
  for (let i = 0; i < 1 / dt && sim.cars.some((c) => c.z < end); i++) {
    sim.step(gas, gas)
    for (const c of sim.cars) assert.ok(!c.wall && !c.contact)
  }
  assert.ok(sim.cars.every((c) => c.z >= end))
})

test('all four corners stay on land or bridge in turns, collisions and all three bridge positions', () => {
  for (const seed of [9, 3015586, 6450630, 0, 674013, 10, 21]) {
    const track = course(seed),
      sim = race(track),
      safe = dryLand(track)
    for (const [i, c] of sim.cars.entries())
      Object.assign(c, track.pose(track.bridge - 1.65 - i * 1.75, i ? 0.12 : -0.12))
    for (let tick = 0; tick < 1500; tick++) {
      const t = tick * dt
      sim.step([t < 1.4 ? 0 : Math.sin(2.7 * t), 1, 0], [t < 1.4 ? 0 : Math.cos(1.4 * t), 0.85, 0])
      for (const { x, z, a } of sim.cars) {
        for (const f of [-0.72, 0.72])
          for (const s of [-0.46, 0.46])
            assert.ok(
              safe(x + f * Math.cos(a) - s * Math.sin(a), z + f * Math.sin(a) + s * Math.cos(a)),
              'escaped on seed ' + seed + ' tick ' + tick,
            )
      }
    }
  }
})
