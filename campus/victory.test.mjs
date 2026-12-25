import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bodyContact } from './bodies.mjs'
import { clearBody } from './graph.mjs'
import { flights, level, line } from './layout.mjs'
import { victoryLaps, victorySeconds } from './victory.mjs'

const at = (x, z, heading = 0, y = 0) => ({ x, y, z, heading })

test('one or two seekers circle for three seconds without changing the match', () => {
  assert.equal(victorySeconds, 3)
  const hiders = [at(1, 8.6, Math.PI / 2), at(6, -5.2, 0, level)]
  for (const seekers of [[at(1, 6)], [at(1, 6), at(-1, 6)]]) {
    const poses = [...hiders, ...seekers].map((p) => ({ ...p }))
    const before = structuredClone(poses)
    const lap = victoryLaps({ hiders, seekers })
    lap(0, poses)
    assert.deepEqual(poses, before)
    for (let i = 1; i <= 180; i++) {
      lap(i / 60, poses)
      for (const [j, p] of poses.entries()) {
        assert.ok(clearBody(p, p.heading))
        for (const q of poses.slice(0, j)) assert.equal(bodyContact(p, q), null)
        if (j >= 2 && i === 90)
          assert.ok(Math.hypot(p.x - before[j].x, p.z - before[j].z) > 0.5)
      }
    }
    assert.deepEqual([...hiders, ...seekers], before)
    assert.deepEqual(poses.slice(0, 2), hiders)
    for (const [i, p] of poses.slice(2).entries()) {
      assert.ok(Math.hypot(p.x - seekers[i].x, p.z - seekers[i].z) < 1e-6)
    }
  }
})

test('a tight lap stays on the bridge between the two rails', () => {
  const start = at(line(5.75), line(3.5), 0, level)
  const lap = victoryLaps({ hiders: [], seekers: [start] })
  const p = { ...start }
  for (let i = 0; i <= 150; i++) {
    lap(i / 50, [p])
    assert.equal(p.y, level)
    assert.ok(clearBody(p, p.heading))
    if (i === 75) assert.ok(Math.hypot(p.x - start.x, p.z - start.z) > 0.1)
  }
})

test('a seeker facing the glass at the stair exit turns clear before circling', () => {
  // Keep the tag and both sleepers relative to the north edge of the landing.
  const { z } = flights[1].at(-1)
  const start = at(3.104, z + 0.61, -21.846, level)
  const hiders = [
    at(5.624, z + 1.573, -3.095, level),
    at(4.248, z - 0.331, 0.117, level),
  ]
  const lap = victoryLaps({ hiders, seekers: [start] })
  const p = { ...start }
  assert.equal(clearBody(start, start.heading), false)
  for (let i = 1; i <= 150; i++) {
    lap(i / 50, [...hiders, p])
    if (i >= 20) assert.ok(clearBody(p, p.heading))
    assert.ok(hiders.every((h) => !bodyContact(h, p)))
    if (i === 75) assert.ok(Math.hypot(p.x - start.x, p.z - start.z) > 0.1)
  }
})

test('in open space the seeker runs three small laps before reset', () => {
  const start = at(1, 6)
  const pose = { ...start }
  const lap = victoryLaps({ hiders: [], seekers: [start] })
  let radius = 0
  for (let i = 0; i <= 150; i++) {
    lap(i / 50, [pose])
    radius = Math.max(
      radius,
      Math.hypot(pose.x - start.x, pose.z - start.z) / 2,
    )
    if (i % 50 === 0) {
      assert.ok(
        Math.abs(
          Math.abs(pose.heading - start.heading) - (i / 50) * 2 * Math.PI,
        ) < 1e-6,
      )
      assert.ok(Math.hypot(pose.x - start.x, pose.z - start.z) < 1e-6)
    }
  }
  assert.ok(Math.abs(radius - 0.6) < 1e-6)
})
