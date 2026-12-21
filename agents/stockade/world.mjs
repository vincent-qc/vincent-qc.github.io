import { quadrants } from './quadrants.mjs'
import { create, north } from '../../little-worlds/fort.mjs'
import { physics, local } from '../../little-worlds/physics.mjs'
import { rng } from '../game.mjs'
import { clearance, flood } from '../build/arena.mjs'
import { visible } from '../recurrent/env.mjs'

export const prep = 150,
  end = 270,
  dt = 0.1
const hall = north.map((p) => ({ ...p, width: p.w, depth: p.d, yaw: 0 }))
export function layout(seed, scatter = false) {
  const quad = scatter === 'quad' || scatter === 'quad-fixed'
  const lengths = rng(Math.imul(seed, 1234567) ^ 4321)
  const random = rng(Math.imul(seed, 2654435761) ^ 1537)
  const range = (a, b) => a + random() * (b - a)
  for (let attempt = 0; attempt < 200; attempt++) {
    const w = create()
    w.pieces = []
    w.tipInset = 0.38
    w.stones = []
    w.ramps = []
    if (quad) return quadrants(w, random, lengths, scatter === 'quad')
    w.actors.forEach((a, i) =>
      Object.assign(
        a,
        i < 2
          ? { x: range(-1, 1), z: 1.5 + (i ? 1 : -1) * range(1.25, 2) }
          : { x: (i === 2 ? -1 : 1) * 9, z: range(-7, 8), waiting: true },
      ),
    )
    const scenery = [...hall, ...w.stones, ...w.ramps]
    if (w.actors.some((a) => scenery.some((p) => local(p, a).gap < 1.25))) continue
    for (let i = 0; i < 4; i++) {
      for (let trial = 0; trial < 100; trial++) {
        const sign = i % 2 ? 1 : -1
        const width = i < 2 ? 7.6 : 5.79,
          depth = 0.95
        const p = {
          width,
          depth,
          w: width,
          d: depth,
          angle: 0,
          lock: null,
          held: null,
          lightweight: true,
          tipInset: w.tipInset,
          x: scatter ? range(-9, 9) : i < 2 ? range(-3, 3) : sign * range(6, 9),
          z: scatter ? range(-7, 9) : i < 2 ? 1.5 + sign * range(5.4, 8) : range(-2, 5),
          yaw: scatter ? range(-Math.PI, Math.PI) : (i < 2 ? 0 : Math.PI / 2) + range(-0.85, 0.85),
        }
        const c = Math.abs(Math.cos(p.yaw)),
          s = Math.abs(Math.sin(p.yaw))
        if (
          Math.abs(p.x) + (c * width + s * depth) / 2 > 10.8 ||
          Math.abs(p.z) + (s * width + c * depth) / 2 > 10.8
        )
          continue
        if ([...scenery, ...w.pieces].some((q) => clearance(p, q) < 1.1)) continue
        if (w.actors.some((a) => local(p, a).gap < 1.35)) continue
        w.pieces.push(p)
        break
      }
    }
    if (
      w.pieces.length === 4 &&
      [2, 3].every((i) => routes(w, i).length.every((v) => v > 0 && v < 40))
    ) {
      return w
    }
  }
  throw Error('Could not generate map ' + seed)
}
export const routes = (w, i) =>
  flood({ ...w, actors: [...w.actors.slice(0, 2), w.actors[i]] }, 0.25, false)
export function world(seed, scatter) {
  const w = layout(seed, scatter),
    engine = physics(w)
  let tick = 0
  function step(commands) {
    const inputs = {}
    for (const a of w.actors) {
      if (a.waiting || a.found) continue
      const { x = 0, z = 0, angular = 0, op } = commands[a.id] ?? {}
      if (op === 'release') engine.release(a, undefined, false)
      if (op === 'grab' && !a.held) engine.action(a, 'grab')
      if (op === 'lock' && a.held) engine.action(a, 'lock')
      inputs[a.id] = { x, z, angular: Math.max(-1, Math.min(1, angular)) }
    }
    engine.step(dt, inputs)
    if (++tick === prep) {
      for (const a of w.actors.slice(0, 2)) engine.release(a, undefined, false)
      for (const a of w.actors.slice(2)) engine.spawn(a)
    }
    if (tick > prep)
      for (const a of w.actors.slice(0, 2)) {
        if (!a.found && w.actors.slice(2).some((s) => visible(w, s, a, 8.5))) engine.freeze(a)
      }
  }
  return {
    w,
    step,
    get tick() {
      return tick
    },
    nearest: engine.nearest,
    motion: engine.motion,
  }
}
