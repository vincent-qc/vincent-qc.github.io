import { local } from '../../little-worlds/physics.mjs'
import { visible } from '../recurrent/env.mjs'
import { flood } from './arena.mjs'

const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const routes = Array.from({ length: 12 }, (_, i) => [
  Math.cos((i * Math.PI) / 6),
  Math.sin((i * Math.PI) / 6),
])

// A short, reachable dash, or hold cover. One decision lasts 0.8 seconds.
export function escapes(w, a, red, center, peer) {
  const solids = [...w.pieces, ...w.stones, ...w.ramps]
  const options = []
  for (const [dx, dz] of [[0, 0], ...routes]) {
    const q = { x: a.x + dx * 2.75, z: a.z + dz * 2.75, y: 0 }
    const stay = !dx && !dz
    if (
      !stay &&
      (Math.max(Math.abs(q.x), Math.abs(q.z)) > 11.25 ||
        !visible(w, a, q) ||
        solids.some((p) => local(p, q).gap < 1.12) ||
        w.actors.some((b) => a !== b && d(q, b) < 2.27))
    )
      continue
    const danger = red.filter((s) => visible(w, s, q, 10)).length
    const near = Math.min(...red.map((s) => d(s, a)))
    const far = Math.min(...red.map((s) => d(s, q)))
    const travel = d(q, center)
    options.push({
      ...q,
      f: Array(12)
        .fill(0)
        .concat([
          +stay,
          danger,
          (far - near) / 3,
          travel / 10,
          +(d(q, peer) < 2.5),
          +(stay && near < 5),
        ]),
    })
  }
  return options
}

export function route(w, a, b) {
  const map = { ...w, actors: [w.actors[0], w.actors[1], a] }
  return flood(map, 0.55, false).waypoint(b) ?? b
}

// Assign the nearer seeker to each live target when the pair is split.
export function quarry(a, blue, red) {
  const live = blue.filter((b) => !b.found)
  if (live.length < 2) return live[0]
  const swap = d(red[0], live[1]) + d(red[1], live[0]) < d(red[0], live[0]) + d(red[1], live[1])
  return live[(a.id - 2) ^ Number(swap)]
}

// Detect lack of net progress even when the physics engine reports contact jitter.
export function recovery(w, engine) {
  const tracks = w.actors.map(() => null)
  return (a, t, phase, jobs, drive) => {
    let track = tracks[a.id]
    if (!track || track.phase !== phase) {
      track = tracks[a.id] = { x: a.x, z: a.z, phase, since: t, retry: 0 }
    }
    if (t < track.retry) return track.escape
    if (d(track, a) > 0.3) {
      track.x = a.x
      track.z = a.z
      track.since = t
    }
    if (t - track.since < 15) return drive(a)
    if (a.held) engine.release(a, undefined, false)
    jobs[a.id] = null
    const walls = [...w.pieces, ...w.stones, ...w.ramps]
    const choices = routes.map(([dx, dz]) => {
      const q = { x: a.x + dx * 1.55, z: a.z + dz * 1.55, y: 0 }
      const clearance = Math.min(
        12.5 - Math.max(Math.abs(q.x), Math.abs(q.z)),
        ...walls.map((p) => local(p, q).gap),
        ...w.actors.filter((b) => a !== b).map((b) => d(b, q) - 1.15),
      )
      return { x: dx * 2.7, z: dz * 2.7, score: clearance + (visible(w, a, q) ? 1 : 0) }
    })
    track.escape = choices.sort((a, b) => b.score - a.score)[0]
    track.retry = t + 6
    track.since = t
    return track.escape
  }
}

// Measure progress toward the task, independently of the contact-jitter watchdog.
// Keep the high-water mark through retries, so walking in circles cannot reset it.
export function progressWatch() {
  const records = new Map(),
    blocked = new Map()
  return {
    blocked: (key, t) => t < (blocked.get(key) ?? 0),
    update(key, t, remaining, stage) {
      let prev = records.get(key)
      if (
        !prev ||
        t - prev.last > 10 ||
        stage > prev.stage ||
        (stage === prev.stage && remaining < prev.best - 0.28)
      ) {
        records.set(key, { stage, best: remaining, since: t, last: t })
        return false
      }
      prev.last = t
      if (t - prev.since < 30) return false
      blocked.set(key, t + 35)
      records.delete(key)
      return true
    },
  }
}
