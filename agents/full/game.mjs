import { create, north } from '../../little-worlds/fort.mjs'
import { physics, local } from '../../little-worlds/physics.mjs'
import { memory } from './actor.mjs'
import { rng } from '../game.mjs'
const S = 12.5 / 3,
  radius = 0.215 * S,
  half = 3 * S
export const prep = 96,
  end = 240,
  dt = 0.075
function layout(random) {
  const w = create()
  Object.assign(w, {
    limit: half,
    actorRadius: radius,
    reach: 0.315 * S,
    maxSpeed: 13 * S,
    driveBlend: 0.08,
    turnRate: 9,
    stones: [],
    pieces: [],
    ramps: [],
  })
  const uniform = (a, b) => a + (b - a) * random()
  const integer = (a, b) => Math.floor(uniform(a, b + 1))
  const rooms = [[-2.9, -2.9, 2.9, 2.9]]
  const total = integer(1, 4)
  while (rooms.length < total) {
    rooms.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))
    const r = rooms.shift(),
      i = r[2] - r[0] > r[3] - r[1] ? 0 : r[2] - r[0] < r[3] - r[1] ? 1 : integer(0, 1),
      j = 1 - i
    if (r[i + 2] - r[i] < 2.4) break
    const split = uniform(r[i] + 1.2, r[i + 2] - 1.2),
      door = uniform(r[j] + 0.5, r[j + 2] - 0.5)
    const a = r.slice(),
      b = r.slice()
    a[i + 2] = b[i] = split
    rooms.push(a, b)
    for (const [l, h] of [
      [r[j], door - 0.28],
      [door + 0.28, r[j + 2]],
    ]) {
      const mid = (l + h) / 2
      w.stones.push({
        x: (i ? mid : split) * S,
        z: (i ? split : mid) * S,
        width: (h - l) * S,
        depth: 0.14 * S,
        yaw: i ? 0 : Math.PI / 2,
        fixed: true,
      })
    }
  }
  const hall = north.map((p) => ({ ...p, width: p.w, depth: p.d, yaw: 0 }))
  if (
    w.stones.some((p) =>
      hall.some(
        (h) =>
          Math.abs(p.x - h.x) < (h.width + (p.yaw ? p.depth : p.width)) / 2 &&
          Math.abs(p.z - h.z) < (h.depth + (p.yaw ? p.width : p.depth)) / 2,
      ),
    )
  )
    return layout(random)
  w.hall = hall
  const taken = [...w.stones, ...hall]
  function place(width, depth, near) {
    for (let n = 0; n < 1500; n++) {
      const x = near && n < 200 ? near.x + uniform(-0.55, 0.55) * S : uniform(-half, half)
      const z = near && n < 200 ? near.z + uniform(-0.55, 0.55) * S : uniform(-half, half)
      if (Math.abs(x) + width / 2 > half - 0.25 || Math.abs(z) + depth / 2 > half - 0.25) continue
      if (
        taken.some(
          (p) =>
            Math.abs(x - p.x) < (width + (p.yaw ? p.depth : p.width)) / 2 + 0.12 &&
            Math.abs(z - p.z) < (depth + (p.yaw ? p.width : p.depth)) / 2 + 0.12,
        )
      )
        continue
      taken.push({ x, z, width, depth })
      return { x, z }
    }
    return null
  }
  const count = integer(3, 9),
    long = integer(3, count),
    aligned = integer(0, long)
  for (let i = 0; i < count + 2; i++) {
    const ramp = i >= count
    const width = S * (ramp ? 0.5 : i >= long ? 0.5 : i < aligned ? 1.65 : 0.18)
    const depth = S * (ramp ? 0.5 : i >= long ? 0.5 : i < aligned ? 0.18 : 1.65)
    const pose = place(width, depth)
    if (!pose) return layout(random)
    const piece = {
      ...pose,
      w: width,
      d: depth,
      width,
      depth,
      yaw: 0,
      angle: 0,
      stair: ramp,
      wedge: ramp,
      held: null,
      lock: null,
      tipInset: 0.04,
      lightweight: true,
    }
    if (ramp) w.ramps.push(piece)
    else w.pieces.push(piece)
  }
  for (const a of w.actors) {
    const pose = place(2 * radius, 2 * radius, a.id % 2 ? w.actors[a.id - 1] : null)
    if (!pose) return layout(random)
    Object.assign(a, pose, { phi: 0, heading: 0, spin: 0 })
  }
  return w
}

