import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { duel } from './courtyard.mjs'
import { builderRound } from './policy.mjs'
import { visible } from '../recurrent/env.mjs'
import { useful } from './tactics_options.mjs'
import { clearance, layout } from './arena.mjs'
import { core, local } from '../../little-worlds/physics.mjs'
const model = JSON.parse(readFileSync(new URL('./selfplay.json', import.meta.url)))

test('planting gives cover and a ramp job expires when its target leaves', () => {
  const p = { x: 0, z: 0, width: 6, depth: 0.95, lowWhenLoose: true, yaw: 0 }
  const w = { pieces: [p], stones: [] }
  const a = { x: 0, z: 3, y: 0 },
    b = { x: 0, z: -2, y: 0 }
  assert.ok(visible(w, a, b))
  p.lock = 'blue'
  assert.ok(!visible(w, a, b))
  assert.ok(useful(w, p, b))
  assert.ok(!useful(w, p, { ...b, found: true }))
  assert.ok(!useful(w, p, { ...b, x: 10 }))
})

test('self-play starts on the original Quad with loose hedges', () => {
  const layouts = new Set()
  for (let seed = 970000; seed < 970080; seed++) {
    const { w } = duel(seed, model.courtyard, 3, false, true)
    const movable = [...w.pieces, ...w.ramps].map((p) => ({
      ...p,
      width: core(p)[0],
      depth: core(p)[1],
    }))
    const solids = movable.concat(w.stones)
    movable.forEach((p, i) => assert.ok(solids.slice(i + 1).every((q) => clearance(p, q) >= 0)))
    for (const a of w.actors) assert.ok(solids.every((p) => local(p, a).gap >= 1.15))
    const original = layout(seed, 11, true).w
    const geometry = ({ x, z, width, depth, yaw }) => [x, z, width, depth, yaw]
    for (const key of ['pieces', 'ramps', 'stones'])
      assert.deepEqual(w[key].map(geometry), original[key].map(geometry))
    assert.ok(w.pieces.every((p) => !p.lock && p.depth === 0.95 && p.width >= 3.1))
    layouts.add(JSON.stringify(w.pieces.map(geometry)))
  }
  assert.ok(layouts.size > 20)
})

test('recurrent round agrees with browser sampling through a targeted breach', () => {
  const g = duel(970031, model.courtyard, 3, false, true)
  const match = builderRound(970031, model, 11)
  while (!g.done) {
    g.step()
    match.sample(g.t / 10)
  }
  assert.equal(g.score.closed, 1)
  assert.ok(g.score.useful > 0)
  assert.equal(g.score.found, 2)
  assert.ok(g.t <= g.prep + 150)
  assert.equal(match.duration, g.t / 10 + 2)
  for (const a of g.w.actors) assert.ok(Math.abs(a.x - match.view.actors[a.id].x) < 1e-6)
})
