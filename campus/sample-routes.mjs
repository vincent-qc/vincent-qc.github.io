import { windowSize, tokenSize } from './temporal.mjs'
import { createInterface } from 'node:readline'
import { random } from '../ski/env.mjs'
import { match } from './game.mjs'
import { menu, choose, rolloutStep, choices, features } from './routes.mjs'
const rand = random(+process.argv[2]),
  games = []
const width = choices * features + windowSize * tokenSize
function collect({ models, steps, count, retention }) {
  const stride = width + 4,
    data = new Float32Array(count * (steps + 1) * 3 * stride)
  let k = 0
  for (let i = 0; i < count; i++) {
    let g = games[i] ?? match(rand)
    for (let t = 0; t <= steps; t++) {
      const base = k,
        menus = [],
        paths = []
      for (const p of g.players) {
        if (p.caught) {
          menus.push(null)
          paths.push(null)
          data[k + width + 3] = 2
        } else {
          const m = menu(g, p, retention)
          menus.push(m)
          data.set(m.data, k)
          let offset = k + width - m.tokens.length * tokenSize
          for (const token of m.tokens) {
            data.set(token, offset)
            offset += tokenSize
          }
          if (t < steps) {
            const a = choose(models[p.role], m, rand, 1)
            paths.push(a.path)
            data[k + width] = a.index
            data[k + width + 1] = a.logp
          }
        }
        k += stride
      }
      if (t === steps) break
      const r = rolloutStep(g, paths, menus)
      for (let j = 0; j < g.players.length; j++) {
        const at = base + j * stride + width + 2
        if (data[at + 1] === 2) continue
        data[at] = r[j]
        data[at + 1] = g.players[j].caught || g.done ? 1 : 0
      }
      if (g.done) g = match(rand)
    }
    games[i] = g
  }
  return Buffer.from(data.buffer)
}
for await (const line of createInterface({ input: process.stdin })) {
  if (!process.stdout.write(collect(JSON.parse(line))))
    await new Promise((r) => process.stdout.once('drain', r))
}
