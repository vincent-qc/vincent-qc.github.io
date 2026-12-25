import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { random } from '../ski/env.mjs'
import {
  bodyContact,
  bodyClearance,
  sizeRatio,
  dragonHeight,
  parts,
} from './bodies.mjs'
import { level, line, half, radius, solids, deck, flights } from './layout.mjs'
import { advance, match } from './game.mjs'
import { routeSpeed } from './routes.mjs'
import { selfPlay } from './selfplay.mjs'

const pos = (x, z, heading = 0, y = 0) => ({ x, z, heading, y })
function separated(players) {
  for (const [i, p] of players.entries())
    for (const other of players.slice(i + 1))
      assert.equal(bodyContact(p, other), null)
}
function round() {
  const g = match(random(2))
  // Add a fourth body only in this collision stress test.
  const partner = structuredClone(g.seeker)
  g.players.push(partner)
  g.seekers.push(partner)
  const starts = [
    pos(1, -3),
    pos(1, 3, Math.PI),
    pos(-6, -3),
    pos(-6, 3, Math.PI),
  ]
  g.players.forEach((p, i) =>
    Object.assign(p, starts[i], { speed: routeSpeed(p.role) }),
  )
  return g
}

test('the enlarged body clears both stairways, the bridge rails and the underpass', () => {
  const width = 2 * parts[0].radius
  const [left, right] = solids
    .filter((b) => b.kind === 'parapet')
    .sort((a, b) => a.x - b.x)
  // Allow some drift on either side of a centered dragon.
  assert.ok(right.x - left.X >= width + 2 * 0.075)
  for (const [i, flight] of flights.entries()) {
    for (const b of flight) {
      const opening = i === 0 ? b.X - b.x : b.Z - b.z
      assert.ok(opening >= width + 2 * 0.15)
    }
  }
  assert.ok(deck.bottom > dragonHeight)
})

test('oriented head, torso and tail have different clearances', () => {
  const a = pos(0, 0)
  assert.ok(bodyContact(a, pos(0, 1.8, Math.PI)))
  assert.ok(bodyContact(a, pos(0, -2, Math.PI)))
  assert.ok(bodyContact(a, pos(1.2, 0)))
  assert.equal(bodyContact(a, pos(1.25, 0)), null)
  assert.equal(bodyContact(a, pos(0, 2.1 * sizeRatio)), null)
  assert.ok(bodyClearance(pos(-2, 0), pos(2, 0), a) < 0)
})

test('both teams meet head-on at top speed without swapping or a wall penalty', () => {
  const g = round()
  for (let tick = 0; tick < 80; tick++) {
    advance(
      g,
      g.players.map(() => [0, 1]),
      routeSpeed,
    )
    separated(g.players)
    for (const [a, b] of [g.hiders, g.seekers]) {
      assert.ok(a.z < b.z)
      assert.equal(a.impacts + b.impacts, 0)
    }
  }
  for (const [a, b] of [g.hiders, g.seekers])
    assert.ok(Math.abs(b.z - a.z - 1.88 * sizeRatio) < 0.02)
})

test('a hider cannot pass through a seeker from behind or trigger a rear tag', () => {
  const g = round()
  Object.assign(g.seeker, pos(1, 0), { speed: 0 })
  Object.assign(g.hiders[1], pos(5, 10), { speed: 0 })
  for (let i = 0; i < 45; i++) {
    advance(
      g,
      [
        [0, 1],
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      routeSpeed,
    )
    separated(g.players)
    assert.ok(g.hiders[0].z < g.seeker.z)
    assert.ok(!g.hiders[0].caught)
  }
})

test('contact beside the border cannot push the other player through it', () => {
  const g = round()
  Object.assign(g.hiders[0], pos(half - 3, 9, Math.PI / 2))
  Object.assign(g.hiders[1], pos(half - radius, 9, -Math.PI / 2), { speed: 0 })
  for (let i = 0; i < 65; i++) {
    advance(
      g,
      [
        [0, 1],
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      routeSpeed,
    )
    separated(g.players)
    assert.ok(g.hiders[1].x <= half - radius)
  }
})

test('a sleeping teammate stays fixed under pressure and a separate level stays clear', () => {
  const g = round()
  const sleeper = g.hiders[1]
  Object.assign(sleeper, pos(1, 0), { speed: 0, caught: true })
  for (let i = 0; i < 65; i++) {
    advance(g, [[0, 1], null, [0, 0], [0, 0]], routeSpeed)
    separated(g.players)
    assert.equal(sleeper.z, 0)
    assert.equal(g.hiders[0].x, 1)
  }
  const under = pos(line(5.75), line(3.5)),
    upper = { ...under, y: level }
  assert.equal(bodyContact(under, upper), null)
  assert.ok(bodyClearance(under, under, upper) > 0)
})

test('formerly overlapping replay keeps simulation and intermediate frames separated', () => {
  const model = JSON.parse(
    readFileSync(new URL('./routes.json', import.meta.url)),
  )
  const replay = selfPlay(model, 2548778192)
  for (let i = 0; i < 600; i++) {
    replay.tick(1 / 60)
    separated(replay.game.players)
    separated(replay.poses)
  }
})
