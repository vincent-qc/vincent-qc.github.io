import { student } from './student.mjs'
import { match } from './match.mjs'
import { end } from './world.mjs'
for (const scatter of ['quad', 'quad-fixed']) {
  const forts = []
  let locks = 0,
    closed = 0,
    wins = 0
  for (let seed = 6000000; seed < 6000080; seed++) {
    const g = match(seed, { scatter, student })
    while (g.sim.tick < end) g.step()
    const r = g.result
    if (r.locks === 4 && r.closed && r.both) forts.push(seed)
    locks += r.locks
    closed += r.closed
    wins += r.won
  }
  console.log({ scatter, forts, locks, closed, wins })
}
