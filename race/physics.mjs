import { lane } from './env.mjs'
import { limits } from './limits.mjs'

// At the speed limit a car moves less than 0.14 per tick, well below
// the narrowest hull dimension, even when racing toward another car.
export const dt = 1 / 180
export const laps = 3
export const lineOffset = 0.82
export const maxSpeed = 16
// Both cars use the same steering ratio. Red reaches its stop sooner.
const steeringRange = 0.66
export const handling = {
  blueSpeed: 15.5,
  redSpeed: maxSpeed,
  blueSteer: steeringRange,
  redSteer: 0.47,
}
export const lowSpeedExtraLock = 0.6
export const wheelRadius = 0.163
export const actionSpace = {
  steering: [-1, 1],
  gas: [0, 1],
  brake: [0, 1],
}
const halfLength = 0.72,
  halfWidth = 0.46
// The body side panels reach 0.308 and the tire edges reach 0.387.
// Allow 0.073 of tire overlap while keeping the full bumper length.
const racingHalfWidth = 0.35
// Unit mass in race world units. Include the wings and steered tires.
const inertia = (halfLength ** 2 + halfWidth ** 2) / 3
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const axis = (a) => ({ x: Math.cos(a), z: Math.sin(a) })
const dot = (a, b) => a.x * b.x + a.z * b.z
const cross = (a, b) => a.x * b.z - a.z * b.x

function racer(track, count, i, blueOffset, setup) {
  const blue = i === 0
  const offset = count === 1 ? 0 : blue ? blueOffset : -blueOffset
  const { x, z, a } = track.pose(track.start, offset)
  const wheels = []
  for (const side of [0.306, -0.306])
    for (const forward of [-0.4, 0.415]) wheels.push({ side, forward, speed: 0, phase: 0 })
  return {
    x,
    z,
    a,
    vx: 0,
    vz: 0,
    yaw: 0,
    steer: 0,
    gas: 0,
    color: blue ? 'blue' : 'red',
    topSpeed: blue ? setup.blueSpeed : setup.redSpeed,
    steeringLock: blue ? setup.blueSteer : setup.redSteer,
    brake: 0,
    wheels,
    progress: -lineOffset,
    lap: 0,
    finished: 0,
    wall: false,
    contact: false,
    rebound: 0,
  }
}

// Inspired by Gymnasium CarRacing's car_dynamics.py. Integrate each tire's
// rolling speed (radius * omega) and resolve slip at its own contact patch.
function drive(c, [steer, gas, brake]) {
  // A tighter turning circle at low speeds, with normal steering
  // travel above 5. This depends only on speed and the driver's input.
  const speed = Math.hypot(c.vx, c.vz)
  const extra = lowSpeedExtraLock * clamp((5 - speed) / 3, 0, 1)
  const lock = c.steeringLock + extra
  const target = clamp(steer * (steeringRange + extra), -lock, lock)
  const steerStep = 4 * dt
  c.steer += clamp(target - c.steer, -steerStep, steerStep)
  // A keyboard press builds pedal pressure over 0.32s. Bleed it off
  // faster on release so a short tap can trim speed before a corner.
  c.brake += clamp(clamp(brake, ...actionSpace.brake) - c.brake, -dt / 0.12, dt / 0.32)
  c.gas = Math.min(clamp(gas, ...actionSpace.gas), c.gas + 5 * dt)
  // Keep launch traction predictable, with enough power at high wheel
  // speeds to overcome drag at the speed limit.
  const highGear = clamp((speed - 7) / 8, 0, 1)
  const drivePower = (206 + 175 * highGear) * c.gas * (1 - c.brake)
  const f = axis(c.a),
    front = axis(c.a + c.steer)
  const drag = 0.095 + 0.018 * speed
  let fx = -drag * c.vx,
    fz = -drag * c.vz,
    torque = -0.06 * c.yaw
  const wheelMass = 0.095
  for (const w of c.wheels) {
    const rx = f.x * w.forward - f.z * w.side,
      rz = f.z * w.forward + f.x * w.side
    const vx = c.vx - c.yaw * rz,
      vz = c.vz + c.yaw * rx
    const dir = w.forward > 0 ? front : f
    const rolling = dir.x * vx + dir.z * vz
    const lateral = dir.x * vz - dir.z * vx
    // Front drive puts the same engine torque through the steered
    // contact patches, so the tires can pull into a turn from rest.
    if (w.forward > 0) w.speed += (dt * drivePower) / (wheelMass * (13 + Math.abs(w.speed)))
    const braking = (w.forward > 0 ? 9 : 7) * c.brake
    w.speed -= clamp(w.speed, (-dt * braking) / wheelMass, (dt * braking) / wheelMass)
    const thrust = 14 * (w.speed - rolling),
      corner = -24 * lateral
    // More lateral grip without raising the acceleration or braking limit.
    const grip = 15.5 / Math.max(15.5, Math.hypot(thrust, corner / 1.3))
    const x = grip * (dir.x * thrust - dir.z * corner),
      z = grip * (dir.z * thrust + dir.x * corner)
    w.speed -= (dt * grip * thrust) / wheelMass
    w.phase += (dt * w.speed) / wheelRadius
    fx += x
    fz += z
    torque += rx * z - rz * x
  }
  c.vx += dt * fx
  c.vz += dt * fz
  c.yaw += (dt * torque) / inertia
  const newSpeed = Math.hypot(c.vx, c.vz)
  if (c.brake > 0 && !drivePower && newSpeed < 0.005 && Math.abs(c.yaw) < 0.01) {
    c.vx = c.vz = c.yaw = 0
    for (const w of c.wheels) w.speed = 0
  }
  limitSpeed(c, newSpeed)
  c.x += dt * c.vx
  c.z += dt * c.vz
  c.a += dt * c.yaw
}

