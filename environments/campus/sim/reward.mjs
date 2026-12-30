import { network, nearest } from './routing.mjs'
import { execute, planTick, progress } from './routes.mjs'
import {
  contactCost, impactCost, tileIndex, stallFraction, hiderFlagReward, hiderTagCost,
} from './game.mjs'

const cost = (p) => contactCost * p.contactTime + impactCost * p.impactSpeed

const tileBonus = { init: 0.1, gamma: 0.5 }
// Keep training history out of observations and replay state. Each match
// creates fresh seekers, so history survives rollout batches only within a round.
const patrols = new WeakMap()
export function patrolReward(p, searching) {
  if (p.role !== 'seeker') return 0
  const tile = tileIndex(p)
  const history = patrols.get(p)
  if (!history) {
    patrols.set(p, { recent: [tile], visits: new Map() })
    return 0
  }
  const { recent, visits } = history
  if (recent[0] === tile) return 0
  // A tile leaves this list after three distinct other tiles. A quick
  // return refreshes its cooldown without consuming another bonus.
  const index = recent.indexOf(tile)
  if (index >= 0) recent.splice(index, 1)
  recent.unshift(tile)
  if (recent.length > 3) recent.pop()
  if (!searching || index >= 0) return 0
  const count = visits.get(tile) ?? 0
  visits.set(tile, count + 1)
  return tileBonus.init * tileBonus.gamma ** count
}

export function rolloutStep(g, paths, menus, onFrame) {
  const t = g.time,
    net = network(g)
  const before = g.players.map((p) => [p.coins, cost(p), p.caught, p.x, p.z])
  // Register the spawn tile without paying for it.
  const patrol = g.players.map((p) => patrolReward(p, false))
  // Check actual crossings, including short visits between planning ticks.
  // Use the same visible and remembered targets as the current decision.
  do {
    execute(g, paths)
    onFrame?.()
    for (let i = 0; i < g.players.length; i++) {
      const p = g.players[i]
      if (p.role === 'seeker')
        patrol[i] += patrolReward(p, menus[i].rivals.length === 0)
    }
  } while (!g.done && !planTick(g.ticks))
  const elapsed = g.time - t
  return g.players.map((p, i) => {
    const [coins, c, asleep, x, z] = before[i]
    if (asleep) return 0
    const m = menus[i],
      end = nearest(p, net)
    const travel = Math.hypot(p.x - x, p.z - z)
    let reward =
      c -
      cost(p) -
      0.36 * Math.max(0, elapsed - travel / 2) -
      elapsed * stallFraction(p)
    // Compare against the same observed targets at both ends of this action.
    const remaining = Math.min(...m.rivals.map((f) => f.distance[end]))
    const gain = m.current - remaining
    if (p.role === 'seeker') {
      reward += patrol[i]
      reward += 0.4 * (Number.isFinite(gain) ? gain : 0) - 0.1 * elapsed
      for (let k = 0; k < 2; k++)
        if (!before[k][2] && g.hiders[k].caught) reward += 3
    } else {
      reward +=
        hiderFlagReward(p, coins, t, g.time) - (p.caught ? hiderTagCost : 0)
      reward += 0.3 * 4 * progress(m.coin, m.origin, end)
      if (Number.isFinite(gain)) reward -= 0.07 * gain
    }
    return reward
  })
}
