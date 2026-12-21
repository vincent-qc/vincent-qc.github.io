import { random, bankLip } from '../ski/env.mjs'
import { boardWidth, size } from './env.mjs'
import { lawnY, turfY, bankStep } from './banks.mjs'

const grass = ['#8fb957', '#99c360', '#94be57']
const stone = ['#b6aaa0', '#a19891', '#bbaea0', '#a9a199', '#a9a49e']
const slate = ['#928c87', '#847f81', '#968e86', '#817e7e']

export const rockRadius = boardWidth / 2 - 1.15
export const rockY = -3.1

// Like the ski rim, place one downward point per tile. Each corner
// shares a tip between its two sides, even beside the bridge.
function cliffFoot(i, n) {
  const step = n / (size * 2)
  const k = Math.floor(i / step)
  const t = (i % step) / step
  function depth(j) {
    if (j % 2) return 0.18
    if (j % (size * 2) === 0) return 1.65
    return [1.6, 1.2, 1.8, 2.25, 1.3, 1.95][(j / 2) % 6]
  }
  return rockY - depth(k) * (1 - t) - depth(k + 1) * t
}

// A shared point on the grass/stone seam keeps the facets watertight.
// Only broad panels get a dip, so short bevels stay clean at corners.
function turfEdge(faces, left, right, rockLeft, rockRight, rand) {
  const pick = (colors) => colors[Math.floor(rand() * colors.length)]
  const span = Math.hypot(right[0] - left[0], right[2] - left[2])
  if (span < 0.85 || rand() < 0.22) {
    faces.push([left, right, rockLeft, pick(stone)], [rockLeft, right, rockRight, pick(stone)])
    return
  }
  const t = 0.32 + rand() * 0.36
  const tip = left.map((v, i) => v + (right[i] - v) * t)
  tip[1] -= Math.min(0.46, span * 0.28) * (0.5 + 0.5 * rand())
  faces.push(
    [left, right, tip, pick(grass)],
    [left, tip, rockLeft, pick(stone)],
    [tip, right, rockRight, pick(stone)],
    [rockLeft, tip, rockRight, pick(stone)],
  )
}

// Each headland ends in the same three points as the bay wall. The lawn
// stops at the lip instead of stretching down the last two wet samples.
export function coast(rim, bottom) {
  const rand = random(731)
  const radius = boardWidth / 2,
    n = rim.length / 4
  const cap = [],
    faces = [],
    sections = []
  const at = (i) => rim[(i + rim.length) % rim.length]
  for (let i = 0; i < rim.length; i += n / (size * 2)) {
    const [x, y, z] = at(i)
    const mouth = y === lawnY && (at(i + 1)[1] === turfY ? 1 : at(i - 1)[1] === turfY ? -1 : 0)
    function edge(out, level) {
      return [x + (out * x) / radius, level, z + (out * z) / radius]
    }
    const foot = edge(rockRadius + 0.85 - radius, cliffFoot(i, n))
    const base = edge(rockRadius - radius, rockY)
    if (y === bottom) {
      sections.push({ i, crag: at(i), foot, base })
    } else if (mouth) {
      sections.push({ i, lip: at(i), turf: at(i + mouth), crag: at(i + 2 * mouth), foot, base })
    } else {
      const reach = i % n === 0 ? 0.32 : 0.65 + 0.75 * rand()
      const lip = edge(reach, lawnY)
      const turf = edge(reach - 0.1, lawnY - 0.25 - rand() * 0.21)
      const crag = edge(reach + rand() * 0.84 - 0.53, -2.54 + rand() * 1.24)
      sections.push({ i, lip, turf, crag, foot, base })
    }
  }

  function strip(a, b, c, d, colors) {
    const tint = colors[Math.floor(rand() * colors.length)]
    faces.push([a, b, c, tint], [c, b, d, tint])
  }
  for (const [index, a] of sections.entries()) {
    const b = sections[(index + 1) % sections.length]
    if (a.lip && b.lip) {
      const anchor = a.lip === at(a.i) ? b.lip : a.lip
      for (let i = a.i; i < (b.i || rim.length); i++) cap.push(...at(i), ...at(i + 1), ...anchor)
      if (a.lip !== at(a.i) && b.lip !== at(b.i)) cap.push(...a.lip, ...at(b.i), ...b.lip)
      strip(a.lip, b.lip, a.turf, b.turf, grass)
      turfEdge(faces, a.turf, b.turf, a.crag, b.crag, rand)
    }
    strip(a.crag, b.crag, a.foot, b.foot, slate)
    // Fold the points back to the tapered rock behind them.
    strip(a.foot, b.foot, a.base, b.base, ['#67646b', '#68656b', '#605e67'])
  }
  return { cap, faces }
}

// Follow ski's lip and submerged toe profile, with a thin turf layer
// and larger rock facets. Keep the grass level right up to the drop.
export function bayCliffs(shore, bottom) {
  const faces = []
  const rand = random(943)
  const pick = (palette) => palette[Math.floor(rand() * palette.length)]
  const last = shore.length - 1
  function section(i) {
    const [x, , z] = shore[i]
    const prev = shore[Math.max(0, i - 1)]
    const next = shore[Math.min(last, i + 1)]
    const dx = next[0] - prev[0],
      dz = next[2] - prev[2]
    const len = Math.hypot(dx, dz)
    const mouth = i === 0 || i === last
    function point(depth, h) {
      return [x + (depth * dz) / len, h, z - (depth * dx) / len]
    }
    const turf = point(
      mouth ? bankStep : bankLip * (0.3 + 0.3 * rand()),
      mouth ? turfY : lawnY - 0.24 - rand() * 0.25,
    )
    const toe = point(mouth ? 2 * bankStep : 0.3 + 0.15 * rand(), bottom)
    const h = -0.8 - 0.68 * rand()
    const rock = mouth
      ? point(bankStep * (1 + (h - turfY) / (bottom - turfY)), h)
      : point(0.14 + 0.2 * rand(), h)
    return { turf, rock, toe }
  }
  let a = section(0)
  for (let i = 0; i < last; ) {
    // Merge straight samples into broad facets. Always stop at a bend.
    let j = i + 1
    while (
      j < last &&
      j - i < 6 &&
      [0, 2].every(
        (k) => Math.abs(shore[j + 1][k] - shore[j][k] - (shore[j][k] - shore[j - 1][k])) < 1e-6,
      )
    )
      j++
    const b = section(j)
    const green = pick(grass)
    for (let k = i; k < j; k++) faces.push([shore[k], shore[k + 1], a.turf, green])
    faces.push([a.turf, shore[j], b.turf, green])
    turfEdge(faces, a.turf, b.turf, a.rock, b.rock, rand)
    faces.push([a.rock, b.rock, a.toe, pick(slate)], [a.toe, b.rock, b.toe, pick(slate)])
    a = b
    i = j
  }
  return faces
}
