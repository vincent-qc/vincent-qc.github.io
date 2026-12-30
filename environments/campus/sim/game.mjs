import { bodyContact, dragonHeight } from './bodies.mjs'
import { restingSpot } from './routing.mjs'
import { chooseLayout } from './variant.mjs'
import { fieldOfView } from './vision.mjs'
import { size, tile } from '../../lib/sim/grid.mjs'
import {
  eye,
  groundHeight,
  level,
  line,
  move,
  radius,
  rollCornerProps,
  layouts,
  layoutFor,
  layoutIndex,
} from './layout.mjs'
export const tagRadius = 0.75 * tile
export const speedFor = () => 4
export const seconds = 0.1
export const frames = 5
export const turnRate = 2 * Math.PI
const steeringTime = 0.1
const clamp = (x) => Math.max(-1, Math.min(1, x))

// Preserve the old 240°/s slope near center while letting full steering
// reach 360°/s. Movement and clearance probes use the same response.
export function nextYawRate(yaw, steer, dt) {
  const s = clamp(steer)
  const target = (turnRate * s * (2 + s * s)) / 3
  return yaw + (target - yaw) * (1 - Math.exp(-dt / steeringTime))
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, a.y - b.y)
const cosLimit = Math.cos((fieldOfView('seeker') * Math.PI) / 360)

// Segment from eye to eye, including the vertical slab of the bridge.
export function canTag(s, h) {
  if (h.caught || distance(s, h) > tagRadius) return false
  const dx = h.x - s.x,
    dz = h.z - s.z,
    dy = h.y - s.y
  const length = Math.hypot(dx, dz)
  if (
    dx * Math.sin(s.heading) + dz * Math.cos(s.heading) <
    length * cosLimit - 1e-9
  )
    return false
  for (const b of layoutFor(s).solids) {
    if (b.top < Math.min(s.y, h.y) + eye || b.bottom > Math.max(s.y, h.y) + eye)
      continue
    let lo = 0,
      hi = 1
    for (const [v, d, min, max] of [
      [s.x, dx, b.x, b.X],
      [s.z, dz, b.z, b.Z],
      [s.y + eye, dy, b.bottom, b.top],
    ]) {
      if (!d) {
        if (v < min || v > max) {
          hi = -1
          break
        }
      } else {
        const a = (min - v) / d,
          c = (max - v) / d
        lo = Math.max(lo, Math.min(a, c))
        hi = Math.min(hi, Math.max(a, c))
      }
    }
    if (lo <= hi) return false
  }
  for (const t of layoutFor(s).trees) {
    const u = Math.max(
      0,
      Math.min(
        1,
        ((t.x - s.x) * dx + (t.z - s.z) * dz) / (length * length || 1),
      ),
    )
    if (
      s.y + eye + dy * u <= t.height &&
      Math.hypot(t.x - s.x - dx * u, t.z - s.z - dz * u) <= t.crownRadius
    )
      return false
  }
  return true
}

export const coinReward = 3
export const hiderTagCost = 2.5
export const hiderTimeCost = 0.05 // per active second
export function hiderFlagReward(h, previousCoins, start, now) {
  // A tag can occur partway through a decision. Stop charging at that tick.
  return (
    coinReward * (h.coins - previousCoins) -
    hiderTimeCost * ((h.at ?? now) - start)
  )
}
export const impactCost = 0.65 // at top speed
export const contactCost = 1.2 // per second in contact
export const pickupRadius = radius + 0.34

// Keep entire ground cells clear of buildings, stair footprints and tree crowns.
// The elevated bridge leaves the ground tile beneath it available.
const balcony = { x: line(6), y: level, z: line(2) }
function spawnSites({ solids, trees }) {
  const groundTiles = []
  const flatTiles = []
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = line(i),
        X = line(i + 1),
        z = line(j),
        Z = line(j + 1)
      if (
        solids.some(
          (b) =>
            b.bottom < dragonHeight && b.X > x && b.x < X && b.Z > z && b.z < Z,
        )
      )
        continue
      if (
        trees.some(
          (t) =>
            Math.hypot(
              Math.max(x - t.x, 0, t.x - X),
              Math.max(z - t.z, 0, t.z - Z),
            ) < t.crownRadius,
        )
      )
        continue
      const cx = line(i + 0.5),
        cz = line(j + 0.5)
      const site = { x: cx, y: groundHeight(cx, cz), z: cz }
      groundTiles.push(site)
      // Each ramp occupies just half a tile, ending exactly at its center.
      if (groundHeight(x, cz) === site.y && groundHeight(X, cz) === site.y)
        flatTiles.push(site)
    }

  // One entry per tile. All four Gates tiles share the same pickup point.
  const flagTiles = [...flatTiles, ...Array(4).fill(balcony)]
  const quadrant = (p) => Number(p.x >= 0) + 2 * Number(p.z >= 0)
  const quadrants = Array.from({ length: 4 }, (_, q) =>
    [...groundTiles, balcony].filter((p) => quadrant(p) === q),
  )

  return { quadrants, flagTiles }
}
const spawnTables = layouts.map(spawnSites)
const sitesFor = (p) => spawnTables[layoutIndex(p)]
function clearSites(sites, cornerProps) {
  if (!cornerProps?.length) return sites
  return sites.filter(
    (s) => !cornerProps.some((t) => t.x === s.x && t.z === s.z),
  )
}
// Count diagonal neighbors as one step. The Gates intersection touches four
// cells, so use the nearest of those cells, regardless of elevation.
const cell = (v) => Math.floor(v / tile + size / 2)
export const tileIndex = (p) => cell(p.z) * size + cell(p.x)
const atGates = (p) => p.x === balcony.x && p.z === balcony.z
export function tileDistance(a, b) {
  const aSpan = Number(atGates(a)),
    bSpan = Number(atGates(b))
  const dx = cell(a.x) - cell(b.x),
    dz = cell(a.z) - cell(b.z)
  return Math.max(0, dx - aSpan, -dx - bSpan, dz - aSpan, -dz - bSpan)
}

