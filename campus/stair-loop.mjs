import { flights, move } from './layout.mjs'
import { turnRate } from './game.mjs'

// Follow the center of the Gates flight. Keeping both turns on the flats
// isolates the landing transitions from changes in direction.
export const flight = flights[1]
export const fps = 60
const foot = flight[0],
  top = flight.at(-1)
export const axis = (foot.z + foot.Z) / 2
export const waypoints = [foot.x - 1.7, top.X + 1.7]

export function stairLoop() {
  const p = { x: waypoints[0], y: 0, z: axis, heading: Math.PI / 2 }
  const frames = []
  for (const sign of [1, -1]) {
    const target = waypoints[sign === 1 ? 1 : 0]
    // Ease into a steady pace across the flight.
    // Only the inspection loop sets a pace. Games keep their actual velocities.
    const pace = sign === 1 ? 1.18 : 1.34
    let velocity = 0
    while (Math.abs(target - p.x) > 1e-6) {
      const remaining = Math.abs(target - p.x)
      const onFlight = p.x >= foot.x && p.x <= top.X
      const distance = Math.max(0, foot.x - p.x, p.x - top.X)
      const flat = Math.min(1, distance / 1.1)
      const desired = pace * (1 - flat) + 2.45 * flat
      velocity = Math.min(
        velocity + 8 / fps,
        desired,
        Math.sqrt(16 * remaining),
      )
      const step = sign * Math.min(velocity / fps, remaining)
      frames.push({
        ...p,
        speed: Math.abs(step) * fps,
        phase: onFlight
          ? sign === 1
            ? 'Climbing'
            : 'Descending'
          : p.y
            ? 'Upper landing'
            : 'Lower landing',
      })
      // Match the walking tour's short collision substeps.
      const n = Math.ceil(Math.abs(step) / 0.04)
      const before = p.x
      for (let k = 0; k < n; k++) move(p, step / n, 0)
      if (p.x === before) throw new Error('Blocked stair waypoint')
    }
    const heading = p.heading
    const turnFrames = Math.ceil((1.5 * Math.PI * fps) / turnRate)
    for (let i = 1; i <= turnFrames; i++) {
      frames.push({
        ...p,
        speed: 0,
        turn: (p.heading - heading) / Math.PI,
        phase: sign === 1 ? 'Upper turn' : 'Lower turn',
      })
      const t = i / turnFrames
      p.heading = heading + Math.PI * t * t * (3 - 2 * t)
    }
  }
  return frames
}
