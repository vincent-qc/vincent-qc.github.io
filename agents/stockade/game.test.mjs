import test from 'node:test'
import assert from 'node:assert/strict'
import { world, prep, routes, end, dt } from './world.mjs'
import { builders, choose, measure } from './control.mjs'
import { match, replay } from './match.mjs'
import { dist } from './plan.mjs'
import { clearance } from '../build/arena.mjs'

test('scattered starts are separated, unlocked and reachable from both seeker starts', () => {
  for (let seed = 0; seed < 50; seed++) {
    const { w } = world(seed, true)
    for (const [i, p] of w.pieces.entries()) {
      assert.equal(p.lock, null)
      for (const q of w.pieces.slice(i + 1)) assert.ok(clearance(p, q) >= 1.1)
    }
    for (const i of [2, 3]) assert.ok(routes(w, i).length.every((v) => v > 0 && v < 40))
  }
})
test('continuous commands physically move and lock four hedges without snaps', () => {
  const seed = 1200005,
    sim = world(seed, true),
    { w } = sim
  const before = structuredClone(w.pieces)
  const bots = builders(sim, choose(seed, true).teams)
  const count = [0, 0]
  for (let t = 0; t < prep; t++) {
    const actions = bots.map((f) => f())
    const locks = []
    actions.forEach(({ op }, i) => {
      if (op === 'lock') {
        count[i]++
        const p = w.actors[i].held
        locks.push([p, { ...p }])
      }
    })
    sim.step(actions)
    for (const [p, last] of locks) {
      assert.ok(dist(p, last) < 1e-6)
      assert.equal(p.yaw, last.yaw)
    }
  }
  assert.deepEqual(count, [2, 2])
  assert.ok(w.pieces.every((p, i) => dist(p, before[i]) > 1))
  assert.deepEqual(measure(w), { closed: true, locks: 4, seen: false })
})
test('explicit release leaves the hedge mobile', () => {
  const sim = world(1200000, true)
  const bots = builders(sim, choose(1200000, true).teams)
  while (!sim.w.actors[0].held && sim.tick < prep) sim.step(bots.map((f) => f()))
  const p = sim.w.actors[0].held
  assert.ok(p)
  sim.step([{ op: 'release' }])
  assert.equal(p.held, null)
  assert.equal(p.lock, null)
})
test('replay matches the headless round and search outcomes', () => {
  const g = match(1200000),
    r = replay(1200000, true)
  for (let t = 1; t <= end; t++) {
    g.step()
    if (t % 10 === 0) {
      r.sample(t * dt)
      g.sim.w.actors.forEach((a, i) => assert.ok(dist(a, r.view.actors[i]) < 1e-6))
    }
  }
  assert.equal(g.result.both, true)
})

test('stockade hedge tips tolerate 0.70 units of visual overlap', async () => {
  const { core } = await import('../../little-worlds/physics.mjs')
  const p = world(12, true).w.pieces[0]
  const [width, depth] = core(p)
  assert.ok(width < p.width - 0.7)
  assert.equal(depth, p.depth - 0.08)
})

test('exported hierarchical builders enclose both hiders on scattered seed 4000008', async () => {
  const { student } = await import('./student.mjs')
  const game = match(4000008, { student })
  while (game.sim.tick < end) game.step()
  assert.equal(game.result.locks, 4)
  assert.ok(game.result.closed && game.result.both)
})

test('Quad controls match geometry and spawns except for hedge length', () => {
  for (let seed = 6000000; seed < 6000080; seed++) {
    const a = world(seed, 'quad').w
    const b = world(seed, 'quad-fixed').w
    assert.equal(a.limit, 12.5)
    assert.equal(new Set(a.patterns).size, 4)
    assert.deepEqual(a.patterns, b.patterns)
    let cell = 0
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const slots = ['-', '-', '-']
        for (const p of [...a.pieces, ...a.stones]) {
          if (Math.sign(p.x) !== sx || Math.sign(p.z) !== sz) continue
          const slot = p.yaw ? 1 : Math.abs(p.z) > 5 ? 0 : 2
          assert.equal(slots[slot], '-')
          slots[slot] = p.fixed ? 'W' : 'H'
        }
        const pattern = slots.join('').replace(/-+$/, '')
        assert.ok(['WW', 'H-H', 'WH', 'HHH', 'HW'].includes(pattern))
        assert.equal(pattern, a.patterns[cell++])
      }
    assert.equal(a.ramps.length, 1)
    assert.deepEqual(a.actors, b.actors)
    assert.deepEqual(a.stones, b.stones)
    assert.deepEqual(a.ramps, b.ramps)
    for (const [i, p] of a.pieces.entries()) {
      assert.equal(p.w, p.width)
      assert.ok(Math.abs(p.width - b.pieces[i].width) < (p.yaw ? 0.5 : 0.6))
      assert.deepEqual({ ...p, width: b.pieces[i].width, w: b.pieces[i].w }, b.pieces[i])
    }
  }
})

test('free-angle routing crosses open space directly but detours around walls', async () => {
  const { flood } = await import('../build/arena.mjs')
  const origin = { x: -4, z: -3 },
    goal = { x: 4, z: 3 }
  const w = { actors: [goal, goal, origin], pieces: [], stones: [] }
  assert.deepEqual(flood(w, 0.4, false).waypoint(goal, true), goal)
  w.stones.push({ x: 0, z: 0, width: 5, depth: 1, yaw: 0 })
  const via = flood(w, 0.4, false).waypoint(goal, true)
  assert.ok(via)
  assert.notDeepEqual(via, goal)
})
