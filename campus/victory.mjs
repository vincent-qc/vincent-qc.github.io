import { bodyContact } from './bodies.mjs'
import { clearBody } from './graph.mjs'
import { move } from './layout.mjs'
import { turnRate } from './game.mjs'

export const victorySeconds = 3
const frames = 150
const laps = 3
const tau = Math.PI * 2

// Tags can freeze a turning dragon with its snout across a wall face.
// Turn in place first. If the torso is too close to a rail to pivot,
// allow a short backward step while turning. Validate it with the lap.
function align(start, others) {
  if (clearBody(start, start.heading)) return start
  for (const d of [0, 0.08, 0.16, 0.24]) {
    const x = start.x - Math.sin(start.heading) * d
    const z = start.z - Math.cos(start.heading) * d
    for (let i = 1; i <= 20; i++) {
      for (const sign of [-1, 1]) {
        const heading =
          start.heading + (sign * i * turnRate * victorySeconds) / frames
        const p = {
          x,
          z,
          y: start.y,
          heading,
          fenceUp: start.fenceUp,
          bridgeRight: start.bridgeRight,
          hallsSwapped: start.hallsSwapped,
        }
        if (
          clearBody(p, heading, 0.035) &&
          !others.some((other) => bodyContact(p, other))
        )
          return p
      }
    }
  }
  return start
}

// Sample a tangent walking circle at physics resolution. Turn to face
// the start of the lap first if the straight-ahead approach is blocked.
function circle(start, anchor, radius, offset, direction, others, tracks) {
  const { heading } = anchor
  // In the half-tile alleys the tail cannot swing through a full turn.
  // Take little circular side steps while still facing along the alley.
  const shuffle = radius <= 0.25
  const tangent = heading + offset
  const turn = (shuffle ? heading : tangent) - start.heading
  const pivot = Math.ceil(
    ((Math.abs(turn) / turnRate) * frames) / victorySeconds,
  )
  const r = direction * radius
  const path = [start]
  const p = {
    x: start.x,
    y: start.y,
    z: start.z,
    fenceUp: start.fenceUp,
    bridgeRight: start.bridgeRight,
    hallsSwapped: start.hallsSwapped,
  }
  for (let i = 1; i <= frames; i++) {
    const angle =
      (direction * laps * tau * Math.max(0, i - pivot)) / (frames - pivot)
    p.heading =
      i < pivot
        ? start.heading + (turn * i) / pivot
        : shuffle
          ? heading + radius * Math.sin(angle)
          : tangent + angle
    const u = i < pivot ? i / pivot : 1
    const x =
      start.x +
      u * (anchor.x - start.x) +
      r * (Math.cos(tangent) - Math.cos(tangent + angle))
    const z =
      start.z +
      u * (anchor.z - start.z) +
      r * (Math.sin(tangent + angle) - Math.sin(tangent))
    move(p, x - p.x, z - p.z)
    if (
      Math.abs(x - p.x) + Math.abs(z - p.z) > 1e-6 ||
      ((i >= pivot || heading === start.heading) && !clearBody(p, p.heading)) ||
      others.some((other) => bodyContact(p, other)) ||
      tracks.some((track) => bodyContact(p, track[i]))
    )
      return null
    path.push({ ...p })
  }
  return path
}

export function victoryLaps({ hiders, seekers }) {
  const tracks = []
  for (const [index, start] of seekers.entries()) {
    const others = [...hiders, ...seekers.slice(index + 1)]
    const anchor = align(start, others)
    const turns = [0, 1, -1, 2, -2, 3, -3, 4]
    let path
    search: for (const radius of [0.6, 0.45, 0.35, 0.25, 0.14, 0.07]) {
      for (const turn of anchor === start || radius <= 0.25 ? turns : [0]) {
        for (const direction of [1, -1]) {
          path = circle(
            start,
            anchor,
            radius,
            (turn * tau) / 8,
            direction,
            others,
            tracks,
          )
          if (path) break search
        }
      }
    }
    // A narrow passage can prevent even a turn in place. Keep that
    // dragon marching on its spot instead of clipping through the glass.
    tracks.push(path ?? Array(frames + 1).fill(start))
  }
  return (seconds, poses) => {
    const frame = Math.min(frames, (seconds * frames) / victorySeconds)
    const i = Math.min(frames - 1, Math.floor(frame))
    const t = frame - i
    tracks.forEach((path, index) => {
      const a = path[i],
        b = path[i + 1],
        dest = poses[hiders.length + index]
      for (const key of ['x', 'z', 'heading'])
        dest[key] = a[key] + (b[key] - a[key]) * t
      dest.y = t < 0.5 ? a.y : b.y
    })
  }
}
