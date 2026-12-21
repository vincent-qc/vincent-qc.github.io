import test from 'node:test'
import assert from 'node:assert/strict'
import { game } from './game.mjs'
import { local } from '../../little-worlds/physics.mjs'

test('Full maps fit the Quad footprint and keep the campus clear', () => {
  for (let seed = 1; seed <= 128; seed++) {
    const { w } = game(seed)
    assert.equal(w.limit, 12.5)
    assert.ok(w.actorRadius > 0.85 && w.reach > w.actorRadius)
    for (const a of w.actors) assert.ok(w.hall.every((h) => local(h, a).gap >= w.actorRadius))
    for (const p of [...w.stones, ...w.pieces, ...w.ramps]) {
      const x = p.yaw ? p.depth : p.width,
        z = p.yaw ? p.width : p.depth
      assert.ok(Math.abs(p.x) + x / 2 <= w.limit && Math.abs(p.z) + z / 2 <= w.limit)
      for (const h of w.hall)
        assert.ok(
          Math.abs(h.x - p.x) >= (x + h.width) / 2 || Math.abs(h.z - p.z) >= (z + h.depth) / 2,
        )
    }
    assert.ok(w.pieces.every((p) => Math.min(p.width, p.depth) >= 0.75))
    assert.ok(w.stones.every((p) => p.depth > 0.55))
  }
})
