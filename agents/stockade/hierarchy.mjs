import { options, sensor } from './features.mjs'
import { builders, measure } from './control.mjs'
import { world, prep, end } from './world.mjs'

import { match } from './match.mjs'
import { createInterface } from 'node:readline'

function score(seed) {
  return options(world(seed, true).w).map(({ teams, features }) => {
    const sim = world(seed, true),
      bots = builders(sim, teams)
    while (sim.tick < prep) sim.step(bots.map((f) => f()))
    const m = measure(sim.w)
    return [...features, m.locks / 4 + Number(m.closed && !m.seen)]
  })
}

if (process.argv[2] === 'score') {
  for (let i = Number(process.argv[3]); i < 192; i += 4)
    console.log(JSON.stringify(score(5100000 + i)))
} else await interact()

async function interact() {
  let games
  for await (const line of createInterface({ input: process.stdin })) {
    const msg = JSON.parse(line)
    if (msg.start) {
      games = Array.from({ length: msg.n }, (_, i) => setup(msg.start + i, msg.train))
      console.log(JSON.stringify(games.map((g) => g.choices.map((o) => o.features))))
      continue
    }
    if (msg.ids) games.forEach((g, i) => g.select(msg.ids[i]))
    else games.forEach((g, i) => g.advance(msg.slice(2 * i, 2 * i + 2)))
    console.log(
      JSON.stringify(
        games[0].done() ? games.map((g) => g.finish()) : games.flatMap((g) => g.rows()),
      ),
    )
  }
}

function setup(seed, train) {
  let commands,
    sensors,
    teacher,
    grabs = 0
  const g = match(seed, { student: () => [0, 1].map((i) => () => commands[i]) })
  const { sim } = g,
    choices = options(sim.w)
  return {
    choices,
    select(id) {
      const teams = choices[id].teams
      sensors = teams.map((t, i) => sensor(sim, i, t))
      if (train) teacher = builders(sim, teams)
    },
    rows() {
      return sensors.map((f, i) => {
        const row = f()
        if (!train) return row
        const { x = 0, z = 0, angular = 0, op } = teacher[i]()
        return [
          ...row,
          x,
          z,
          Math.max(-1, Math.min(1, angular)),
          op === 'grab' ? 1 : op === 'lock' ? 2 : 0,
        ]
      })
    },
    advance(actions) {
      commands = actions.map(([x, z, angular, k]) => ({
        x,
        z,
        angular,
        op: [undefined, 'grab', 'lock'][k],
      }))
      g.step()
      grabs += sim.w.actors.slice(0, 2).filter((a, i) => a.held && commands[i].op === 'grab').length
    },
    done: () => sim.tick === prep,
    finish() {
      if (!train) while (sim.tick < end) g.step()
      return { ...g.result, grabs }
    },
  }
}
