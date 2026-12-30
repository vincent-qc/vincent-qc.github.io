import { lane, tile } from './env.mjs'
import { carWidth } from './tiles.mjs'
import { limits } from './limits.mjs'

// At the speed limit a car moves less than 0.14 per tick, well below
// the narrowest hull dimension, even when racing toward another car.
export const dt = 1 / 180
export const laps = 3
export const lineOffset = 0.82
export const maxSpeed = 18
// Both cars use the same steering ratio. Red reaches its stop sooner.
export const steeringRange = 0.66
export const handling = {
  blueSpeed: 16.5,
  redSpeed: maxSpeed,
  redDrive: 1.02,
  redBrake: 1.15,
  trailingBoost: 1.5,
  slipstream: true,
  blueSteer: steeringRange,
  redSteer: 0.47,
}
export const lowSpeedExtraLock = 0.52
export const wheelRadius = 0.163
export const actionSpace = {
  steering: [-1, 1],
  gas: [0, 1],
  brake: [0, 1],
}
export const carLength = 1.44
const halfLength = carLength / 2,
  halfWidth = carWidth / 2
// Cover the 0.81 rear wing, 0.78 front bumper and straight tires.
// Keep the extra steering sweep clearance for scenery and guard rails.
export const carBodyWidth = 0.82
const racingHalfWidth = carBodyWidth / 2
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
    commands: null,
    gas: 0,
    color: blue ? 'blue' : 'red',
    topSpeed: blue ? setup.blueSpeed : setup.redSpeed,
    driveScale: blue ? 1 : (setup.redDrive ?? 1),
    brakeScale: blue ? 1 : (setup.redBrake ?? 1),
    steeringLock: blue ? setup.blueSteer : setup.redSteer,
    brake: 0,
    wheels,
    progress: -lineOffset,
    lap: 0,
    finished: 0,
    grass: 0,
    wall: false,
    obstacle: null,
    contact: false,
    rebound: 0,
    draft: 0,
  }
}

// Lateral wake strength is measured in kart body widths. Leave a full
// kart of passing clearance while retaining three quarters of the tow.
export function wakeStrength(offset) {
  const widths = Math.abs(offset) / carBodyWidth
  if (widths <= 0.5) return 1
  if (widths <= 1) return 1 - 0.5 * (widths - 0.5)
  if (widths <= 1.5) return 0.75 - 0.8 * (widths - 1)
  return Math.max(0, 0.7 * (2 - widths))
}

// Require both proximity along the course and alignment in the leader's
// wake. Parallel roads on opposite sides of a hairpin do not share a draft.
function wake(c, ahead) {
  const gap = ahead.progress - c.progress
  if (gap < 2 * halfLength || gap > 2 * tile) return 0
  const f = axis(ahead.a)
  const dx = ahead.x - c.x,
    dz = ahead.z - c.z
  const along = dx * f.x + dz * f.z
  const side = Math.abs(dx * f.z - dz * f.x)
  if (along < 1.2 || Math.cos(c.a - ahead.a) < 0.92) return 0
  const speed = Math.min(c.vx * f.x + c.vz * f.z, ahead.vx * f.x + ahead.vz * f.z)
  return clamp((speed - 5) / 4, 0, 1) * clamp((2 * tile - gap) / 2, 0, 1) * wakeStrength(side)
}

// Build in the wake and carry momentum for up to one second on pulling out.
function draft(c, ahead, enabled) {
  if (!enabled || c.finished || ahead.finished || c.wall || c.contact) return 0
  const target = wake(c, ahead)
  return c.draft + clamp(target - c.draft, -dt, dt / 0.24)
}

// Both the controller and steering rack use the same low-speed extension.
export function extraLock(speed) {
  return lowSpeedExtraLock * clamp((5 - speed) / 3, 0, 1)
}

// Inspired by Gymnasium CarRacing's car_dynamics.py. Integrate each tire's
// rolling speed (radius * omega) and resolve slip at its own contact patch.
function drive(c, [steer, gas, brake], limit) {
  // A tighter turning circle at low speeds, with normal steering
  // travel above 5. This depends only on speed and the driver's input.
  const speed = Math.hypot(c.vx, c.vz)
  const extra = extraLock(speed)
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
  const pull = c.draft * (1 - c.brake)
  const drivePower =
    c.driveScale * 1.35 * (1 + 0.35 * pull) * (206 + 175 * highGear) * c.gas * (1 - c.brake)
  const f = axis(c.a),
    front = axis(c.a + c.steer)
  const drag = 0.095 + 0.018 * speed * (1 - 0.85 * pull)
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
    const braking = c.brakeScale * 1.15 * (w.forward > 0 ? 9 : 7) * c.brake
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
  limitSpeed(c, limit, newSpeed)
  c.x += dt * c.vx
  c.z += dt * c.vz
  c.a += dt * c.yaw
}

