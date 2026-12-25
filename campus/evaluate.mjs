import { bodyClearance, dragonHeight } from './bodies.mjs'
import {
  routeControl,
  planTick,
  replan,
  execute,
  routeSpeed,
} from './routes.mjs'
import { readFileSync } from 'node:fs'
import { random } from '../ski/env.mjs'
import { match, decision, frames, seconds, speedFor } from './game.mjs'
import { level } from './layout.mjs'
import { tile } from '../race-themes/grid.mjs'
import { action, observation } from './policy.mjs'

const [file, count = 64, seed = 90001, noise, cap = 60, hiderFile = file] =
  process.argv.slice(2)
const seeker = JSON.parse(readFileSync(file))
const hider = hiderFile === file ? seeker : JSON.parse(readFileSync(hiderFile))
const { std, step } = seeker
const policies = { hider, seeker }
const waypoint = seeker.control === routeControl
if (waypoint !== (hider.control === routeControl))
  throw new Error('Incompatible action spaces')
const pair = {
  retentionByRole: { hider: hider.retention, seeker: seeker.retention },
  models: { hider: hider.models.hider, seeker: seeker.models.seeker },
  temperature: +(noise ?? seeker.temperature),
}
let changes = 0,
  samples = 0,
  intervals = 0,
  nearSleeper = 0,
  stalled = 0,
  travel = 0
let coins = 0,
  spawns = 0,
  hiderContact = 0,
  hiderSeconds = 0,
  seekerContact = 0,
  seekerSeconds = 0
const wallHits = { hider: 0, seeker: 0 }
const fastHits = { hider: 0, seeker: 0 }
let tags = 0,
  completed = 0,
  total = 0,
  first = 0,
  firstCount = 0
// Flag an active dragon whose last two seconds fit inside a 0.15-tile square.
// This can include deliberate hiding. Report matches as well as individual bouts.
const stalls = { hider: 0, seeker: 0 }
const climbs = { hider: 0, seeker: 0 }
const attempts = { hider: 0, seeker: 0 }
let gamesWithStalls = 0,
  longestStall = 0,
  balconyStarts = 0,
  balconyPickups = 0
