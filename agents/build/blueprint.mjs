// Joint options for the original Quad. Never add, resize or move a spawn.
import { north } from '../../little-worlds/fort.mjs'
import { local, core } from '../../little-worlds/physics.mjs'
import { clearance, flood } from './arena.mjs'
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const hall = north.map((p) => ({ ...p, width: p.w, depth: p.d, yaw: 0 }))
const box = (p) => ({ ...p, width: core(p)[0], depth: core(p)[1] })
const scoreCost = (a, p, goal) => dist(a, p) / 4 + dist(p, goal) / 3.5
export function blueprints(w) {
  const options = []
  const solids = [...w.stones, ...w.ramps, ...hall]
  function offer(center, goals, seats, type) {
    if (seats.some((a) => solids.some((p) => local(p, a).gap < 1.15))) return
    const bySeat = []
    for (const p of w.pieces)
      for (const q of w.pieces) {
        if (p === q) continue
        const stock = [p, q]
        const walls = goals.map((g, i) => ({ ...stock[i], ...g, lock: 'blue' }))
        const blocks = walls.map(box)
        if (clearance(...blocks) < 0 || blocks.some((b) => solids.some((s) => clearance(b, s) < 0)))
          continue
        if (seats.some((a) => blocks.some((p) => local(p, a).gap < 1.15))) continue
        const other = w.pieces.filter((x) => !stock.includes(x))
        if (
          other.some(
            (x) =>
              seats.some((a) => local(x, a).gap < 1.15) || blocks.some((b) => clearance(b, box(x)) < 0),
          )
        )
          continue
        const gap = stock.reduce((s, p, i) => s + Math.max(0, goals[i].span - p.width), 0)
        const preview = { ...w, pieces: walls, actors: [...seats, ...w.actors.slice(2)] }
        const closed = +flood(preview, 0.35).closed
        const cost = stock.map((x, i) => scoreCost(w.actors[i], x, goals[i]))
        const delay = Math.max(...cost)
        const separation = dist(p, q)
        const guide =
          4 * closed - (type === 2 ? 2.2 : 0) - 1.3 * gap - 0.62 * delay - 0.2 * Math.min(...cost)
        const features = [
          1,
          closed,
          gap / 4,
          delay / 10,
          Math.min(...cost) / 10,
          separation / 20,
          dist(w.actors[0], center) / 25,
          dist(center, w.ramps[0]) / 25,
          +(type === 0),
          +(type === 1),
          +(type === 2),
          p.width / 5,
          q.width / 5,
          +!!p.yaw,
          +!!q.yaw,
          +(center.x > 0),
          +(center.z > 0),
          dist(w.actors[0], p) / 20,
          dist(w.actors[1], q) / 20,
          dist(p, goals[0]) / 20,
          dist(q, goals[1]) / 20,
          0,
          0,
          0,
        ]
        bySeat.push({ center, goals, seats, stock, guide, features, type })
      }
    bySeat.sort((a, b) => b.guide - a.guide)
    options.push(...bySeat.slice(0, 2))
  }
  for (const p of w.stones) {
    const sx = Math.sign(p.x),
      sz = Math.sign(p.z)
    if (p.yaw) {
      const c = { x: sx * 10.48, z: p.z }
      offer(
        c,
        [-1, 1].map((s) => ({ x: sx * 10.26, z: p.z + s * 2.395, yaw: 0, span: 4.45 })),
        [-1, 1].map((s) => ({ x: c.x + s * 0.849, z: c.z + s * 0.785 })),
        0,
      )
    } else {
      const c = { x: p.x, z: sz * 10.265 }
      offer(
        c,
        [-1, 1].map((s) => ({ x: p.x + s * 2.395, z: sz * 10.22, yaw: Math.PI / 2, span: 4.85 })),
        [-1, 1].map((s) => ({ x: c.x + s * 0.76, z: c.z + s * 1.02 })),
        1,
      )
    }
  }
  // Two sides of the arena can also serve as anchors where the corner is clear.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const c = { x: sx * 10.45, z: sz * 10.45 }
      offer(
        c,
        [
          { x: sx * 10.24, z: sz * 7.73, yaw: 0, span: 4.35 },
          { x: sx * 7.73, z: sz * 10.24, yaw: Math.PI / 2, span: 4.35 },
        ],
        [
          { x: sx * 11.28, z: sz * 9.58 },
          { x: sx * 9.58, z: sz * 11.28 },
        ],
        2,
      )
    }
  return options.sort((a, b) => b.guide - a.guide).slice(0, 12)
}

