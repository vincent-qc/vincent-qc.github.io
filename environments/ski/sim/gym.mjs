import { reset } from './course.mjs'
import { dt, canPush } from './env.mjs'
import { mapInput, observe } from './neural.mjs'
import { scoredDecision } from './reward.mjs'

export function episode(seed, options, frames) {
  const s = reset(seed)
  const map = mapInput(s)
  if (frames) {
    // Restore owner references on the other side of the JSON boundary.
    const cuts = s.cuts.map((cut) => ({ ...cut, owner: s.obstacles.indexOf(cut.owner) }))
    frames.push({ ...s, cuts })
  }
  const capture = frames ? () => {
    const { x, y, z, vx, vy, vz, heading, extension, tilt, stroke, side, push, steps, done } = s
    frames.push({ x, y, z, vx, vy, vz, heading, extension, tilt, stroke, side, push,
      steps, done, falling: !!s.falling })
  } : null
  return (action) => {
    let reward = 0
    if (action) {
      const [heading, tilt, push] = action
      reward = scoredDecision(s, heading * Math.PI, tilt, push > 0, capture)
    }
    const [cell, ...state] = observe(s)
    const time = s.steps * dt
    const observation = [
      ...map, cell / 63, ...state,
      Math.sin(s.heading), Math.cos(s.heading), s.stroke / 24, s.side,
      Number(canPush(s)), time / 60, Number(s.steps === 0),
    ]
    const info = {
      time, frames: s.steps, reason: s.done, heading: s.heading,
      kicks: s.kicks, wall_hits: s.wallHits, tree_hits: s.treeHits, tree_entries: s.treeEntries,
    }
    const timeout = s.done === 'timeout'
    return [observation, reward, !!s.done && !timeout, timeout, info]
  }
}
