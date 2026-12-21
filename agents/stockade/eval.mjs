import { match } from './match.mjs'
import { end } from './world.mjs'
const n = Number(process.argv[2] ?? 80),
  start = Number(process.argv[3] ?? 1200000)
for (const options of [
  {},
  { budget: 1 },
  { mode: 'evade' },
  { mode: 'transparent' },
  { scatter: false },
]) {
  const games = []
  for (let seed = start; seed < start + n; seed++) {
    const g = match(seed, options)
    for (let t = 0; t < end; t++) g.step()
    games.push(g.result)
  }
  const count = (f) => games.filter(f).length
  console.log({
    options,
    n,
    start,
    locked: count((g) => g.locks === 4),
    closed: count((g) => g.closed),
    fort: count((g) => g.locks === 4 && g.closed && g.both),
    won: count((g) => g.won),
    both: count((g) => g.both),
    hidden: games.reduce((s, g) => s + g.hidden, 0) / n,
  })
}