const windowSteps = Math.round(2 / seconds)
function confined(trail) {
  if (trail.length <= windowSteps) return false
  let x = Infinity,
    z = Infinity,
    X = -Infinity,
    Z = -Infinity
  for (const point of trail) {
    x = Math.min(x, point.x)
    z = Math.min(z, point.z)
    X = Math.max(X, point.x)
    Z = Math.max(Z, point.z)
    if (X - x > 0.15 * tile || Z - z > 0.15 * tile) return false
  }
  return true
}
const bySeekers = {}
for (let i = 0; i < +count; i++) {
  // Mix adjacent seeds so the first spawn samples the full map.
  const rand = random(Math.imul(+seed + i, 0x9e3779b1) >>> 0),
    g = match(rand)
  const stats = (bySeekers[g.seekers.length] ??= {
    games: 0,
    tagged: 0,
    unfinished: 0,
    stalls: 0,
  })
  stats.games++
  if (g.coin.y > 0) balconyStarts++
  const tracks = g.players.map(() => ({ trail: [], stalled: false }))
  let paths,
    hadStall = false
  for (let t = 0; t < Math.round(+cap / seconds) && !g.done; t++) {
    for (const [j, p] of g.players.entries()) {
      if (p.caught) continue
      const track = tracks[j]
      track.trail.push({ x: p.x, z: p.z })
      if (track.trail.length > windowSteps + 1) track.trail.shift()
      const stuck = confined(track.trail)
      if (stuck && !track.stalled) {
        stalls[p.role]++
        track.start = t - windowSteps
        hadStall = true
      }
      if (stuck) longestStall = Math.max(longestStall, t - track.start)
      track.stalled = stuck
    }
    const actions = waypoint
      ? null
      : g.players.map((p) =>
          p.caught
            ? null
            : action(
                policies[p.role].models[p.role],
                observation(policies[p.role], g, p),
                rand,
                +(noise ?? std),
              ),
        )
    const before = g.players.map((p) => [p.x, p.z])
    const coin = g.coin
    if (waypoint) {
      for (let k = 0; k < frames && !g.done; k++) {
        if (planTick(g.ticks)) paths = replan(g, pair, rand)
        execute(g, paths)
      }
    } else decision(g, actions)
    for (const [index, player] of g.players.entries()) {
      const track = tracks[index]
      if (player.y <= 0) track.climbing = false
      else if (player.y < level && !track.climbing) {
        track.climbing = true
        attempts[player.role]++
      } else if (player.y === level && track.climbing === true) {
        climbs[player.role]++
        track.climbing = 'reached'
      }
    }
    if (coin.y > 0 && coin !== g.coin) balconyPickups++
    if (g.done) break
    for (let j = 2; j < g.players.length; j++) {
      const seeker = g.players[j]
      const [x, z] = before[j]
      const speed =
        Math.hypot(seeker.x - x, seeker.z - z) /
        (seconds * (waypoint ? routeSpeed : speedFor)('seeker'))
      intervals++
      travel += speed
      if (t > 0) {
        changes += Math.abs(speed - tracks[j].lastSpeed)
        samples++
      }
      tracks[j].lastSpeed = speed
    }
    for (const [j, p] of g.players.entries()) {
      if (
        p.caught ||
        !g.hiders.some(
          (h) =>
            h.caught &&
            Math.abs(h.y - p.y) < dragonHeight &&
            bodyClearance(p, p, h) < 0.3,
        )
      )
        continue
      nearSleeper++
      if (Math.hypot(p.x - before[j][0], p.z - before[j][1]) < 0.01) stalled++
    }
  }
  stats[g.end ?? 'unfinished']++
  if (hadStall) {
    gamesWithStalls++
    stats.stalls++
  }
  for (const p of g.players) {
    wallHits[p.role] += p.impacts
    fastHits[p.role] += p.fastImpacts
  }
  for (const h of g.hiders) {
    coins += h.coins
    hiderSeconds += h.at ?? g.time
    hiderContact += h.contactTime
  }
  spawns += 1 + g.hiders[0].coins + g.hiders[1].coins
  for (const s of g.seekers) {
    seekerContact += s.contactTime
    seekerSeconds += g.time
  }
  tags += g.hiders.filter((h) => h.caught).length
  if (g.hiders.some((h) => h.caught)) {
    firstCount++
    first += Math.min(...g.hiders.map((h) => h.at ?? Infinity))
  }
  if (g.done) {
    completed++
    total += g.time
  }
}
console.log(
  JSON.stringify({
    step,
    games: +count,
    bySeekers,
    seed: +seed,
    ...(waypoint
      ? {
          temperature: pair.temperature,
          architecture: seeker.architecture ?? 'feedforward',
          retention: seeker.retention ?? 2,
        }
      : { std: +(noise ?? std) }),
    limit: +cap,
    gamesWithStalls,
    longestStallSeconds: longestStall * seconds,
    balconyStarts,
    balconyPickups,
    climbs,
    attempts,
    stalls,
    coins,
    spawns,
    seekerMeanSpeedPct: (100 * travel) / intervals,
    seekerMeanSpeedChangePct: (100 * changes) / samples,
    nearSleeperSeconds: nearSleeper * seconds,
    stoppedNearSleeperSeconds: stalled * seconds,
    wallHits,
    fastHits,
    hiderHitsPerMinute: (60 * wallHits.hider) / hiderSeconds,
    seekerHitsPerMinute: (60 * wallHits.seeker) / seekerSeconds,
    hiderContactPct: (100 * hiderContact) / hiderSeconds,
    seekerContactPct: (100 * seekerContact) / seekerSeconds,
    tags,
    firstCount,
    completed,
    bothTagged: completed,
    unfinished: Number(count) - completed,
    meanFirst: first / firstCount,
    meanComplete: total / completed,
  }),
)
