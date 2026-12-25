import { createInterface } from 'node:readline'
import { random } from '../ski/env.mjs'
import {
  match,
  stallFraction,
  decision,
  sensors,
  inputs,
  memoryOffset,
  opponentOffset,
} from './game.mjs'
import { level } from './layout.mjs'
import { actor, sample } from './policy.mjs'
const rand = random(+process.argv[2])
const games = []
// Revisit difficult positions with fresh on-policy actions. Keep the original
// flag, movement history and player references. Never recycle practice games.
const recoveries = []
const sampled = new WeakSet()
function rememberStall(g) {
  if (sampled.has(g) || !g.players.some((p) => stallFraction(p) > 0.65)) return
  const snapshot = structuredClone(g)
  snapshot.coin = g.coin
  sampled.add(g)
  sampled.add(snapshot)
  if (recoveries.length === 64) recoveries.shift()
  recoveries.push(snapshot)
}

function collect({
  models,
  steps,
  count,
  std,
  coinProgress,
  idleCost,
  stallCost,
  practice,
  climb,
  history,
  globalTracking,
  useMap,
}) {
  const stride = inputs + 6
  const data = new Float32Array(count * (steps + 1) * 3 * stride)
  let at = 0
  for (let i = 0; i < count; i++) {
    let g = games[i] ?? match(rand)
    for (let t = 0; t <= steps; t++) {
      const start = at
      const actions = g.players.map((p) => {
        const idx = at
        at += stride
        if (p.caught) {
          data[idx + inputs + 5] = 2
          return null
        }
        const x = sensors(g, p, globalTracking, useMap)
        if (!history) x.fill(0, memoryOffset, opponentOffset)
        data.set(x, idx)
        if (t === steps) return null
        const m = actor(models[p.role], x)
        const joystick = sample(m, rand, std)
        data.set(joystick, idx + inputs)
        data.set(m, idx + inputs + 2)
        return joystick
      })
      if (t === steps) break
      const upstairs = climb && g.coin.y === level
      const previousCoin = g.coin
      const rewards = decision(g, actions, coinProgress, idleCost, stallCost)
      // Training only. Credit each new height once per upstairs coin. No
      // preferred staircase, direction, or control is given to the policy.
      if (upstairs) {
        g.highest ??= [0, 0]
        for (const [j, h] of g.hiders.entries()) {
          if (h.caught || h.y <= g.highest[j]) continue
          rewards[j] += (climb * (h.y - g.highest[j])) / level
          g.highest[j] = h.y
        }
      }
      if (climb && g.coin !== previousCoin) g.highest = g.hiders.map((h) => h.y)
      for (let j = 0; j < 3; j++) {
        const k = start + j * stride + inputs + 4
        if (data[k + 1] === 2) continue
        data[k] = rewards[j]
        // 1 ends play by tag, 2 skips a sleeper.
        data[k + 1] = g.players[j].caught || g.done ? 1 : 0
      }
      if (g.done) {
        g =
          practice && recoveries.length && rand() < practice
            ? recoveries.splice(Math.floor(rand() * recoveries.length), 1)[0]
            : match(rand)
      } else if (practice) rememberStall(g)
    }
    games[i] = g
  }
  return Buffer.from(data.buffer)
}
for await (const line of createInterface({ input: process.stdin })) {
  const buf = collect(JSON.parse(line))
  if (!process.stdout.write(buf))
    await new Promise((r) => process.stdout.once('drain', r))
}