function spawnCoin(g) {
  g.coinSeed = (Math.imul(1664525, g.coinSeed) + 1013904223) >>> 0
  const available = clearSites(sitesFor(g).flagTiles, g.cornerProps).filter(
    (site) =>
      site !== g.coin &&
      tileDistance(site, g.seeker) >= 2 &&
      g.players.every((p) => distance(site, p) > pickupRadius),
  )
  const roll = g.coinSeed / 2 ** 32
  g.coin = available[Math.floor(roll * available.length)]
}

export function match(rand, options = {}) {
  const layout = chooseLayout(rand, options)
  const { cornerProps = rollCornerProps(rand) } = options
  // Draw quadrants without replacement so sparse quadrants get equal turns.
  const remaining = sitesFor(layout).quadrants.map((q) =>
    clearSites(q, cornerProps),
  )
  function drawSite(...placed) {
    const index = Math.floor(rand() * remaining.length)
    const [sites] = remaining.splice(index, 1)
    const spaced = (site) => placed.every((p) => tileDistance(site, p) >= 2)
    // The first hider must leave a legal site in either remaining quadrant.
    const legal = sites.filter(
      (site) =>
        spaced(site) &&
        (placed.length !== 1 ||
          remaining.every((quad) =>
            quad.some((q) => spaced(q) && tileDistance(q, site) >= 2),
          )),
    )
    if (!legal.length) throw new Error('No legal spawn in selected quadrant')
    return legal[Math.floor(rand() * legal.length)]
  }
  function spawnPlayer(role, site) {
    return {
      ...site,
      ...layout,
      cornerProps,
      role,
      heading: rand() * 2 * Math.PI,
      speed: 0,
      yawRate: 0,
      vx: 0,
      vz: 0,
      caught: false,
      coins: 0,
      contactTime: 0,
      lastContact: -Infinity,
      impacts: 0,
      fastImpacts: 0,
      impactSpeed: 0,
      positions: new Float64Array(2 * longWindow),
      decisions: 0,
    }
  }
  const seeker = spawnPlayer('seeker', drawSite())
  const first = spawnPlayer('hider', drawSite(seeker))
  const hiders = [first, spawnPlayer('hider', drawSite(seeker, first))]
  const g = {
    ...layout,
    cornerProps,
    coinSeed: Math.floor(rand() * 2 ** 32),
    seekers: [seeker],
    end: null,
    ticks: 0,
    players: [...hiders, seeker],
    hiders,
    seeker,
    time: 0,
    done: false,
  }
  spawnCoin(g)
  return g
}

const brakeTime = 0.32
const longWindow = Math.round(2 / seconds)

// Store pre-action positions for the stall penalty and the route observation.
function recordPosition(p) {
  const i = 2 * (p.decisions % longWindow)
  p.positions[i] = p.x
  p.positions[i + 1] = p.z
  p.decisions++
}

// Steering and a signed pedal are held for one decision. Neutral coasts.
// Turning in place lets a dragon escape even when its nose touches a wall.
export function drive(
  p,
  role,
  [steer, pedal],
  dt,
  sleepers = [],
  max = speedFor(role),
) {
  p.yawRate = nextYawRate(p.yawRate, steer, dt)
  p.heading += p.yawRate * dt
  // Full acceleration takes 0.5s, braking 0.32s and coasting to rest 1.25s.
  const throttle = clamp(pedal)
  const accel =
    throttle > 0 ? 2.8 * throttle - 0.8 : (1 / brakeTime - 0.8) * throttle - 0.8
  const next = Math.min(max, Math.max(0, p.speed + max * accel * dt))
  const step = (p.speed + next) * 0.5 * dt
  const x = p.x,
    z = p.z
  const contact = move(
    p,
    Math.sin(p.heading) * step,
    Math.cos(p.heading) * step,
    sleepers,
  )
  p.vx = (p.x - x) / dt
  p.vz = (p.z - z) / dt
  // An impact removes blocked motion so it cannot accumulate behind a wall.
  p.speed =
    step > 0 ? next * Math.min(1, Math.hypot(p.x - x, p.z - z) / step) : 0
  return contact
}

