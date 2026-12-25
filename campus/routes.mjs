import { bodyClearance } from './bodies.mjs'
import { sequence, rememberChoice, prepare, context } from './temporal.mjs'
import { network, nearest, field, route, clearBody } from './graph.mjs'
import {
  level,
  move,
  observe,
  fieldOfView,
  rayCount,
  seekerRange,
} from './layout.mjs'
import {
  seconds,
  frames,
  turnRate,
  nextYawRate,
  speedFor,
  advance,
  stallFraction,
  hiderFlagReward,
  tileIndex,
  contactCost,
  impactCost,
} from './game.mjs'
import { tile } from '../race-themes/grid.mjs'

export const routeControl = 'waypoints-v2'
export const choices = 10,
  features = 54
export const routeSpeed = (role) =>
  speedFor(role) * (role === 'seeker' ? 1.1 : 1)
const dt = seconds / frames
const clamp = (x, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x))
const distance = (p, q) => Math.hypot(p.x - q.x, p.z - q.z, p.y - q.y)
const directions = Array.from({ length: 8 }, (_, i) => [
  Math.sin((i * Math.PI) / 4),
  Math.cos((i * Math.PI) / 4),
])
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// Round the nearest quarter-second boundary to the 50 Hz physics clock.
const interval = 1 / (4 * dt)
export const planTick = (t) =>
  Math.round(Math.round(t / interval) * interval) === t

// Offer locally distinct continuations plus prefixes of graph paths toward
// observed targets. None of these paths is executed until selected by PPO.
function options(net, origin, targets) {
  const { nodes } = net
  const paths = []
  function add(path) {
    if (path.length < 2 || paths.some((q) => q.at(-1) === path.at(-1))) return
    paths.push(path)
  }
  for (const target of targets) add(route(net, origin, target, 5))
  for (const [dx, dz] of directions) {
    const path = [nodes[origin]]
    for (let step = 0; step < 4; step++) {
      const a = path.at(-1)
      let best = 0.15,
        pick
      for (const { id, cost } of net.edges[a.id]) {
        const b = nodes[id],
          score = ((b.x - a.x) * dx + (b.z - a.z) * dz) / cost
        if (score > best) {
          best = score
          pick = b
        }
      }
      if (!pick) break
      path.push(pick)
    }
    add(path)
  }
  if (!paths.length) paths.push([nodes[origin]])
  return paths
}

function progress(f, a, b) {
  const d = f.distance[a] - f.distance[b]
  return Number.isFinite(d) ? clamp(d / 4) : 0
}
const close = (d) => 1 / (1 + d / tile)

const memorySeconds = 2
// Use the same bodies and occlusion in the spectator cone and the actor.
export function sightReadings(p, opponents, hiders, points) {
  const seeking = p.role === 'seeker'
  const halfAngle = (fieldOfView(p.role) * Math.PI) / 360
  const objects = opponents.filter(
    (q) =>
      q.caught ||
      (Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.heading)) <=
        halfAngle + 1e-9 &&
        (!seeking || Math.hypot(q.x - p.x, q.z - p.z) <= seekerRange)),
  )
  if (!seeking) objects.push(...hiders.filter((q) => q.caught))
  const hitIds = new Uint8Array(rayCount)
  return {
    objects,
    hitIds,
    readings: observe(p, p.heading, p.role, objects, points, hitIds),
  }
}

// Only a ray hit can refresh a track. Keep a frozen, per-observer snapshot
// so neither the route proposals nor the scores can follow an unseen target.
export function scan(g, p, retention = memorySeconds) {
  const opponents = p.role === 'seeker' ? g.hiders : g.seekers
  const { objects, hitIds, readings } = sightReadings(p, opponents, g.hiders)
  const visible = new Set()
  const rays = new Float32Array(12)
  for (let i = 0; i < rayCount; i++) {
    const bin = Math.floor((i * 6) / rayCount)
    const proximity = close(readings.distances[i])
    rays[bin] = Math.max(rays[bin], proximity)
    if (hitIds[i]) {
      visible.add(objects[hitIds[i] - 1])
      rays[6 + bin] = Math.max(rays[6 + bin], proximity)
    }
  }
  p.tracks = opponents.map((q, i) => {
    if (q.caught) return null
    if (visible.has(q)) return { x: q.x, y: q.y, z: q.z, time: g.time }
    const last = p.tracks?.[i]
    return last && g.time - last.time < retention ? last : null
  })
  return { enemies: p.tracks.filter(Boolean), rays }
}

