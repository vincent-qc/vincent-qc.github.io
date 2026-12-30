import { decisionTicks } from './agent.mjs'
import { impactCost } from './impacts.mjs'
import { finishReward } from './neural.mjs'
import { dt } from './physics.mjs'

const seconds = dt * decisionTicks

// One scorer per grid. Both cars remain physical after the first finish,
// but a victory lap never contributes another reward or stall.
export function raceScorer(sim) {
  const { cars } = sim
  const stall = [0, 0]
  const impacts = [{}, {}]
  return (actions, costs) => {
    const prev = cars.map((c) => c.progress)
    const finished = cars.map((c) => !!c.finished)
    const penalties = [0, 0]
    for (let step = 0; step < decisionTicks; step++) {
      sim.step(...actions)
      for (let j = 0; j < 2; j++)
        penalties[j] += impactCost(impacts[j], cars[j], sim.time, costs)
    }
    const scores = cars.map((c, j) => {
      if (finished[j]) return { inactive: true }
      const d = c.progress - prev[j]
      const bonus = finishReward(c.finished, cars[1 - j].finished, finished[j])
      let reward = d - seconds * (2 + costs.grass * c.grass) - penalties[j] + bonus
      stall[j] = d < 0.025 ? stall[j] + 1 : 0
      const stalled = stall[j] >= (c.grass ? 75 : 35)
      if (stalled) reward -= 2
      return { reward, stalled, bonus, impact: penalties[j] }
    })
    const timeout = sim.time >= 40
    const done = cars.every((c) => c.finished) || timeout || scores.some((s) => s.stalled)
    return { scores, timeout, done }
  }
}
