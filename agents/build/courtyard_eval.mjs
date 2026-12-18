import { readFileSync } from 'node:fs'
import { duel, initial } from './courtyard.mjs'
const { courtyard } = JSON.parse(
  readFileSync(process.argv[2] ?? new URL('./courtyard.json', import.meta.url)),
)
const n = Number(process.argv[3] ?? 64)
for (const [label, weights] of [
  ['trained', courtyard],
  ['random builders', [initial()[0], courtyard[1]]],
  ['random seekers', [courtyard[0], initial()[1]]],
]) {
  const sums = { closed: 0, breach: 0, both: 0, found: 0, prep: 0 },
    examples = []
  for (let i = 0; i < n; i++) {
    const seed = 850000 + i
    const g = duel(seed, weights, 3, false, process.argv.includes('--quad'))
    while (!g.done) g.step()
    if (g.prep > 150 || g.t > 500 || g.w.actors.some((a) => !Number.isFinite(a.x + a.y + a.z)))
      throw Error('Invalid round ' + seed)
    const { closed, breach, found } = g.score
    sums.closed += closed
    sums.breach += breach
    sums.both += Number(found === 2)
    sums.found += found
    sums.prep += g.prep / 10
    if (
      label === 'trained' &&
      closed &&
      breach &&
      g.score.ramps &&
      g.t > 100 &&
      g.prep < 90 &&
      examples.length < 10
    )
      examples.push([seed, found, g.prep, g.t])
  }
  console.log(label, n, sums, JSON.stringify(examples))
}
