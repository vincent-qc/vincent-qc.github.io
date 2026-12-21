import { createInterface } from 'node:readline'
import { match } from './match.mjs'
import { motor } from './student.mjs'
import { routes, prep, end } from './world.mjs'
import { visible } from '../recurrent/env.mjs'

const point = (x, z) => ({ x, z, yaw: 0, width: 0 })
const pad = (a, n) => Array.from({ length: n }, (_, i) => a[i] ?? null)
function episode(seed) {
  let bots
  const game = match(seed, { scatter: 'quad', student: () => [0, 1].map((i) => () => bots[i]()) })
  const { sim, result } = game,
    { w } = sim
  const anchors = [point(0, 0), ...pad(w.pieces, 7), ...pad(w.stones, 8)]
  const initial = structuredClone(w.pieces)
  function observe() {
    const objects = [...anchors, ...w.ramps]
    return [
      sim.tick / prep,
      ...w.actors.flatMap((a) => [a.x / 12.5, a.z / 12.5]),
      ...objects.flatMap((p) =>
        p
          ? [1, p.x / 12.5, p.z / 12.5, Math.sin(p.yaw), Math.cos(p.yaw), p.width / 8, +!!p.lock]
          : Array(7).fill(0),
      ),
    ]
  }
  function advance(actions) {
    bots = actions.map(([index, anchor, side, u, v, turn], i) => {
      const base = anchors[anchor],
        p = anchors[index]
      const scale = anchor ? 6 : 12.5
      const x = scale * Math.tanh(u),
        z = scale * Math.tanh(v),
        c = Math.cos(base.yaw),
        s = Math.sin(base.yaw)
      const target = {
        x: base.x + x * c + z * s,
        z: base.z - x * s + z * c,
        yaw: base.yaw + (Math.PI * Math.tanh(turn)) / 2,
      }
      const job = { ...target, p, inward: side ? 1 : -1 }
      const seat = index
        ? {
            x: target.x + job.inward * 1.7 * Math.sin(target.yaw),
            z: target.z + job.inward * 1.7 * Math.cos(target.yaw),
          }
        : target
      const act = motor(sim, i, { jobs: index ? [job] : [], seat })
      return () => (sim.tick % (prep / 3) === prep / 3 - 1 ? { op: 'release' } : act())
    })
    for (let t = 0; t < prep / 3; t++) game.step()
    if (sim.tick < prep) return observe()
    const moved = w.pieces.filter(
      (p, i) => p.lock && Math.hypot(initial[i].x - p.x, initial[i].z - p.z) > 0.5,
    ).length
    const closed = (overrides) => [2, 3].every((i) => routes({ ...w, ...overrides }, i).closed)
    const built = !!moved && result.closed && !closed({ pieces: w.pieces.filter((p) => !p.lock) })
    const stone = built && !closed({ stones: [] })
    // Marginal occlusion around the two actual hiders, regardless of enclosure shape.
    const bare = { ...w, pieces: w.pieces.filter((p) => !p.lock) }
    let cover = 0
    for (const a of w.actors.slice(0, 2))
      for (let j = 0; j < 32; j++) {
        const theta = (j * Math.PI) / 16
        const b = { x: a.x + 8 * Math.cos(theta), z: a.z + 8 * Math.sin(theta), y: 0 }
        if (visible(bare, a, b) && !visible(w, a, b)) cover += 1 / 64
      }
    while (sim.tick < end) game.step()
    const reward = 2 * result.hidden + cover + 2 * Number(built) + 0.25 * Math.min(moved, 2)
    return {
      reward,
      moved,
      cover,
      built,
      stone,
      fort: built && result.both,
      hidden: result.hidden,
      won: result.won,
    }
  }
  return { observe, advance }
}
let games
for await (const line of createInterface({ input: process.stdin })) {
  const msg = JSON.parse(line)
  if (msg.seeds) games = msg.seeds.map(episode)
  console.log(JSON.stringify(games.map((g, i) => (msg.seeds ? g.observe() : g.advance(msg[i])))))
}
