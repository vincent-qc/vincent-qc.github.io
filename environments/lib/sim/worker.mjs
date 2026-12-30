// One process owns one environment. Import only its simulator and opponents.
import { createInterface } from 'node:readline'

const name = process.argv[2]
if (!['ski', 'circuit', 'campus'].includes(name)) throw new Error('Unknown environment')
const { episode } = await import(`../../${name}/sim/gym.mjs`)
let transition, frames
for await (const line of createInterface({ input: process.stdin })) {
  const { seed, options, action, render } = JSON.parse(line)
  if (seed !== undefined) {
    frames = render ? [] : null
    transition = episode(seed, options, frames)
  }
  const result = transition(action)
  if (frames) result.push(frames.splice(0))
  process.stdout.write(JSON.stringify(result) + '\n')
}