export function menu(g, p, retention = memorySeconds) {
  const net = network(g),
    origin = nearest(p, net),
    seeker = p.role === 'seeker'
  const { enemies, rays } = scan(g, p, retention)
  const ally = (seeker ? g.seekers : g.hiders).find((q) => q !== p)
  const ids = enemies.map((q) => nearest(q, net))
  const rivals = ids.map((id) => field(net, id))
  const target = seeker ? null : nearest(g.coin, net)
  const coin = seeker ? null : field(net, target)
  let paths = options(net, origin, seeker ? ids : [target])
  // Check the turn from the player's current heading into the first leg.
  // Reversing may be unavoidable after a sleeper closes a narrow passage.
  if (paths.length > 1) {
    const clear = paths.filter((path) => {
      const q = path[1]
      const angle = wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.heading)
      const steps = Math.ceil(Math.abs(angle) / 0.35)
      for (let k = 1; k <= steps; k++) {
        if (!clearBody(p, p.heading + (angle * k) / steps, 0.04)) return false
      }
      return true
    })
    if (clear.length) paths = clear
  }
  // When a teammate blocks a narrow approach, offer alternatives before
  // both dragons commit to the same space. Never consult hidden opponents.
  if (ally && !ally.caught && distance(p, ally) < 2.6) {
    const limit = Math.min(0.12, bodyClearance(p, p, ally))
    const open = paths.filter((path) => {
      let prev = p
      for (const q of path.slice(1)) {
        if (bodyClearance(prev, q, ally) < limit - 1e-6) return false
        prev = q
      }
      return true
    })
    if (open.length) paths = open
  }
  const current = Math.min(...rivals.map((f) => f.distance[origin]))
  const a = net.nodes[origin]
  const data = new Float32Array(choices * features)
  const sin = Math.sin(p.heading),
    cos = Math.cos(p.heading)
  const dxAlly = ally ? ally.x - p.x : 0,
    dzAlly = ally ? ally.z - p.z : 0
  const team = ally
    ? [
        1,
        Number(ally.caught),
        (dxAlly * cos - dzAlly * sin) / (8 * tile),
        (dxAlly * sin + dzAlly * cos) / (8 * tile),
        (ally.y - p.y) / level,
        (ally.vx * cos - ally.vz * sin) / routeSpeed(p.role),
        (ally.vx * sin + ally.vz * cos) / routeSpeed(p.role),
        Math.cos(ally.heading - p.heading),
      ]
    : Array(8).fill(0)
  const ages = [0, 1].map((i) =>
    enemies[i] ? 1 - (g.time - enemies[i].time) / memorySeconds : 0,
  )
  for (const [j, path] of paths.entries()) {
    const first = path[1] ?? a,
      b = path.at(-1)
    const dx = b.x - p.x,
      dz = b.z - p.z,
      len = Math.hypot(dx, dz) || 1
    const bearing = Math.atan2(first.x - p.x, first.z - p.z) - p.heading
    const goal = Math.min(...rivals.map((f) => f.distance[b.id]))
    const nearestNow = Math.min(...enemies.map((q) => distance(p, q)))
    const nearestEnd = Math.min(...enemies.map((q) => distance(b, q)))
    let room = b.room
    for (const point of path) room = Math.min(room, point.room)
    const d = goal - current
    const targetDist = coin?.distance[origin]
    // Rows share a scorer. The first feature also masks padding in PPO.
    // Motion and clearance, opponent progress, then coin, team, memory and ray features.
    data.set(
      [
        1,
        Math.cos(bearing),
        Math.sin(bearing),
        (sin * dx + cos * dz) / len,
        (cos * dx - sin * dz) / len,
        p.speed / routeSpeed(p.role),
        p.yawRate / turnRate,
        clamp(len / 4),
        room / tile,
        b.room / tile,
        p.y / level,
        (b.y - p.y) / level,
        Number.isFinite(d) ? clamp(-d / 4) : 0,
        close(current),
        close(goal),
        enemies.length ? clamp((nearestNow - nearestEnd) / 4) : 0,
        close(nearestNow),
        close(nearestEnd),
        ...[0, 1].flatMap((i) =>
          rivals[i]
            ? [
                progress(rivals[i], origin, b.id),
                close(rivals[i].distance[origin]),
              ]
            : [0, 0],
        ),
        enemies.length ? (enemies[0].y - p.y) / level : 0,
        stallFraction(p),
        coin ? progress(coin, origin, b.id) : 0,
        coin ? close(targetDist) : 0,
        coin ? close(coin.distance[b.id]) : 0,
        coin ? clamp((distance(p, g.coin) - distance(b, g.coin)) / 4) : 0,
        coin ? (g.coin.y - p.y) / level : 0,
        Number(!!coin), // Preserve the former timer slot as flag presence.
        ally ? close(distance(b, ally)) : 0,
        ally && coin ? close(coin.distance[nearest(ally, net)]) : 0,
        ...team,
        ...ages,
        ...rays,
      ],
      j * features,
    )
  }
  const tokens = sequence(p, data, paths.length, features, 8 * tile, level)
  return { paths, data, origin, coin, current, rivals, tokens, player: p }
}