// Count the fraction of the kart off the paved surface, including partial excursions.
function offRoadFraction(c, onRoad) {
  const cos = Math.cos(c.a),
    sin = Math.sin(c.a)
  let off = 0
  for (const w of c.wheels) {
    if (!onRoad(c.x + w.forward * cos - w.side * sin, c.z + w.forward * sin + w.side * cos)) off++
  }
  return off / c.wheels.length
}

// Apply one surface multiplier to the current cap, including any draft.
// Partial and full excursions never compound across wheels or physics ticks.
function surfaceLimit(cap, grass) {
  return grass === 0 ? cap : cap * (grass === 1 ? 0.85 : 0.9)
}

function limitSpeed(c, limit, speed = Math.hypot(c.vx, c.vz)) {
  if (speed > limit) {
    c.vx *= limit / speed
    c.vz *= limit / speed
  }
}

function box(x, z, forward, length, width) {
  return { x, z, forward, side: { x: -forward.z, z: forward.x }, length, width }
}

export function walls(track, theme) {
  const edges = []
  function segment([x, z], [u, v]) {
    const length = Math.hypot(u - x, v - z)
    if (length < 1e-8) return
    const dir = { x: (u - x) / length, z: (v - z) / length }
    edges.push(box((x + u) / 2, (z + v) / 2, dir, length / 2, 0))
  }
  const { segments, solids } = limits(track, theme)
  for (const [x, z, u, v] of segments) segment([x, z], [u, v])
  for (const { x, z, width, depth, type } of solids) {
    const solid = box(x, z, { x: 1, z: 0 }, width / 2, depth / 2)
    solid.type = type
    edges.push(solid)
  }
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
    (b.type || (!b.width && Math.abs(dot(normal, b.side)) > 0.99999)) &&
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
  if (c.lap >= laps)
    c.finished = time + (dt * (laps * track.length - before)) / (c.progress - before)
}

const hull = (c, width = halfWidth) => box(c.x, c.z, axis(c.a), halfLength, width)

export function race(
  track,
  count = 2,
  { blueInside = Math.imul(track.seed, 0x85ebca6b) < 0, setup = handling, theme } = {},
) {
  if (![1, 2].includes(count)) throw new RangeError('Expected 1–2 racers')
  let edges = walls(track, theme)
  let { onRoad } = limits(track, theme)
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
      c.obstacle = null
      if (c.finished && !actions[i]) continue
      if (c.rebound) c.rebound--
      drive(c, actions[i], surfaceLimit(caps[i], c.grass))
    }
    for (let pass = 0; pass < 20; pass++) {
      let changed = false
      if (count === 2) {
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
        let body = hull(car)
        for (const wall of edges) {
          const hit = contact(body, wall)
          if (!hit) continue
          if (wall.type) car.obstacle = wall.type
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
  // Sample unwrapped distances together so laps and the order of integration
  // cannot swap the bonus. Fade it out as the trailing kart draws level.
  const caps = cars.map((c) => c.topSpeed)
  function step(...actions) {
    const racing = cars.some((c) => !c.finished)
    if (count === 2) {
      const [blue, red] = cars
      const gap = (red.progress - blue.progress) / tile
      const boost = blue.finished || red.finished ? 0 : (setup.trailingBoost ?? 0)
      blue.draft = draft(blue, red, setup.slipstream)
      red.draft = draft(red, blue, setup.slipstream)
      // Use the stronger allowance. The two bonuses never stack.
      caps[0] = blue.topSpeed + Math.max(boost * clamp(gap, 0, 1), 4 * blue.draft)
      caps[1] = red.topSpeed + Math.max(boost * clamp(-gap, 0, 1), 4 * red.draft)
    }
    integrate(actions)
    for (let i = 0; i < count; i++) {
      const c = cars[i]
      if (!c.finished || actions[i]) advance(track, c, ticks * dt)
      // Sample once at the resolved pose for both physics and training.
      const previousGrass = c.grass
      c.grass = offRoadFraction(c, onRoad)
      if (c.contact || c.grass > previousGrass) limitSpeed(c, surfaceLimit(caps[i], c.grass))
    }
    if (racing) ticks++
  }
  return {
    blueInside: count === 2 && blueInside,
    cars,
    setTheme(next) {
      edges = walls(track, next)
      onRoad = limits(track, next).onRoad
      // A new neighborhood can replace open grass with a solid landmark.
      // Signal a new grid only if the current poses are no longer legal.
      if (cars.some((c) => edges.some((e) => contact(hull(c), e)))) {
        reset()
        return true
      }
      return false
    },
    reset,
    step,
    get time() {
      return ticks * dt
    },
  }
}
