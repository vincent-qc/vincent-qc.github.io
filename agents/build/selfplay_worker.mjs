import { createInterface } from 'node:readline'
import { duel } from './courtyard.mjs'

export function play(seed, settings) {
  const g = duel(seed, settings, 3, false, true)
  while (!g.done) g.step()
  const won = g.score.found < 2
  g.events.push([g.t, won ? 2 : -2, won ? -2 : 2])
  return { seed, prep: g.prep, t: g.t, ...g.score, won, logs: g.logs, events: g.events }
}
for await (const line of createInterface({ input: process.stdin })) {
  const { seeds, settings } = JSON.parse(line)
  const result = seeds.map((seed) => play(seed, settings))
  console.log(JSON.stringify(result))
}
