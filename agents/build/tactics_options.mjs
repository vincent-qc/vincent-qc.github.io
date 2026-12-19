import { visible } from '../recurrent/env.mjs'
import { local } from '../../little-worlds/physics.mjs'
import { escapes, quarry } from './quad_skills.mjs'
import { yawError } from './placement.mjs'
const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const clamp = (x) => Math.max(-10.9, Math.min(10.9, x))
const row = (type, vals) => [
  ...Array.from({ length: 8 }, (_, i) => +(i === type)),
  ...vals,
  ...Array(16 - vals.length).fill(0),
]
const sight = (w, a, b) => visible(w, { y: 0, ...a }, { y: 0, ...b }, 10)
const ring = Array.from({ length: 16 }, (_, i) => ({
  x: Math.cos((i * Math.PI) / 8),
  z: Math.sin((i * Math.PI) / 8),
}))
export function exposure(w, c) {
  const eyes = ring
    .map((u) => ({ x: c.x + 6 * u.x, z: c.z + 6 * u.z, y: 0 }))
    .filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < 11.5)
  return eyes.filter((p) => sight(w, p, c)).length / eyes.length
}
export function constructionOptions(w, home, a, list, t) {
  const anchored = { stones: w.stones, pieces: w.pieces.filter((p) => p.lock) }
  const before = exposure(anchored, home)
  const left = (150 - t) / 10
  for (const o of list) {
    if (o.idle) {
      o.features = row(0, [before, left / 15])
      o.guide = 0
      continue
    }
    const p = o.p,
      g = o.goal
    const after = exposure({ ...anchored, pieces: [...anchored.pieces, { ...p, ...g }] }, home)
    const gain = before - after,
      turn = Math.abs(yawError(g.yaw, p.yaw))
    const cost = d(a, p) / 4 + d(p, g) / 3 + turn * 0.7
    const feasible = left - cost
    const joins = g.contacts || 0
    o.features = row(1, [
      gain * 4,
      cost / 10,
      turn,
      joins / 2,
      feasible / 10,
      +!!o.action,
      p.width / 5,
      d(p, g) / 12,
      d(a, p) / 12,
      +(d(a, p) < d(w.actors[1 - a.id], p)),
      +(g.slot === 0),
      +(g.slot === 1),
      before,
      +(feasible < 1),
      d(g, home) / 5,
      +(cost < 2),
    ])
    o.guide = 10 * gain + 0.75 * joins - 0.24 * cost + Math.min(0, feasible - 1) + 0.55
  }
  return list
}
export function defend(w, home, a, red) {
  const options = escapes(w, a, red, home, w.actors[1 - a.id])
  const danger = red.filter((s) => sight(w, s, a)).length
  for (const p of options) {
    const nearest = Math.min(...red.map((s) => d(p, s)))
    const nearWall = Math.min(6, ...w.pieces.filter((x) => x.lock).map((x) => local(x, p).gap))
    const risky = p.f[13],
      stay = p.f[12]
    p.features = row(2, [
      ...p.f.slice(12),
      nearWall / 6,
      nearest / 12,
      danger,
      (d(a, home) - d(p, home)) / 3,
      +(!risky && stay),
      +(!risky && nearWall < 2),
      +(nearest < 4),
    ])
    p.guide =
      -5 * risky - 0.6 * d(p, home) - nearWall * 0.25 + 0.24 * nearest + stay * (danger ? -0.7 : 0.8)
  }
  return options
}
export function useful(w, p, b) {
  if (!p || !b || b.found || !p.lock || Math.abs(Math.cos(p.yaw)) < 0.9 || b.z >= p.z || d(p, b) > 6)
    return false
  const approach = { x: p.x, z: p.z + 3.5, y: 0 }
  return !sight(w, approach, b) && sight({ ...w, pieces: w.pieces.filter((q) => q !== p) }, approach, b)
}
export function attacks(w, a, peer, watch, t) {
  const blue = w.actors.slice(0, 2),
    red = w.actors.slice(2),
    r = w.ramps[0],
    options = []
  const preferred = quarry(a, blue, red)
  for (const target of blue) {
    if (target.found) continue
    const dx = target.x - a.x,
      dz = target.z - a.z,
      dist = d(a, target) || 1
    const barrier = w.pieces.find((p) => useful(w, p, target))
    const seen = sight(w, a, target)
    for (let k = 0; k < 5; k++) {
      const key = target.id * 5 + k
      if (watch.blocked(key, t) || (k === 4 && (!barrier || peer?.k === 4 || a.y > 0.1))) continue
      let p = target
      if (k === 4) p = r
      else if (k === 0)
        p = {
          x: clamp(target.x + 2.6 * Math.sin(target.heading)),
          z: clamp(target.z + 2.6 * Math.cos(target.heading)),
        }
      else if (k !== 3) {
        const sign = k === 1 ? 1 : -1
        p = { x: clamp(target.x + (sign * dz * 4) / dist), z: clamp(target.z - (sign * dx * 4) / dist) }
      }
      const duplicate = +(peer?.target === target),
        assigned = +(preferred === target)
      const open = +sight(w, p, target)
      const features = row(3 + k, [
        dist / 15,
        d(a, p) / 15,
        +seen,
        open,
        duplicate,
        assigned,
        +!!barrier,
        +(k === peer?.k),
        d(a, r) / 15,
        +(dist < 5),
        +(target.speed > 1),
        +(k === 4 && !!barrier),
        +(target.id === 0),
      ])
      const guide =
        1.4 * assigned -
        0.9 * duplicate -
        0.08 * dist +
        open +
        (k === 3 ? (seen ? 2 : 0.3) : 0) +
        (k === 4 ? 3.5 : 0)
      options.push({ p, k, key, target, barrier, features, guide })
    }
  }
  return options
}