function limitSpeed(c, speed = Math.hypot(c.vx, c.vz)) {
  const limit = c.topSpeed
  if (speed > limit) {
    c.vx *= limit / speed
    c.vz *= limit / speed
  }
}

function box(x, z, forward, length, width) {
  return { x, z, forward, side: { x: -forward.z, z: forward.x }, length, width }
}

export function walls(track) {
  const edges = []
  function segment([x, z], [u, v]) {
    const length = Math.hypot(u - x, v - z)
    if (length < 1e-8) return
    const dir = { x: (u - x) / length, z: (v - z) / length }
    edges.push(box((x + u) / 2, (z + v) / 2, dir, length / 2, 0))
  }
  for (const [x, z, u, v] of limits(track).segments) segment([x, z], [u, v])
  return edges
}

function extent(b, n) {
  return b.length * Math.abs(dot(b.forward, n)) + b.width * Math.abs(dot(b.side, n))
}

// Separating axes for two oriented hulls, or a hull and a finite wall.
// The minimum penetration axis identifies a face on one and a corner
// (or parallel face) on the other. The contact's lever arm produces yaw.
function contact(a, b) {
  const delta = { x: a.x - b.x, z: a.z - b.z }
  if (
    Math.abs(delta.x) > a.length + a.width + b.length + b.width ||
    Math.abs(delta.z) > a.length + a.width + b.length + b.width
  )
    return
  let depth = Infinity,
    normal,
    face
  for (const obj of [a, b])
    for (const n of [obj.forward, obj.side]) {
      const d = dot(delta, n)
      const overlap = extent(a, n) + extent(b, n) - Math.abs(d)
      if (overlap <= 0) return
      if (overlap < depth) {
        depth = overlap
        normal = d >= 0 ? n : { x: -n.x, z: -n.z }
        face = obj
      }
    }
  // A flush wall hit loads the whole bumper (or flank). Apply the
  // impulse through its center, even across two adjoining tile edges.
  if (
    !b.width &&
    Math.abs(dot(normal, b.side)) > 0.99999 &&
    Math.min(Math.abs(dot(a.forward, normal)), Math.abs(dot(a.side, normal))) < 0.015
  ) {
    return { depth, normal, point: a }
  }
  const other = face === a ? b : a
  const point = { x: other.x, z: other.z }
  for (const dir of [other.forward, other.side]) {
    const r = dir === other.forward ? other.length : other.width
    const projection = dot(dir, normal)
    const offset =
      Math.abs(projection) < 0.015 ? clamp(dot(delta, dir), -r, r) : Math.sign(projection) * r
    const sign = other === a ? -1 : 1
    point.x += dir.x * offset * sign
    point.z += dir.z * offset * sign
  }
  return { depth, normal, point }
}

function resolve(a, b, { depth, normal: n, point }) {
  const arm = (c) => cross({ x: point.x - c.x, z: point.z - c.z }, n)
  const ra = arm(a),
    rb = b ? arm(b) : 0
  const vn = (c, r) => c.vx * n.x + c.vz * n.z + c.yaw * r
  const speed = vn(a, ra) - (b ? vn(b, rb) : 0)
  const mass = b ? 2 : 1
  // Give bumper hits some spring without making slow side-by-side contact jitter.
  const restitution = speed < -1 ? (b ? 0.3 : 0.14) : 0
  const impulse = (Math.max(0, -speed) * (1 + restitution)) / (mass + (ra * ra + rb * rb) / inertia)
  function apply(c, r, sign) {
    c.x += (sign * n.x * (depth + 1e-6)) / mass
    c.z += (sign * n.z * (depth + 1e-6)) / mass
    c.vx += sign * n.x * impulse
    c.vz += sign * n.z * impulse
    c.yaw += (sign * r * impulse) / inertia
  }
  apply(a, ra, 1)
  if (b) {
    a.contact = b.contact = true
    apply(b, rb, -1)
    return
  }
  // Separate the hull on impact and scrub tangential speed. Charge one
  // bounce per impact, even if several faces touch in a single tick.
  if (!a.wall) {
    const normal = a.vx * n.x + a.vz * n.z
    const tangent = a.vz * n.x - a.vx * n.z
    const hit = !a.rebound && speed < -0.15
    const maxBounce = 3.3
    const kick = hit ? Math.min(maxBounce, -0.35 * speed + 0.14 * Math.abs(tangent)) : 0
    const away = hit ? Math.max(Math.min(normal, maxBounce), kick) : Math.max(normal, 0)
    const grip = hit ? 0.72 : 0.96
    a.vx = away * n.x - grip * tangent * n.z
    a.vz = away * n.z + grip * tangent * n.x
    // A nose-first impact also unloads the driven wheels. Otherwise
    // stored tire spin immediately pushes the car back into the wall.
    const wheelGrip = hit ? grip * (1 - Math.abs(dot(axis(a.a), n))) : grip
    for (const w of a.wheels) w.speed *= wheelGrip
    if (hit) a.rebound = Math.round(0.1 / dt)
  }
  a.wall = true
}

