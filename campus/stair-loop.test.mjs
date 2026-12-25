import { test } from 'node:test'
import assert from 'node:assert/strict'
import { axis, flight, fps, stairLoop, waypoints } from './stair-loop.mjs'
import { stairPose, pawTarget } from './stairs.mjs'
import { sizeRatio } from './bodies.mjs'
import { level } from './layout.mjs'
import { turnRate } from './game.mjs'

test('fixed stair loop crosses every Gates tread in both directions and turns on the flats', () => {
  const loop = stairLoop()
  assert.deepEqual(stairLoop(), loop)
  for (const [phase, sign] of [
    ['Climbing', 1],
    ['Descending', -1],
  ]) {
    const pass = loop.filter((p) => p.phase === phase)
    assert.ok(
      flight.every((step) =>
        pass.some((p) => p.x >= step.x && p.x <= step.X && p.y === step.top),
      ),
    )
    assert.ok(
      pass.every(
        (p) => p.z === axis && sign * stairPose(p, p.heading).pitch < 0,
      ),
    )
  }
  for (const [i, p] of loop.entries()) {
    const q = loop[(i + 1) % loop.length]
    assert.ok(Math.abs(q.x - p.x) <= p.speed / fps + 1e-8)
    const delta = Math.acos(Math.cos(q.heading - p.heading))
    assert.ok(delta <= turnRate / fps + 1e-8)
    if (delta > 1e-6) {
      assert.equal(p.speed, 0)
      assert.ok(p.y === 0 || p.y === level)
      assert.ok(Math.abs(p.x - waypoints[Number(p.y === level)]) < 1e-6)
    }
  }
})

test('paws hold alternate treads through the climb and descent', () => {
  const loop = stairLoop()
  for (const phase of ['Climbing', 'Descending']) {
    const planted = [new Set(), new Set(), new Set(), new Set()]
    let previous = []
    for (const p of loop.filter((p) => p.phase === phase)) {
      const pose = stairPose(p, p.heading)
      assert.equal(pose.weight, 1)
      const feet = planted.map((_, i) => pawTarget(pose, i))
      for (const [i, paw] of feet.entries()) {
        const tread = Math.floor(paw.x / pose.step)
        const surface = Math.max(0, Math.min(level, (tread + 1) * pose.step))
        assert.ok(paw.y >= surface + 0.0655 * sizeRatio - 1e-6)
        if (
          tread < 0 ||
          tread >= flight.length ||
          previous[i]?.x !== paw.x ||
          previous[i]?.y !== paw.y
        )
          continue
        assert.ok(Math.abs(paw.y - surface - 0.0655 * sizeRatio) < 1e-6)
        assert.equal(tread % 2, i % 2)
        planted[i].add(tread)
      }
      previous = feet
    }
    for (const holds of planted) assert.ok(holds.size >= 3)
    assert.equal(
      new Set(planted.flatMap((holds) => [...holds])).size,
      flight.length,
    )
  }
})

test('the body rolls onto the incline and off again without a landing snap', () => {
  const frames = stairLoop()
  const poses = frames.map((p) => stairPose(p, p.heading))
  for (const [i, pose] of poses.entries()) {
    const next = poses[(i + 1) % poses.length]
    assert.ok(Math.abs(next.y - pose.y) <= frames[i].speed / fps + 1e-6)
    assert.ok(Math.abs(next.pitch - pose.pitch) < 0.06)
    if (frames[i].turn != null) assert.equal(pose.weight, 0)
  }
})

test('the loop holds a constant speed across each flight', () => {
  const loop = stairLoop()
  for (const phase of ['Climbing', 'Descending']) {
    const speeds = loop.filter((p) => p.phase === phase).map((p) => p.speed)
    assert.ok(Math.max(...speeds) - Math.min(...speeds) < 1e-8)
  }
})

test('interpolating across a riser keeps the spine on the incline', () => {
  const edge = flight[4]
  const point = { x: edge.x - 0.03, z: axis, y: edge.top }
  const descending = -Math.PI / 2
  const before = stairPose(point, descending)
  const after = stairPose({ ...point, y: flight[3].top }, descending)
  assert.equal(before.pitch, Math.PI / 4)
  assert.equal(before.y, after.y)
  assert.equal(before.pitch, after.pitch)
  assert.equal(stairPose({ ...point, y: 0 }, descending).weight, 0)
})
