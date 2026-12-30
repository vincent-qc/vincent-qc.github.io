import { driveAI, impactCosts } from './drivers.mjs'
import { course } from './env.mjs'
import { race } from './physics.mjs'
import { themeIds } from './obstacles.mjs'
import { observe } from './agent.mjs'
import { controls, remember, sensors } from './neural.mjs'
import { raceScorer } from './reward.mjs'

export function episode(seed, { color }, frames) {
  const track = course(seed)
  const theme = { id: themeIds[seed % themeIds.length] }
  const sim = race(track, 2, { theme })
  const score = raceScorer(sim)
  const j = color === 'blue' ? 0 : 1
  const car = sim.cars[j], rival = sim.cars[1 - j]
  const read = (c) => observe(track, sim.cars, c)
  return (action) => {
    let reward = 0, impact = 0, bonus = 0, reason = null
    if (action) {
      const actions = []
      actions[j] = remember(car, controls(action))
      actions[1 - j] = driveAI(read(rival), rival)
      const { scores, timeout } = score(actions, impactCosts)
      const result = scores[j]
      reward = result.reward
      impact = result.impact
      bonus = result.bonus
      if (car.finished) reason = 'finish'
      else if (result.stalled) reason = 'stall'
      else if (scores[1 - j].stalled) reason = 'opponent_stall'
      else if (timeout) reason = 'timeout'
    }
    const info = {
      color, theme: theme.id, blue_inside: sim.blueInside, time: sim.time, reason,
      progress: car.progress, lap: car.lap, grass: car.grass, impact_cost: impact,
      finish_bonus: bonus, finish_time: car.finished || null,
      opponent_finish_time: rival.finished || null,
    }
    const terminal = reason === 'finish' || reason === 'stall'
    // The worker serializes both complete karts before the next decision.
    frames?.push({ time: sim.time, cars: sim.cars })
    return [sensors(read(car), car), reward, terminal, !!reason && !terminal, info]
  }
}
