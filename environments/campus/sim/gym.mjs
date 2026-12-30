import policy from '../../agents/campus/routes.json' with { type: 'json' }
import { random } from '../../lib/util/random.mjs'
import { match } from './game.mjs'
import { choices, features, menu, choose } from './routes.mjs'
import { rolloutStep } from './reward.mjs'
import { rememberChoice, windowSize, tokenSize } from './temporal.mjs'

export function episode(seed, { role, hider_index }, frames) {
  const rand = random(seed)
  const game = match(rand)
  const player = role === 'seeker' ? game.seeker : game.hiders[hider_index]
  const index = game.players.indexOf(player)
  const capture = frames ? () => {
    const { time, ticks, coin, fenceUp, bridgeRight, hallsSwapped, stairUp, cornerProps } = game
    const players = game.players.map(({ x, y, z, heading, caught, at }) =>
      ({ x, y, z, heading, caught, at }))
    frames.push({ time, ticks, coin, fenceUp, bridgeRight, hallsSwapped, stairUp, cornerProps, players })
  } : null
  capture?.()
  // Retain the exact menus shown to the agent until all players act.
  let menus
  return (action) => {
    let reward = 0, selected = null
    if (action !== undefined) {
      const paths = menus.map((m, i) => {
        if (!m) return null
        if (i !== index)
          return choose(policy.models[m.player.role], m, rand, policy.temperature).path
        // Unmasked PPO and random policies can sample a padded index.
        selected = action % m.paths.length
        rememberChoice(m, selected, features)
        return m.paths[selected]
      })
      reward = rolloutStep(game, paths, menus, capture)[index]
    }
    const terminal = player.caught || game.done
    const timeout = !terminal && game.time >= 60
    const data = new Float32Array(choices * features + windowSize * tokenSize)
    if (!terminal) {
      menus = game.players.map((p) => p.caught ? null : menu(game, p, policy.retention))
      const m = menus[index]
      data.set(m.data)
      let offset = data.length - m.tokens.length * tokenSize
      for (const token of m.tokens) {
        data.set(token, offset)
        offset += tokenSize
      }
    }
    const info = {
      role, player: index, time: game.time, flags: player.coins,
      caught: player.caught, caught_at: player.at ?? null,
      captures: game.hiders.filter((h) => h.caught).length,
      reason: player.caught ? 'caught' : timeout ? 'timeout' : game.end,
      action_taken: selected, remapped: selected !== null && selected !== action,
    }
    return [Array.from(data), reward, terminal, timeout, info]
  }
}
