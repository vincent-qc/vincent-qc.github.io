import { quadLimit } from '../build/quad.mjs'
import { height } from '../../little-worlds/fort.mjs'

// Slots run along the outer horizontal, outer vertical and inner horizontal edges.
const patterns = ['WW', 'H-H', 'WH', 'HHH', 'HW']
export function quadrants(w, random, lengths, variable) {
  w.limit = quadLimit
  w.quad = true
  w.patterns = []
  const pool = patterns.slice()
  const rampCell = Math.floor(random() * 4)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const cell = w.patterns.length
      const pattern = pool.splice(Math.floor(random() * pool.length), 1)[0]
      w.patterns.push(pattern)
      const slots = [
        { x: sx * 6, z: sz * 8, yaw: 0 },
        { x: sx * 10.3, z: sz * (pattern === 'WH' ? 4.65 : 5.2), yaw: Math.PI / 2 },
        { x: sx * 6, z: sz * 2.5, yaw: 0 },
      ]
      for (const [i, kind] of [...pattern].entries()) {
        const pose = slots[i]
        if (kind === 'W') {
          // Join the two stone arms at their centerlines.
          w.stones.push({
            ...pose,
            ...(i === 0 ? { x: sx * 6.8 } : { z: sz * 5.5 }),
            width: i === 0 ? 7 : 5,
            depth: 0.95,
            fixed: true,
          })
        } else if (kind === 'H') {
          const width =
            (i === 1 ? 5.79 : 7.2) + (variable ? (lengths() - 0.5) * (i === 1 ? 1 : 1.2) : 0)
          w.pieces.push({
            ...pose,
            width,
            w: width,
            d: 0.95,
            depth: 0.95,
            angle: 0,
            held: null,
            lock: null,
            lightweight: true,
            tipInset: w.tipInset,
          })
        }
      }
      if (cell === rampCell)
        w.ramps.push({
          x: sx * 6,
          z: sz * 5.25,
          w: height,
          d: height,
          width: height,
          depth: height,
          yaw: sz > 0 ? 0 : Math.PI,
          angle: 0,
          stair: true,
          wedge: true,
          held: null,
          lock: null,
        })
    }
  w.actors.forEach((a, i) =>
    Object.assign(a, { x: (i % 2 ? 1 : -1) * (i < 2 ? 1.3 : 10), z: 0, waiting: i >= 2 }),
  )
  return w
}
