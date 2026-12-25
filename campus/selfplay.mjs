import { groundHeight } from './layout.mjs'
import { bodyContact } from './bodies.mjs'
import { routeControl, planTick, replan, execute } from './routes.mjs'
import { random } from '../ski/env.mjs'
import { advance, frames, seconds, match } from './game.mjs'
import { action, observation } from './policy.mjs'

export function selfPlay(policy, seed, options) {
  const waypoint = policy.control === routeControl
  if (!waypoint && policy.control !== 'steer-pedal-v1')
    throw new Error('Unknown campus policy control')
  const rand = random(seed)
  const game = match(rand, options)
  const previous = game.players.map((p) => ({ ...p }))
  const poses = game.players.map((p) => ({ ...p }))
  const dtPhysics = seconds / frames
  let elapsed = 0,
    frame = 0,
    actions
  function tick(dt) {
    if (game.done) return
    elapsed += dt
    while (elapsed + 1e-10 >= dtPhysics && !game.done) {
      if (waypoint) {
        if (planTick(game.ticks)) actions = replan(game, policy, rand)
      } else if (frame === 0)
        actions = game.players.map((p) =>
          p.caught
            ? null
            : action(
                policy.models[p.role],
                observation(policy, game, p),
                rand,
                policy.std,
              ),
        )
      game.players.forEach((p, i) => Object.assign(previous[i], p))
      if (waypoint) execute(game, actions)
      else advance(game, actions)
      frame = (frame + 1) % frames
      elapsed -= dtPhysics
    }
    // Draw between physics ticks. Only the renderer sees these interpolated poses.
    const alpha = Math.max(0, elapsed / dtPhysics)
    game.players.forEach((p, i) => {
      const dest = poses[i],
        from = previous[i]
      Object.assign(dest, p)
      if (game.done || p.caught) return
      for (const key of ['x', 'z', 'heading'])
        dest[key] = from[key] + (p[key] - from[key]) * alpha
      dest.y =
        from.y <= 0 && p.y <= 0
          ? groundHeight(dest.x, dest.z)
          : alpha < 0.5
            ? from.y
            : p.y
    })
    // Interpolation can cut through a turning body or a just-tagged dragon.
    // Use the solved frame in that case, without feeding render poses back.
    for (let i = 0; i < poses.length; i++)
      for (let j = i + 1; j < poses.length; j++) {
        if (!bodyContact(poses[i], poses[j])) continue
        poses.forEach((pose, k) => Object.assign(pose, game.players[k]))
        return
      }
  }
  return {
    game,
    tick,
    poses,
    get paths() {
      return waypoint ? actions : null
    },
  }
}
