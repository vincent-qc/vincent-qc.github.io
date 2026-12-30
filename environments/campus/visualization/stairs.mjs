import { layoutFor, level, underpass, groundHeight } from '../sim/layout.mjs'
import { dragonScale, sizeRatio } from '../sim/bodies.mjs'

export { dragonScale }
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const mix = (a, b, t) => a + (b - a) * t

// Integral of a smoothstep. Round the center of mass over both landings
// while the fore and hind paws are on surfaces at different heights.
const span = 0.45
function ramp(x) {
  const t = clamp((x + span) / (2 * span))
  return Math.max(0, x - span) + span * t ** 3 * (2 - t)
}

export function stairPose(p, heading) {
  // Sample a body length across the grade to soften pitch at both lips.
  if (
    p.y <= 0 &&
    p.z >= underpass.z &&
    p.z <= underpass.Z &&
    p.x >= underpass.x - span &&
    p.x <= underpass.X + span
  ) {
    const slope =
      (groundHeight(p.x + span, p.z) - groundHeight(p.x - span, p.z)) /
      (2 * span)
    return {
      y: p.y,
      pitch: -Math.atan(Math.sin(heading) * slope),
      roll: Math.atan(Math.cos(heading) * slope),
      weight: 0,
    }
  }
  for (const [i, flight] of layoutFor(p).flights.entries()) {
    const foot = flight[0]
    const north = i === 0
    if (north ? p.x < foot.x || p.x > foot.X : p.z < foot.z || p.z > foot.Z)
      continue
    const rise = north ? foot.Z - p.z : p.x - foot.x
    const step = foot.top
    const center = rise + step / 2
    // Self-play interpolates horizontal motion but picks the nearer tick's
    // tread height. Keep the slope active across that small boundary overlap.
    if (
      center < -0.85 ||
      center > level + 0.85 ||
      Math.abs(p.y - Math.min(level, Math.max(0, rise))) > 1.5 * step
    )
      continue
    const slope =
      smooth((center + span) / (2 * span)) -
      smooth((center - level + span) / (2 * span))
    const along = north ? -Math.cos(heading) : Math.sin(heading)
    const across = north ? Math.sin(heading) : Math.cos(heading)
    return {
      y: ramp(center) - ramp(center - level),
      pitch: -Math.atan(along * slope),
      roll: Math.atan(across * slope),
      rise,
      step,
      along,
      across,
      weight:
        smooth((Math.min(center, level - center) + 0.85) / 0.48) *
        smooth((Math.abs(along) - 0.68) / 0.28),
    }
  }
  return { y: p.y, pitch: 0, roll: 0, weight: 0 }
}

// Each paw takes alternate treads. Index the stride by distance so pausing,
// changing pace and replaying a frame all preserve the planted foot.
export function pawTarget({ rise, step, along }, index) {
  const direction = Math.sign(along)
  const front = index >= 2
  const offset = (front ? 0.19 : -0.21) + (direction > 0 ? -0.08 : 0.105)
  const inset = direction > 0 ? 0.051 : 0.088
  const side = index % 2
  const stride = ((direction * (rise - inset) + offset) / step - side) / 2
  const cycle = Math.floor(stride)
  const start = direction * (2 * cycle + side)
  const end = start + 2 * direction
  const height = (i) => Math.max(0, Math.min(level, (i + 1) * step))
  const t = clamp((stride - cycle - 0.23) / 0.54)
  const reach = direction > 0 ? smooth((t - 0.23) / 0.77) : smooth(t / 0.77)
  const lift = direction > 0 ? smooth(t / 0.77) : smooth((t - 0.23) / 0.77)
  const swing = Math.sin(Math.PI * t) ** 2
  // The last stride straddles the landing edge for longer than a full stride.
  const crossesLip = Math.min(start, end) === Math.round(level / step) - 2
  const arc = crossesLip ? 0.19 : direction > 0 ? 0.08 : 0.066
  return {
    x: mix(start, end, reach) * step + inset,
    y: mix(height(start), height(end), lift) + 0.0655 * sizeRatio + arc * swing,
    curl: -0.015 - 0.245 * swing,
  }
}