export function logits(model, m) {
  if (model.blocks) prepare(model)
  const [hidden, output] = model.actor ?? model
  const modulation = model.blocks ? context(model, m.tokens) : null
  const scores = []
  for (let j = 0; j < m.paths.length; j++) {
    let sum = output.bias[0],
      k = 0
    for (let h = 0; h < hidden.bias.length; h++) {
      let u = hidden.bias[h]
      for (let f = 0; f < features; f++)
        u += hidden.weight[k++] * m.data[j * features + f]
      sum += Math.tanh(u) * (output.weight[h] + (modulation?.[h] ?? 0))
    }
    scores.push(sum)
  }
  return scores
}
export function choose(model, m, rand, temp) {
  const scores = logits(model, m),
    max = Math.max(...scores)
  const selected = (index, logp) => {
    if (model.blocks) rememberChoice(m, index, features)
    return { index, path: m.paths[index], logp }
  }
  if (temp === 0) {
    const index = scores.indexOf(max)
    return selected(index, 0)
  }
  if (!(temp > 0)) throw new RangeError('Invalid route temperature')
  const mass = scores.map((x) => Math.exp((x - max) / temp))
  const total = mass.reduce((a, b) => a + b)
  let r = rand() * total,
    j = 0
  while (j + 1 < mass.length && r >= mass[j]) r -= mass[j++]
  return selected(j, Math.log(mass[j] / total))
}

// Follow the first leg and look through aligned nodes. Brake before sharp
// turns and pivot if necessary. Movement and contact still use drive().
function nearSleeper(p, q, sleeper) {
  return (
    sleeper &&
    bodyClearance(p, q, sleeper) < Math.min(0.1, bodyClearance(p, p, sleeper))
  )
}
// Between replans the dragon can pass a waypoint and leave its arrival
// radius. Keep following the outgoing segment instead of turning back.
function reached(p, a, b) {
  const tolerance = 0.37
  if (distance(p, a) < tolerance) return true
  if (
    p.y < Math.min(a.y, b.y) - tolerance ||
    p.y > Math.max(a.y, b.y) + tolerance
  )
    return false
  const dx = b.x - a.x,
    dz = b.z - a.z
  const x = p.x - a.x,
    z = p.z - a.z
  return (
    x * dx + z * dz > 0 &&
    Math.abs(x * dz - z * dx) < tolerance * Math.hypot(dx, dz)
  )
}
export function follow(p, path, sleeper) {
  let i = 1
  if (path.length === 1 || nearSleeper(p, path[1], sleeper)) i = 0
  while (
    i < path.length - 1 &&
    reached(p, path[i], path[i + 1]) &&
    !nearSleeper(p, path[i + 1], sleeper)
  )
    i++
  let target = path[i],
    dx = target.x - p.x,
    dz = target.z - p.z
  let length = Math.hypot(dx, dz)
  while (i + 1 < path.length && length < 1.6) {
    const b = path[i + 1],
      ux = b.x - target.x,
      uz = b.z - target.z
    if (
      nearSleeper(p, b, sleeper) ||
      ux * dx + uz * dz < 0.88 * length * Math.hypot(ux, uz)
    )
      break
    target = b
    i++
    dx = b.x - p.x
    dz = b.z - p.z
    length = Math.hypot(dx, dz)
  }
  const angle = wrap(Math.atan2(dx, dz) - p.heading)
  const steer = clamp((angle - 0.07 * p.yawRate) * 2.5)
  const cap = routeSpeed(p.role)
  let targetSpeed = cap * clamp((1.48 - Math.abs(angle)) / 0.94, 0, 1)
  if (i + 1 < path.length) {
    const b = path[i + 1],
      next = wrap(
        Math.atan2(b.x - target.x, b.z - target.z) - Math.atan2(dx, dz),
      )
    if (Math.abs(next) > 0.65)
      targetSpeed = Math.min(targetSpeed, 1.1 + length * 2.3)
  }
  // Reserve enough space to brake when a route stops at a wall or
  // dead-end. A fresh plan may turn away before we actually stop.
  if (i === path.length - 1)
    targetSpeed = Math.min(
      targetSpeed,
      Math.sqrt(19 * Math.max(0, length - 0.1)),
    )
  if (path.length === 1 && length < 0.25) targetSpeed = 0
  // Before committing momentum to a bend, check the predicted braking arc
  // using the same stair, glass and wall collision tests as the game.
  if (p.speed > 1.4 && targetSpeed >= p.speed - 0.7) {
    const probe = {
      x: p.x,
      y: p.y,
      z: p.z,
      fenceUp: p.fenceUp,
      bridgeRight: p.bridgeRight,
      hallsSwapped: p.hallsSwapped,
    }
    let heading = p.heading,
      yaw = p.yawRate
    const ahead = (p.speed * p.speed) / (2 * (cap / 0.32)) + 0.095 * p.speed
    for (let d = 0; d < ahead; d += 0.16) {
      const ds = Math.min(0.16, ahead - d),
        time = ds / p.speed
      yaw = nextYawRate(yaw, steer, time)
      heading += yaw * time
      const dx = Math.sin(heading) * ds,
        dz = Math.cos(heading) * ds
      const x = probe.x + dx,
        z = probe.z + dz
      if (
        move(probe, dx, dz) ||
        probe.x !== x ||
        probe.z !== z ||
        !clearBody(probe, heading, 0.04)
      ) {
        targetSpeed = Math.min(targetSpeed, p.speed - 1)
        break
      }
    }
  }
  const pedal = clamp(0.8 / 2.8 + (targetSpeed - p.speed) * 1.7)
  return [steer, pedal]
}

