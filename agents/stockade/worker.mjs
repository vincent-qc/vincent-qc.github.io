import { createInterface } from 'node:readline'
import { world, prep, end } from './world.mjs'
import { builders, choose, measure } from './control.mjs'
import { match } from './match.mjs'
import { local } from '../../little-worlds/physics.mjs'

const ops = [undefined, 'grab', 'release', 'lock']
function observe(sim, i) {
  const { w } = sim,
    a = w.actors[i],
    b = w.actors[1 - i],
    near = sim.nearest(a)
  const rel = (p) => [(p.x - a.x) / 10, (p.z - a.z) / 10]
  const vel = (p) => {
    const v = sim.motion(p)
    return [v.x / 5, v.z / 5, v.turn]
  }
  const canGrab = !a.held && near && !near.lock && !near.held && local(near, a).gap <= 1.45
  return [
    i,
    sim.tick / prep,
    a.x / 10,
    a.z / 10,
    ...vel(a),
    ...rel(b),
    ...vel(b),
    +!!b.held,
    ...w.pieces.flatMap((p) => [
      ...rel(p),
      Math.sin(p.yaw),
      Math.cos(p.yaw),
      p.width / 8,
      ...vel(p),
      local(p, a).gap / 10,
      +!!p.lock,
      +(p.held === a),
      +(p.held === b),
      +(p === near),
    ]),
    +!!canGrab,
    +!!a.held,
    +!!a.held,
  ]
}
function demo(seed) {
  const scatter = seed % 4 !== 0
  const sim = world(seed, scatter)
  const bots = builders(sim, choose(seed, scatter, 8).teams)
  const data = [[], []]
  for (let t = 0; t < prep; t++) {
    const cmds = bots.map((f) => f())
    cmds.forEach(({ x = 0, z = 0, angular = 0, op }, i) =>
      data[i].push([
        ...observe(sim, i),
        x / 5.4,
        z / 5.4,
        Math.max(-1, Math.min(1, angular)),
        ops.indexOf(op),
      ]),
    )
    sim.step(cmds)
  }
  const m = measure(sim.w)
  return m.closed && m.locks === 4 && !m.seen ? data : null
}
const send = (x) => console.log(JSON.stringify(x))
let games, actions
for await (const line of createInterface({ input: process.stdin })) {
  const msg = JSON.parse(line)
  if (msg.seed !== undefined) {
    send(demo(msg.seed))
    continue
  }
  if (msg.start) {
    games = Array.from({ length: msg.n }, (_, j) =>
      match(msg.start + j, {
        student: () =>
          [0, 1].map((i) => () => {
            const [x, z, angular, op] = actions[j * 2 + i]
            return { x: x * 5.4, z: z * 5.4, angular, op: ops[op] }
          }),
      }),
    )
  } else {
    actions = msg
    games.forEach((g) => g.step())
  }
  if (games[0].sim.tick === prep) {
    for (const g of games) while (g.sim.tick < end) g.step()
    send(games.map((g) => g.result))
  } else send(games.flatMap((g) => [observe(g.sim, 0), observe(g.sim, 1)]))
}
