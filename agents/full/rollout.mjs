import fs from 'node:fs'
import { createInterface } from 'node:readline'
import { actor } from './actor.mjs'
import { game, prep, end } from './game.mjs'

for await (const line of createInterface({ input: process.stdin })) {
  const { files, seeds } = JSON.parse(line)
  const policies = files.map((path) => {
    const data = fs.readFileSync(path)
    return actor(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
  })
  const predict = (obs, state) => policies[obs.own[8] ? 0 : 1](obs, state)
  const rows = new Float32Array(seeds.length * end * 4 * 262)
  seeds.forEach((seed, j) => {
    const offset = (t) => (j * end + t) * 4 * 262
    const { step } = game(seed, predict, (t, id, features, actions) => {
      const at = offset(t) + id * 262
      rows.set(features, at)
      rows.set(actions, at + 256)
    })
    for (let t = 0; t < end; t++) {
      const { seen } = step()
      const reward = t < prep ? 0 : seen ? -1 : 1
      for (let i = 0; i < 4; i++) rows[offset(t) + i * 262 + 261] = i < 2 ? reward : -reward
    }
  })
  process.stdout.write(Buffer.from(rows.buffer))
}