function ray(a, p, dx, dz) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw),
    x = p.x - a.x,
    z = p.z - a.z
  const u = c * dx - s * dz || 1e-10,
    v = s * dx + c * dz || 1e-10
  const m = (x * c - z * s) / u,
    n = (x * s + z * c) / v
  const r = Math.abs(p.width / (2 * u)),
    t = Math.abs(p.depth / (2 * v))
  const lo = Math.max(0, m - r, n - t)
  return lo < Math.min(m + r, n + t) ? lo : Infinity
}
function sample(logits, random) {
  const max = Math.max(...logits),
    p = logits.map((v) => Math.exp(v - max))
  let r = random() * p.reduce((a, b) => a + b)
  for (let i = 0; i < p.length; i++) if ((r -= p[i]) <= 0) return i
  return p.length - 1
}
export function game(seed, predict, record) {
  const random = rng(Math.imul(seed, 2654435761)),
    w = layout(random),
    sim = physics(w)
  const objects = [...w.pieces, ...w.ramps],
    walls = [...w.hall, ...w.stones, ...objects]
  const memoryById = w.actors.map(memory)
  let tick = 0,
    hidden = 0,
    grabs = 0,
    locks = 0
  const pos = (p) => [3 + p.x / S, 3 - p.z / S, (p.y ?? 0) / S]
  function visible(a, b) {
    const x = b.x - a.x,
      z = b.z - a.z,
      d = Math.hypot(x, z)
    if (x * Math.sin(a.phi) + z * Math.cos(a.phi) < d * Math.cos((3 * Math.PI) / 8)) return false
    return !walls.some(
      (p) => p !== b && a.y < 1.4 && (b.y ?? 0) < 1.4 && ray(a, p, x / d, z / d) < d,
    )
  }
  function agent(a) {
    const v = sim.motion(a)
    return [
      ...pos(a),
      a.phi,
      v.x / S,
      -v.z / S,
      a.vy / S,
      a.spin,
      +(a.id < 2),
      Math.min(1, tick / prep),
    ]
  }
  function observe(a) {
    const entities = [],
      near = []
    for (const b of w.actors) if (b !== a && visible(a, b)) entities.push([0, agent(b)])
    for (const p of objects)
      if (visible(a, p)) {
        const v = sim.motion(p)
        entities.push([
          p.stair ? 2 : 1,
          [
            ...pos(p),
            Math.cos(p.yaw),
            Math.sin(p.yaw),
            v.x / S,
            -v.z / S,
            0,
            v.turn,
            ...(p.stair ? [0, 0, 0] : [p.width / S, p.depth / S, 0.5]),
            +(p.owner === a.id),
            +(p.lock === a.team),
            +!!p.lock,
          ],
        ])
        if (local(p, a).gap <= w.reach) near.push(p)
      }
    const rays = Array.from({ length: 30 }, (_, i) => {
      const angle = (i * Math.PI) / 15,
        dx = Math.cos(angle),
        dz = -Math.sin(angle)
      let r = Math.min(
        6 * S,
        (half - a.x * Math.sign(dx)) / (Math.abs(dx) || 1e-10),
        (half - a.z * Math.sign(dz)) / (Math.abs(dz) || 1e-10),
      )
      if (a.y < 1.4) for (const p of walls) r = Math.min(r, ray(a, p, dx, dz))
      for (const b of w.actors)
        if (b !== a) {
          const x = b.x - a.x,
            z = b.z - a.z,
            t = x * dx + z * dz,
            h = radius ** 2 - (x * dz - z * dx) ** 2
          if (t > 0 && h > 0) r = Math.min(r, Math.max(0, t - Math.sqrt(h)))
        }
      return r / S
    })
    return { own: agent(a), rays, entities, near }
  }
  function step() {
    const commands = w.actors.map((a) => {
      const obs = observe(a),
        y = predict(obs, memoryById[a.id])
      const [x, z, turn] = [0, 11, 22].map((i) => (sample(y.slice(i, i + 11), random) - 5) / 5)
      const command = {
        x: x * 9 * S,
        z: -z * 9 * S,
        angular: turn,
        pull: sample(y.slice(33, 35), random),
        lock: sample(y.slice(35), random),
        near: obs.near,
      }
      if (record)
        record(tick, a.id, memoryById[a.id].features, [
          x * 5 + 5,
          z * 5 + 5,
          turn * 5 + 5,
          command.pull,
          command.lock,
        ])
      return command
    })
    for (const a of w.actors) {
      const cmd = commands[a.id]
      if (tick < prep && a.id >= 2) {
        commands[a.id] = {}
        continue
      }
      a.spin = cmd.angular * 9
      a.phi += dt * a.spin
      if (a.held && !cmd.pull) sim.release(a, null, false)
      for (const p of cmd.near) {
        if ((p.held && p.held !== a) || (a.held && a.held !== p)) continue
        if (cmd.lock && !p.lock) {
          if (sim.action(a, 'lock', null, p) === 'Locked') {
            p.owner = a.id
            locks++
          }
        } else if (!cmd.lock && p.lock === a.team) {
          sim.action(a, 'lock', null, p)
          delete p.owner
        }
      }
      if (cmd.pull && !a.held) {
        const p = cmd.near
          .filter((p) => !p.held && !p.lock)
          .sort((p, q) => local(p, a).gap - local(q, a).gap)[0]
        if (p && sim.action(a, 'grab', null, p) === 'Holding') grabs++
      }
    }
    sim.step(dt, commands)
    for (const a of w.actors) a.heading = a.phi
    const seen = w.actors.slice(2).some((a) => w.actors.slice(0, 2).some((b) => visible(a, b)))
    if (tick >= prep && !seen) hidden++
    tick++
    return { tick, hidden, grabs, locks, seen }
  }
  return { w, step }
}
