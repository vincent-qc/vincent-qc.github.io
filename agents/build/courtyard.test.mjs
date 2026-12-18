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