// Propose everyone's motion first, then project overlapping pairs apart.
// All corrections go through terrain collision, including steps and glass.
// Sleeper positions are fixed. A blocked partner transfers its share to the
// other dragon on subsequent passes.
function resolveBodies(players, before, dt) {
  let touched = 0
  const push = (p, nx, nz, d) => {
    if (!p.caught) move(p, nx * d, nz * d)
  }
  for (let pass = 0; pass < 10; pass++) {
    let changed = false
    for (let i = 0; i < players.length; i++)
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i],
          b = players[j]
        if (a.caught && b.caught) continue
        const hit = bodyContact(a, b)
        if (!hit) continue
        changed = true
        touched |= (1 << i) | (1 << j)
        const { nx, nz, depth } = hit
        const d = Math.min(0.12, depth + 0.005)
        push(a, nx, nz, b.caught ? d : d / 2)
        push(b, -nx, -nz, a.caught ? d : d / 2)
      }
    if (!changed) break
  }
  if (!touched) return
  // On a jammed landing, roll back only unresolved poses. Restoring one
  // can touch a third player, so propagate until the set stops growing.
  let reset = 0
  for (let k = 0; k < players.length; k++) {
    const old = reset
    for (let i = 0; i < players.length; i++)
      for (let j = i + 1; j < players.length; j++) {
        if (!bodyContact(players[i], players[j])) continue
        for (const index of [i, j]) {
          const p = players[index]
          if (p.caught || reset & (1 << index)) continue
          const { x, y, z, heading } = before[index]
          Object.assign(p, { x, y, z, heading })
          p.yawRate = 0
          reset |= 1 << index
        }
      }
    if (reset === old) break
  }
  players.forEach((p, i) => {
    if (p.caught || !((touched | reset) & (1 << i))) return
    p.vx = (p.x - before[i].x) / dt
    p.vz = (p.z - before[i].z) / dt
    // Do not carry momentum into a stationary obstacle or inherit a shove.
    p.speed = Math.min(
      p.speed,
      Math.max(0, p.vx * Math.sin(p.heading) + p.vz * Math.cos(p.heading)),
    )
  })
}

export function advance(g, actions, speedLimit = speedFor) {
  if (g.done) return
  const dt = seconds / frames
  const before = g.players.map(({ x, y, z, heading }) => ({ x, y, z, heading }))
  for (let i = 0; i < g.players.length; i++) {
    const p = g.players[i]
    if (p.caught) continue
    const max = speedLimit(p.role)
    if (g.ticks % frames === 0) recordPosition(p)
    const speed = p.speed / max
    const contact = drive(p, p.role, actions[i], dt, [], max)
    if (contact) {
      // Treat contacts within 0.2 s as one impact, including corner chatter.
      if (g.ticks - p.lastContact > Math.round((0.2 * frames) / seconds)) {
        p.impacts++
        if (speed > 0.75) p.fastImpacts++
        p.impactSpeed += speed
      }
      p.lastContact = g.ticks
      p.contactTime += seconds / frames
    }
  }
  resolveBodies(g.players, before, dt)
  g.time = ++g.ticks * (seconds / frames)
  for (const h of g.hiders)
    if (g.seekers.some((s) => canTag(s, h))) {
      h.caught = true
      h.speed = h.yawRate = h.vx = h.vz = 0
      h.at = g.time
    }
  if (g.hiders.every((h) => h.caught)) {
    g.done = true
    g.end = 'tagged'
    return
  }
  // Ease into the curl over the same half-second as the sleep animation.
  // A passing player can interrupt the slide but can't be pushed by it.
  for (const h of g.hiders) {
    if (!h.caught) continue
    if (h.at === g.time) h.settle = restingSpot(h, g.players)
    const s = h.settle
    if (!s) continue
    const t = Math.min(1, s.progress + dt / 0.52)
    const u = t * t * (3 - 2 * t)
    const x = s.x + u * s.dx,
      z = s.z + u * s.dz
    const next = { ...h, x, z }
    if (g.players.some((a) => a !== h && bodyContact(next, a))) continue
    s.progress = t
    h.x = x
    h.z = z
    if (t === 1) h.settle = null
  }
  // An uncollected flag stays in place indefinitely.
  for (const h of g.hiders) {
    if (
      h.caught ||
      (h.y !== g.coin.y && (h.y > 0 || g.coin.y > 0)) ||
      distance(h, g.coin) > pickupRadius
    )
      continue
    h.coins++
    spawnCoin(g)
    break
  }
}


// Apply only during training. Allow short pauses to brake and turn, then
// taper the cost away as the dragon moves a quarter tile over a second.
export function stallFraction(p) {
  const window = Math.round(1 / seconds)
  if (p.decisions < window || p.caught) return 0
  const i = 2 * ((p.decisions - window) % longWindow)
  const d = Math.hypot(p.x - p.positions[i], p.z - p.positions[i + 1])
  return Math.max(0, 1 - d / (tile * 0.25))
}
