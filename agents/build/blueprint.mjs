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
        // Penalize drag paths that sweep a hedge through fixed scenery.
        const blocked = stock.map((piece, i) => {
          const goal = goals[i]
          const delta = wrap(2 * (goal.yaw - piece.yaw)) / 2
          let hits = 0
          for (let k = 1; k < 10; k++) {
            const f = k / 10
            const pose = box({
              ...piece,
              x: piece.x + (goal.x - piece.x) * f,
              z: piece.z + (goal.z - piece.z) * f,
              yaw: piece.yaw + delta * f,
            })
            if (solids.some((s) => clearance(pose, s) < 0)) hits++
          }
          return hits / 9
        })
        const guide =
          4 * closed -
          (type === 2 ? -2 : 0) -
          8 * (blocked[0] + blocked[1]) -
          1.3 * gap -
          0.62 * delay -
          0.2 * Math.min(...cost)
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
          ...blocked,
          dist(p, goals[0]) + dist(q, goals[1]) < 14 ? 1 : 0,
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
  return options
    .sort((a, b) => b.guide - a.guide)
    .filter((o) => o.guide >= options[0].guide - 2)
    .slice(0, 12)
}

// Approach an inside grip. All motion after grabbing is through the Matter joint.
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x))
function offset(p, u, v) {
  return {
    x: p.x + u * Math.cos(p.yaw) + v * Math.sin(p.yaw),
    z: p.z - u * Math.sin(p.yaw) + v * Math.cos(p.yaw),
  }
}
function drive(a, d, speed, angular) {
  const k = Math.min(5, speed / (dist(a, d) || 1))
  return { x: (d.x - a.x) * k, z: (d.z - a.z) * k, angular }
}
export function constructionTeam(w, plan, engine) {
  const crew = w.actors.slice(0, 2)
  const state = crew.map((a, i) => {
    const p = plan.stock[i],
      goal = plan.goals[i]
    const seat = plan.seats.slice().sort((x, y) => dist(x, goal) - dist(y, goal))[0]
    return { p, goal, seat }
  })
  function move(a, t) {
    const j = state[a.id],
      { p, goal, seat } = j
    if (p.lock) return drive(a, seat, 2)
    if (!a.held) {
      const side = Math.sign(local(goal, seat).z)
      const along = local(goal, seat).x
      if (!j.grip || t % 8 === 0) {
        const paths = flood({ ...w, actors: [...crew, a] }, 0.36, false)
        let best = Infinity
        for (const sign of [1, -1]) {
          const q = offset(p, sign * along, sign * side * 1.72)
          const yaw = goal.yaw + (sign === 1 ? 0 : Math.PI)
          const cost = paths.cost(q) + 3 * Math.abs(wrap(yaw - p.yaw)) + (paths.accessible(q) ? 0 : 50)
          if (cost < best) {
            best = cost
            j.grip = q
            j.yaw = yaw
          }
        }
        j.next = paths.waypoint(j.grip)
      }
      if (
        dist(a, j.grip) < 0.44 &&
        local(p, a).gap <= 1.45 &&
        engine.action(a, 'grab', null, p) === 'Holding'
      ) {
        j.last = t
        j.best = Infinity
        j.next = null
        return {}
      }
      return drive(a, dist(a, j.grip) < 2 || !j.next ? j.grip : j.next, 4.9)
    }
    const angle = wrap(j.yaw - p.yaw),
      d = dist(p, goal)
    if (d < 0.34 && Math.abs(angle) < 0.14) {
      engine.action(a, 'lock', null, p)
      return {}
    }
    const error = d + Math.abs(angle)
    if (error < j.best - 0.18) {
      j.best = error
      j.last = t
    }
    if (t - j.last > 22) {
      engine.release(a, undefined, false)
      j.grip = null
      return {}
    }
    const angular = Math.max(-1, Math.min(1, angle * 2.4))
    const cmd = drive(p, goal, 4.8, angular)
    cmd.x += 1.7 * angular * (a.z - p.z)
    cmd.z -= 1.7 * angular * (a.x - p.x)
    return cmd
  }
  return { move, complete: () => state.every((j) => j.p.lock) }
}