// Move on the ground with Matter collision checks. Carry the low hedge
// overhead so its ends cannot jam against each obstacle along the route.
export function constructionTeam(w, plan, engine) {
  const crew = w.actors.slice(0, 2)
  const state = crew.map((a, i) => ({ a, p: plan.stock[i], goal: plan.goals[i], phase: 0 }))
  const center = plan.center
  function navigate(j, dest, t) {
    const { a } = j
    if (dist(a, dest) < 1.8) j.next = dest
    else if (t % 4 === 0 || !j.next || dist(a, j.next) < 0.5) {
      const map = { ...w, pieces: w.pieces.filter((p) => !p.lifted), actors: [...crew, a] }
      const paths = flood(map, 0.42, false)
      j.next = paths.waypoint(dest) ?? dest
    }
    const x = j.next.x - a.x,
      z = j.next.z - a.z
    const k = Math.min(6, (j.phase === 1 ? 3.55 : 4.75) / (Math.hypot(x, z) || 1))
    return { x: x * k, z: z * k }
  }
  function pickup(j, t) {
    const { p, a } = j
    if (local(p, a).gap < 1.43 && engine.lift(a, p)) {
      j.phase = 1
      j.next = null
      j.since = t
      return {}
    }
    if (!j.grip || t % 12 === 0) {
      const paths = flood(
        { ...w, pieces: w.pieces.filter((p) => !p.lifted), actors: [...crew, a] },
        0.42,
        false,
      )
      let best = Infinity
      for (const s of [-1, 1])
        for (const along of [0, -0.32, 0.32]) {
          const u = p.width * along,
            v = s * 1.76
          const q = {
            x: p.x + u * Math.cos(p.yaw) + v * Math.sin(p.yaw),
            z: p.z - u * Math.sin(p.yaw) + v * Math.cos(p.yaw),
          }
          if (Math.max(Math.abs(q.x), Math.abs(q.z)) > 11.32 || !paths.accessible(q)) continue
          const cost = paths.cost(q) + dist(q, center) * 0.25
          if (cost < best) {
            j.grip = q
            best = cost
          }
        }
    }
    return navigate(j, j.grip ?? p, t)
  }
  function move(a, t) {
    const j = state[a.id],
      { p, goal } = j
    if (!j.phase) return pickup(j, t)
    const other = state[1 - a.id]
    if (j.phase === 3) return {}
    if (
      (!j.seat || state.every((m) => m.phase === 1 && dist(m.a, center) < 3.4)) &&
      dist(a, center) < 3.5
    ) {
      const seats = plan.seats
      const pairs = [seats, [...seats].reverse()]
      if (plan.type !== 2)
        for (const pair of pairs.slice()) pairs.push(pair.map((q) => ({ ...q, x: 2 * center.x - q.x })))
      const cost = ([x, y]) => dist(x, a) + dist(y, other.a)
      ;[j.seat, other.seat] = pairs.sort((x, y) => cost(x) - cost(y))[0]
      j.next = other.next = null
    }
    const dest = j.seat ?? center
    if (
      j.phase === 1 &&
      state.every((m) => m.phase && m.seat && dist(m.a, m.seat) < 0.12) &&
      t - j.since > 5 &&
      state.every((m) => local(box({ ...m.p, ...m.goal }), a).gap > 1.15)
    ) {
      j.phase = 2
      j.since = t
    }
    if (j.phase === 2) {
      if (t - j.since >= 7 && engine.plant(a, p, goal)) {
        j.phase = 3
        return {}
      }
      if (t - j.since < 7) return {}
    }
    return navigate(j, dest, t)
  }
  function animate(t) {
    for (const j of state) {
      if (!j.p.lifted) continue
      const { a, p, goal } = j
      const u = j.phase === 2 ? Math.min(1, (t - j.since) / 7) : 0
      const rise = j.phase === 2 ? 1 : Math.min(1, (t - j.since) / 5)
      const mix = (x, y) => x + (y - x) * u
      p.x = mix(p.origin.x + (a.x - p.origin.x) * rise, goal.x)
      p.z = mix(p.origin.z + (a.z - p.origin.z) * rise, goal.z)
      p.yaw = mix(p.origin.yaw, goal.yaw)
      p.altitude = (2.1 + a.id * 1.05) * Math.min(1, rise * 2, 2 * (1 - u))
    }
  }
  function finish() {
    for (const { a, p, goal } of state) if (p.lifted) engine.dropLoose(a, p, goal)
  }
  return { move, animate, finish, complete: () => state.every((j) => j.phase === 3) }
}
