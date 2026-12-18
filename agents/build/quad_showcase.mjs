// Compare identical layouts and controllers. Keep both the typical outcomes
// and the seeds with sustained movement and successful tool use.
import { readFileSync } from 'node:fs'
import { duel } from './courtyard.mjs'
const load = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url))).courtyard
const base = load('./courtyard.json')
const pair = load(process.argv[2] ?? './quad-tactics.json')
const n = Number(process.argv[3] ?? 80)
const first = Number(process.argv[4] ?? 940000)
for (const [name, policy] of [
  ['trained', pair],
  ['transfer', base],
  ['old seekers', [pair[0], base[1]]],
  ['old hiders', [base[0], pair[1]]],
]) {
  const runs = []
  for (let seed = first; seed < first + n; seed++) {
    const g = duel(seed, policy, 3, false, true)
    const { w, score } = g
    let firstHit = 0,
      climb = 0
    const count = w.pieces.length
    const cell = (w.ramps[0].x > 0 ? 2 : 0) + (w.ramps[0].z > 0 ? 1 : 0)
    while (!g.done) {
      g.step()
      if (score.found && !firstHit) firstHit = g.t
      if (score.breach && !climb) climb = g.t
    }
    runs.push({
      seed,
      count,
      cell,
      firstHit,
      climb,
      prep: g.prep,
      t: g.t,
      ...score,
      both: +(score.found === 2),
      moved: +(score.carries > 0),
      partial: +(score.found === 1),
    })
  }
  const sum = (k) => runs.reduce((s, r) => s + r[k], 0)
  console.log(
    name,
    Math.min(...runs.map((r) => r.count)),
    Math.max(...runs.map((r) => r.count)),
    new Set(runs.map((r) => r.cell)).size,
    ...['coordinated', 'moved', 'breach', 'closed', 'both', 'partial'].map((k) => k + '=' + sum(k)),
    'avg travel',
    (sum('travel') / n).toFixed(2),
  )
  if (name === 'trained')
    console.table(
      runs
        .filter((r) => (r.breach && r.moved) || r.closed)
        .map(({ seed, count, prep, firstHit, climb, t, found, coordinated, closed }) => ({
          seed,
          count,
          prep,
          firstHit,
          climb,
          t,
          found,
          coordinated,
          closed,
        }))
        .slice(0, 12),
    )
}
