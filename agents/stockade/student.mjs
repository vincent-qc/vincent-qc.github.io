import { options, sensor } from './features.mjs'
import weights from './student.json' with { type: 'json' }

function forward(layers, x) {
  for (const [i, [matrix, bias]] of layers.entries()) {
    x = matrix.map((row, k) => {
      let y = bias[k]
      for (let j = 0; j < row.length; j++) y += row[j] * x[j]
      return i === layers.length - 1 ? y : y / (1 + Math.exp(-y))
    })
  }
  return x
}
const softplus = (x) => Math.log1p(Math.exp(x))
export function student(sim) {
  const candidates = options(sim.w)
  const scores = candidates.map((c) => forward(weights.rank, c.features)[0])
  const plan = candidates[scores.indexOf(Math.max(...scores))]
  return plan.teams.map((team, i) => motor(sim, i, team))
}
export function motor(sim, i, team) {
  const observe = sensor(sim, i, team)
  return () => {
    const [x, z, angle, held, route, grab, speed] = observe()
    const d = Math.hypot(x, z)
    const [linear, turn, idle, pick, lock] = forward(weights.motor, [
      Math.min(d, 3),
      Math.min(10 * d, 4),
      Math.abs(angle),
      Math.min(40 * Math.abs(angle), 4),
      held,
      route,
      grab,
      Math.min(speed, 2),
    ])
    const gain = Math.min(3 * softplus(linear), 5.4 / Math.max(d, 1e-6))
    return {
      x: x * gain,
      z: z * gain,
      angular: angle * 3 * softplus(turn),
      op: grab && pick > idle ? 'grab' : held && lock > idle ? 'lock' : undefined,
    }
  }
}
