import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { duel, initial } from './courtyard.mjs'
import { builderRound } from './policy.mjs'

const model = JSON.parse(readFileSync(new URL('./courtyard.json', import.meta.url)))

test('preparation stops at 15 seconds even with unfinished construction', () => {
  const slow = initial()
  slow[0][0] = -100
  slow[0][8] = -100
  const g = duel(321, slow)
  while (!g.done) g.step()
  assert.equal(g.prep, 150)
  assert.equal(g.score.locks, 0)
  assert.ok(g.t <= 500)
})

test('web and training clocks agree through a ramp assault', () => {
  const g = duel(850005, model.courtyard)
  while (!g.done) g.step()
  assert.equal(g.score.closed, 1)
  assert.ok(g.prep < 150)
  assert.equal(g.score.breach, 1)
  assert.equal(g.score.found, 2)
  const round = builderRound(850005, model, 11)
  for (let i = 0; i <= g.t * 6; i++) round.sample(i / 60)
  assert.equal(round.duration, g.t / 10 + 2)
  assert.deepEqual(
    round.view.actors.map((a) => a.found),
    g.w.actors.map((a) => !!a.found),
  )
  assert.ok(round.view.actors.every((a, i) => Math.abs(a.x - g.w.actors[i].x) < 1e-6))
})

test('random Quads vary the furniture while preserving four players and the prep limit', () => {
  const counts = new Set(),
    ramps = new Set()
  for (let seed = 850000; seed < 850012; seed++) {
    const game = builderRound(seed, { ...model, randomQuad: true }, 11)
    const {
      actors,
      pieces,
      ramps: [r],
    } = game.view
    counts.add(pieces.length)
    ramps.add(Math.sign(r.x) + ',' + Math.sign(r.z))
    assert.equal(actors.length, 4)
    assert.ok(pieces.length >= 2)
    assert.doesNotMatch(game.sample(15), /Building/)
    game.sample(50)
    assert.ok(actors.every((a) => Number.isFinite(a.x + a.z + a.y)))
  }
  assert.ok(counts.size > 1 && ramps.size > 1)
})

test('trained full Quad pair coordinates placements and uses the ramp', () => {
  const pair = JSON.parse(readFileSync(new URL('./quad-tactics.json', import.meta.url)))
  const round = builderRound(941058, pair, 11)
  let climb = 0
  for (let t = 0; t <= 250; t++) {
    round.sample(t / 10)
    climb = Math.max(climb, ...round.view.actors.slice(2).map((a) => a.y))
  }
  assert.ok(round.view.pieces.filter((p) => p.lock).length >= 2)
  assert.ok(climb >= 1.62)
  assert.equal(round.view.actors.filter((a) => a.found).length, 2)
})

import { quarry, recovery } from './quad_skills.mjs'

test('global assignment follows both hiders and switches after capture', () => {
  const red = [
    { id: 2, x: 10, z: 0 },
    { id: 3, x: -10, z: 0 },
  ]
  const blue = [
    { x: -8, z: 0 },
    { x: 8, z: 0 },
  ]
  assert.equal(quarry(red[0], blue, red), blue[1])
  assert.equal(quarry(red[1], blue, red), blue[0])
  blue[1].found = true
  assert.equal(quarry(red[0], blue, red), blue[0])
})

test('a blocked dragon releases its task and steers clear before replanning', () => {
  const a = { x: 0, z: 0, id: 0, held: true }
  const jobs = [{}]
  const drive = () => ({ x: 0, z: 0 })
  const recover = recovery(
    { actors: [a], pieces: [], stones: [], ramps: [] },
    { release: (b) => (b.held = false) },
  )
  for (let t = 0; t < 15; t++) recover(a, t, 0, jobs, drive)
  const v = recover(a, 15, 0, jobs, drive)
  assert.ok(Math.hypot(v.x, v.z) > 1)
  assert.equal(jobs[0], null)
  assert.equal(a.held, false)
  assert.deepEqual(recover(a, 21, 0, jobs, drive), drive())
})

import { progressWatch } from './quad_skills.mjs'
import { joinGoal } from './quad_joins.mjs'
import { clearance } from './arena.mjs'

test('three seconds without a new best masks the option, even while moving', () => {
  const watch = progressWatch()
  for (let t = 0; t < 30; t++) assert.equal(watch.update(4, t, 4 + (t % 6), 0), false)
  assert.equal(watch.update(4, 30, 4, 0), true)
  assert.equal(watch.blocked(4, 31), true)
  assert.equal(watch.blocked(3, 31), false)
  assert.equal(watch.blocked(4, 65), false)
  for (let t = 0; t < 50; t++) assert.equal(watch.update(3, t, 9 - t * 0.1, 0), false)
})

test('a hedge bridges two opposed endpoints without moving the anchors', () => {
  const p = { width: 4.1, depth: 0.95, x: 1, z: -3, yaw: 0, lightweight: true }
  const stones = [-1, 1].map((s) => ({
    x: 5.45 + 2.45 * s,
    z: -5,
    width: 4,
    depth: 0.95,
    yaw: Math.PI / 2,
    fixed: true,
  }))
  const face = { x: 5.45, z: -3.475, yaw: 0, slot: 0 }
  const placed = { ...p, ...joinGoal({ stones, pieces: [p] }, { x: 5.45, z: -5.6 }, p, face) }
  assert.ok(stones.every((q) => clearance(placed, q) <= 0.04))
  assert.equal(p.x, 1)
})

test('the original open-corner layout produces a physical join and replans', () => {
  const pair = JSON.parse(readFileSync(new URL('./quad-tactics.json', import.meta.url)))
  const g = duel(940037, pair.courtyard, 3, false, true)
  while (!g.done) g.step()
  assert.ok(g.w.pieces.some((p) => p.lock && g.w.stones.some((q) => clearance(p, q) < 0.06)))
  assert.ok(g.score.replans > 0)
})