function climb(a, pose, time) {
  const { weight, pitch, rise, along } = pose
  const direction = Math.sign(along)
  const { back, head, rudder, tip, wings } = a
  const foot = smooth(1 - Math.abs(rise + 0.14) / 0.52)
  const liftTail = direction < 0 ? smooth(1 - Math.abs(rise + 0.36) / 1.05) : 0
  // Let the shoulders shift slowly even when the paws take rapid steps.
  const phase = time * 7 + a.index
  const sway = 0.026 * Math.sin(phase)
  const flex = 0.014 * Math.sin(phase - 0.8)
  const breath = 0.007 * Math.sin(time * 3.1 + a.index * 2)
  back.position.y = mix(back.position.y, 0.51 + 0.05 * foot + breath, weight)
  back.rotation.x = mix(back.rotation.x, -pitch * 0.19 + flex, weight)
  back.rotation.z = mix(back.rotation.z, sway, weight)
  head.rotation.x = mix(
    head.rotation.x,
    -0.095 - pitch * 0.5 - flex * 0.6,
    weight,
  )
  head.rotation.y *= 1 - 0.7 * weight
  head.rotation.z = mix(head.rotation.z, -sway * 0.6, weight)
  rudder.rotation.x += weight * (0.23 - 0.39 * pitch + 0.56 * liftTail)
  tip.rotation.x += weight * (0.12 + 0.22 * liftTail)
  for (const { side, wing } of wings) {
    wing.rotation.y = mix(wing.rotation.y, side * 0.22, weight)
    wing.rotation.z = mix(wing.rotation.z, side * 0.09, weight)
  }
  // Transform the planted ankle from the stair profile back to the tilted rig.
  const c = Math.cos(pitch),
    s = Math.sin(pitch)
  a.paws.forEach((paw, i) => {
    // Angled approaches put the left and right shoulders at different risers.
    const track = rise + pose.across * paw.position.x * dragonScale
    const target = pawTarget({ ...pose, rise: track }, i)
    const forward = (target.x - track) / (along * dragonScale)
    const up = (target.y - pose.y) / dragonScale
    paw.position.y = mix(
      paw.position.y,
      (c * up + s * forward - Math.sin(pose.roll) * paw.position.x) /
        Math.cos(pose.roll),
      weight,
    )
    paw.position.z = mix(paw.position.z, c * forward - s * up, weight)
    paw.rotation.x = mix(paw.rotation.x, target.curl - pitch, weight)
    paw.scale.z = mix(1, 0.76, weight)
  })
}

// Shared by campus matches, the walking tour and the fixed stair loop.
export function poseDragon(a, player, now, dt, speed) {
  a.root.rotation.y = a.heading = player.heading ?? Math.PI
  a.caught = !!player.caught
  a.pose(now / 1000, dt, speed, false, false, false)
  const pose = stairPose(player, a.root.rotation.y)
  a.root.rotation.x = pose.pitch
  a.root.rotation.z = pose.roll
  a.root.position.set(player.x, pose.y, player.z)
  if (pose.weight && !a.caught) climb(a, pose, now / 1000)
  else for (const paw of a.paws) paw.scale.z = 1

  // Draw the wings in and damp the tail swing as the dragon enters the
  // narrow bridge. The tail still passes the rails a few steps into descent.
  // Use animated height to leave the underpass gait unaffected.
  const { deck } = layoutFor(player)
  const approach = Math.max(deck.z - player.z, player.z - deck.Z, 0)
  const inset = Math.min(player.x - deck.x, deck.X - player.x)
  const near = smooth(inset / 0.35) * smooth(pose.y) * smooth(2 - approach)
  if (near && !a.caught) {
    const tuck = near * smooth(1 - approach / 0.95)
    for (const { side, wing } of a.wings)
      wing.rotation.y = mix(wing.rotation.y, side * 0.7, tuck)
    a.head.rotation.y *= 1 - 0.25 * near
    a.rudder.rotation.y *= 1 - 0.2 * near
    a.tip.rotation.y *= 1 - 0.2 * near
  }
}
