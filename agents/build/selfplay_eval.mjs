import { readFileSync } from 'node:fs'
import { duel } from './courtyard.mjs'
const { courtyard: settings } = JSON.parse(readFileSync(process.argv[2] || 'selfplay.json'))
const n = Number(process.argv[3] || 80),
  start = Number(process.argv[4] || 970000)
function run(seed, noBuild, clear = false, stoneOnly = false) {
  const g = duel(seed, { ...settings, noBuild, stoneOnly }, 3, false, true)
  let first = 0,
    climb = 0
  while (!g.done) {
    g.step()
    if (clear && g.t === g.prep) for (const p of g.w.pieces) p.transparent = true
    if (g.score.found && !first) first = g.t
    if (g.score.breach && !climb) climb = g.t
  }
  return {
    ...g.score,
    seed,
    prep: g.prep,
    first,
    climb,
    end: g.t,
    won: +(g.score.found < 2),
    built: +(g.score.locks >= 2),
  }
}
const games = Array.from({ length: n }, (_, i) => [
  run(start + i, false),
  run(start + i, true),
  run(start + i, false, true),
  run(start + i, false, false, true),
])
for (let i = 0; i < 4; i++) {
  const summary = {}
  for (const key of [
    'won',
    'hidden',
    'built',
    'closed',
    'breach',
    'useful',
    'protected',
    'defended',
    'prep',
  ]) {
    summary[key] = +(games.reduce((s, x) => s + x[i][key], 0) / n).toFixed(3)
  }
  console.log(['policy', 'without building', 'transparent', 'stone cover'][i], summary)
}
console.log(
  'paired wins, losses',
  games.filter(([a, b]) => a.won > b.won).length,
  games.filter(([a, b]) => a.won < b.won).length,
)
for (const [g] of games.filter(([g]) => g.useful && g.closed).slice(0, 5))
  console.log(g.seed, g.prep, g.first, g.climb, g.end, g.found, g.useful)
