import fs from 'node:fs'
import assert from 'node:assert/strict'
import { actor } from './actor.mjs'
import { game, end, prep } from './game.mjs'
import { local } from '../../little-worlds/physics.mjs'

// Ground connectivity uses the Full agent radius. Ignore ramps and loose props.
function closed(w, includeLocks) {
  const walls = [...w.hall, ...w.stones, ...w.pieces.filter((p) => includeLocks && p.lock)]
  const center = Math.floor((w.limit - w.actorRadius) * 10),
    n = 2 * center + 1,
    at = (i) => (i - (n - 1) / 2) * 0.1
  const index = (a) => Math.round(a.x * 10 + center) + n * Math.round(a.z * 10 + center)
  const map = new Uint8Array(n * n)
  for (let i = 0; i < map.length; i++) {
    const a = { x: at(i % n), z: at(Math.floor(i / n)) }
    if (walls.some((p) => local(p, a).gap < w.actorRadius - 0.01)) map[i] = 1
  }
  // An agent touching a panel can round into the inflated panel by half a cell.
  const start = w.actors.map((a) => {
    const k = index(a)
    if (map[k] === 0) return k
    let best,
      distance = 0.18
    for (const dx of [-1, 0, 1])
      for (const dz of [-1, 0, 1]) {
        const j = k + dx + n * dz
        const d = Math.hypot(at(j % n) - a.x, at(Math.floor(j / n)) - a.z)
        if (map[j] === 0 && d < distance) {
          best = j
          distance = d
        }
      }
    return best
  })
  if (start.includes(undefined)) return null
  const q = start.slice(2)
  for (const i of q) map[i] = 2
  function visit(i) {
    if (map[i] === 0) {
      q.push(i)
      map[i] = 2
    }
  }
  for (const i of q) {
    if (i % n) visit(i - 1)
    if (i % n < n - 1) visit(i + 1)
    visit(i - n)
    visit(i + n)
  }
  return start.slice(0, 2).every((i) => !map[i])
}
const bytes = fs.readFileSync(new URL('full.bin', import.meta.url))
const f = actor(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
const count = Number(process.argv[2] || 5)
let total = 0,
  built = 0,
  unknown = 0,
  elapsed = 0,
  locks = 0,
  grabs = 0
for (let seed = 1; seed <= count; seed++) {
  const { w, step } = game(seed, f)
  let stats, enclosed, locked
  for (let t = 0; t < end; t++) {
    const start = performance.now()
    stats = step()
    elapsed += performance.now() - start
    if (t === prep - 1) {
      locked = w.pieces.filter((p) => p.lock === 'blue').length
      const after = closed(w, true)
      enclosed = after === true && closed(w, false) === false
      unknown += +(after === null)
      built += +enclosed
      locks += locked
    }
    for (const a of [...w.actors, ...w.pieces, ...w.ramps])
      assert.ok(Number.isFinite(a.x + a.z + (a.yaw ?? a.heading)))
  }
  total += stats.hidden
  grabs += stats.grabs
  console.log({ seed, locked, enclosed, ...stats })
}
console.log({
  count,
  built,
  unknown,
  locks,
  grabs,
  hidden: total / (count * (end - prep)),
  ms: elapsed / (count * end),
})