// Project from the previous route coordinate, never from the nearest
// road in the whole map. Signed distance stays continuous at the seam.
function advance(track, c, time) {
  const before = c.progress
  for (let pass = 0; pass < 2; pass++) {
    const p = track.pose(track.start + lineOffset + c.progress)
    const dx = c.x - p.x,
      dz = c.z - p.z,
      cos = Math.cos(p.a),
      sin = Math.sin(p.a)
    const forward = dx * cos + dz * sin
    const offset = dz * cos - dx * sin
    const delta = p.k ? Math.atan2(p.k * forward, 1 - p.k * offset) / p.k : forward
    c.progress += clamp(delta, -0.36, 0.36)
    if (Math.abs(delta) < 1e-7) break
  }
  // Keep projecting the victory lap for steering, but never rescore it.
  if (c.finished) return
  c.lap = Math.max(c.lap, Math.floor(c.progress / track.length))
  if (c.lap >= laps) c.finished = time + (dt * (laps * track.length - before)) / (c.progress - before)
}

const hull = (c, width = halfWidth) => box(c.x, c.z, axis(c.a), halfLength, width)

export function race(
  track,
  count = 2,
  { blueInside = Math.imul(track.seed, 0x85ebca6b) < 0, setup = handling } = {},
) {
  if (![1, 2].includes(count)) throw new RangeError('Expected 1–2 racers')
  const edges = walls(track)
  // Positive curvature bends toward the positive lateral offset.
  const firstTurn = track.spans.find((s) => s.k && s.start > track.start) ?? track.spans[0]
  const blueOffset = Math.sign(firstTurn.k) * (blueInside ? lane : -lane)
  const cars = Array.from({ length: count }, (_, i) => racer(track, count, i, blueOffset, setup))
  let ticks = 0
  function reset() {
    ticks = 0
    cars.forEach((c, i) => Object.assign(c, racer(track, count, i, blueOffset, setup)))
  }
  // Each call advances one fixed tick. Each player supplies only
  // [steering (-1 left, +1 right), gas (0..1), brake (0..1)].
  function integrate(actions) {
    const previous = cars.map(({ x, z, a }) => ({ x, z, a }))
    for (let i = 0; i < count; i++) {
      const c = cars[i]
      c.wall = c.contact = false
      if (c.finished && !actions[i]) continue
      if (c.rebound) c.rebound--
      drive(c, actions[i])
    }
    for (let pass = 0; pass < 20; pass++) {
      let changed = false
      if (count === 2 && !cars[0].finished && !cars[1].finished) {
        const pair = contact(hull(cars[0], racingHalfWidth), hull(cars[1], racingHalfWidth))
        // When pinned between opposite rails, allow a small residual
        // tire overlap after resolving the initial impact. Otherwise
        // both cars can roll back to the same wedged pose every tick.
        const pinned = pass > 0 && cars[0].wall && cars[1].wall
        if (pair && (!pinned || pair.depth >= 0.005)) {
          resolve(cars[0], cars[1], pair)
          changed = true
        }
      }
      for (let i = 0; i < count; i++) {
        const car = cars[i]
        if (car.finished && !actions[i]) continue
        let body = hull(car)
        for (const wall of edges) {
          const hit = contact(body, wall)
          if (!hit) continue
          resolve(car, null, hit)
          body = hull(car)
          changed = true
        }
      }
      if (!changed) return
    }
    // A squeeze against a corner may not converge. Keep the last legal
    // poses rather than projecting either racer onto a nearby road.
    cars.forEach((c, i) => Object.assign(c, previous[i]))
  }
  function step(...actions) {
    const racing = cars.some((c) => !c.finished)
    integrate(actions)
    for (let i = 0; i < count; i++) {
      if (!cars[i].finished || actions[i]) advance(track, cars[i], ticks * dt)
    }
    for (const c of cars) if (c.contact) limitSpeed(c)
    if (racing) ticks++
  }
  return {
    blueInside: count === 2 && blueInside,
    cars,
    reset,
    step,
    get time() {
      return ticks * dt
    },
  }
}
