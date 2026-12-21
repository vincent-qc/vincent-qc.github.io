import fs from 'node:fs'
import { createInterface } from 'node:readline'
import { actor } from './actor.mjs'
import { game, prep, end } from './game.mjs'

// Actor observation, behavior logits, action, reward, critic state, initial h/c.
const stride = 420 + 512
for await (const line of createInterface({ input: process.stdin })) {
  const { files, seeds } = JSON.parse(line)
  const policies = files.map(path => {
    const b = fs.readFileSync(path)
    return actor(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
  })
  const rows = new Float32Array(seeds.length * end * 4 * stride)
  seeds.forEach((seed, j) => {
    let at = j * end * 4 * stride
    const predict = (obs, state) => {
      rows.set(obs.own, at)
      rows.set(obs.rays, at + 10)
      const next = [0, 3, 12]
      for (const [kind, values] of obs.entities) {
        const i = next[kind]++
        rows[at + 40 + i] = 1
        rows.set(values, at + 54 + (i < 3 ? i * 10 : 30 + (i - 3) * 15))
      }
      if ((at / stride >> 2) % 16 === 0) {
        rows.set(state.h, at + 420)
        rows.set(state.c, at + 676)
      }
      const logits = policies[obs.own[8] ? 0 : 1](obs, state)
      rows.set(logits, at + 249)
      return logits
    }
    const { w, step } = game(seed, predict, (t, id, _, actions) => {
      rows.set(actions, at + 286)
      // Unmasked pre-action world, never passed to predict.
      let k = at + 292
      rows[k++] = t / end
      for (const a of w.actors) {
        rows.set([a.x/12, a.z/12, a.y, Math.sin(a.phi), Math.cos(a.phi), +!!a.held], k)
        k += 6
      }
      for (const p of [...w.pieces, ...w.ramps]) {
        rows.set([p.x/12, p.z/12, p.width/6, p.depth/6, Math.sin(p.yaw), Math.cos(p.yaw),
          +p.stair, +!!p.held, p.lock ? (p.lock === w.actors[0].team ? 1 : -1) : 0], k)
        k += 9
      }
      at += stride
    })
    for (let t = 0; t < end; t++) {
      const { seen } = step()
      const reward = t < prep ? 0 : seen ? -1 : 1
      for (let i = 0; i < 4; i++) rows[at - (4-i)*stride + 291] = i < 2 ? reward : -reward
    }
  })
  process.stdout.write(Buffer.from(rows.buffer))
}