export function replan(g, policy, rand) {
  return g.players.map((p) => {
    if (p.caught) return null
    const retention = policy.retentionByRole
      ? policy.retentionByRole[p.role]
      : policy.retention
    const m = menu(g, p, retention)
    return choose(policy.models[p.role], m, rand, policy.temperature).path
  })
}
export function execute(g, paths) {
  const sleeper = g.hiders[0].caught
    ? g.hiders[0]
    : g.hiders[1].caught
      ? g.hiders[1]
      : null
  advance(
    g,
    g.players.map((p, i) => (p.caught ? null : follow(p, paths[i], sleeper))),
    routeSpeed,
  )
}
const cost = (p) => contactCost * p.contactTime + impactCost * p.impactSpeed

const tileBonus = { init: 0.1, gamma: 0.5 }
// Keep training history out of observations and replay state. Each match
// creates fresh seekers, so history survives rollout batches only within a round.
const patrols = new WeakMap()
export function patrolReward(p, searching) {
  if (p.role !== 'seeker') return 0
  const tile = tileIndex(p)
  const history = patrols.get(p)
  if (!history) {
    patrols.set(p, { recent: [tile], visits: new Map() })
    return 0
  }
  const { recent, visits } = history
  if (recent[0] === tile) return 0
  // A tile leaves this list after three distinct other tiles. A quick
  // return refreshes its cooldown without consuming another bonus.
  const index = recent.indexOf(tile)
  if (index >= 0) recent.splice(index, 1)
  recent.unshift(tile)
  if (recent.length > 3) recent.pop()
  if (!searching || index >= 0) return 0
  const count = visits.get(tile) ?? 0
  visits.set(tile, count + 1)
  return tileBonus.init * tileBonus.gamma ** count
}

export function rolloutStep(g, paths, menus) {
  const t = g.time,
    net = network(g)
  const before = g.players.map((p) => [p.coins, cost(p), p.caught, p.x, p.z])
  // Register the spawn tile without paying for it.
  const patrol = g.players.map((p) => patrolReward(p, false))
  // Check actual crossings, including short visits between planning ticks.
  // Use the same visible and remembered targets as the current decision.
  do {
    execute(g, paths)
    for (let i = 0; i < g.players.length; i++) {
      const p = g.players[i]
      if (p.role === 'seeker')
        patrol[i] += patrolReward(p, menus[i].rivals.length === 0)
    }
  } while (!g.done && !planTick(g.ticks))
  const elapsed = g.time - t
  return g.players.map((p, i) => {
    const [coins, c, asleep, x, z] = before[i]
    if (asleep) return 0
    const m = menus[i],
      end = nearest(p, net)
    const travel = Math.hypot(p.x - x, p.z - z)
    let reward =
      c -
      cost(p) -
      0.36 * Math.max(0, elapsed - travel / 2) -
      elapsed * stallFraction(p)
    // Compare against the same observed targets at both ends of this action.
    const remaining = Math.min(...m.rivals.map((f) => f.distance[end]))
    const gain = m.current - remaining
    if (p.role === 'seeker') {
      reward += patrol[i]
      reward += 0.4 * (Number.isFinite(gain) ? gain : 0) - 0.1 * elapsed
      for (let k = 0; k < 2; k++)
        if (!before[k][2] && g.hiders[k].caught) reward += 3
    } else {
      reward += hiderFlagReward(p, coins, t, g.time) - (p.caught ? 2 : 0)
      reward += 0.3 * 4 * progress(m.coin, m.origin, end)
      if (Number.isFinite(gain)) reward -= 0.07 * gain
    }
    return reward
  })
}
