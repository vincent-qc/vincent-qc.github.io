import { random } from '../../lib/util/random.mjs'
import { bankLip, waterLevel } from '../../lib/sim/terrain.mjs'
import { boardWidth } from '../sim/env.mjs'
import { bankStep, landHeight } from '../sim/banks.mjs'

const grass = ['#8fb957', '#99c360', '#94be57']
const stone = ['#b6aaa0', '#a19891', '#bbaea0', '#a9a199', '#a9a49e']
const slate = ['#928c87', '#847f81', '#968e86', '#817e7e']

const shadow = ['#67646b', '#68656b', '#605e67']
export const cliffLayers = [shadow, slate]

// Use the mean surface, before wave displacement, for the visible bank.
export const surfaceY = level => level + 0.05
export const halfBank = (lip, level, offset = 0) =>
  lip + (surfaceY(level) - lip) * (0.5 + offset)

// A shared point on the grass/stone seam keeps the facets watertight.
// Only broad panels get a dip, so short bevels stay clean at corners.
function turfEdge(faces, left, right, rockLeft, rockRight, rand, maxDip = 0.46) {
  const pick = (colors) => colors[Math.floor(rand() * colors.length)]
  const span = Math.hypot(right[0] - left[0], right[2] - left[2])
  if (span < 0.85 || rand() < 0.22) {
    faces.push([left, right, rockLeft, pick(stone)], [rockLeft, right, rockRight, pick(stone)])
    return
  }
  const t = 0.32 + rand() * 0.36
  const tip = left.map((v, i) => v + (right[i] - v) * t)
  tip[1] -= Math.min(maxDip, span * 0.28) * (0.5 + 0.5 * rand())
  faces.push(
    [left, right, tip, pick(grass)],
    [left, tip, rockLeft, pick(stone)],
    [tip, right, rockRight, pick(stone)],
    [rockLeft, tip, rockRight, pick(stone)],
  )
}

// Keep the corners short and let the grassy headlands project farther
// between them.
export function headlandReach(corner, rand) {
  return corner ? 0.32 : 0.65 + 0.75 * rand()
}

export function edgePoint([x, y, z], out, level = y) {
  const radius = boardWidth / 2
  return [x + (out * x) / radius, level, z + (out * z) / radius]
}

export function bayCliffs(shore, bottom, bankLine) {
  const faces = []
  const rand = random(943)
  const pick = (palette) => palette[Math.floor(rand() * palette.length)]
  const last = shore.length - 1
  const level = waterLevel - landHeight
  function section(i) {
    const [x, y, z] = shore[i]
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
      // Leave headroom for the triangular dips between the samples.
      // The two ends must still meet the waterfall at the shared height.
      bankLine(y, level, mouth ? 0 : rand() * 0.18 - 0.15),
    )
    const toe = point(mouth ? 2 * bankStep : 0.3 + 0.15 * rand(), bottom)
    const h = surfaceY(level) + 0.32 - 0.46 * rand()
    const rock = mouth
      ? point(bankStep * (1 + (h - turf[1]) / (bottom - turf[1])), h)
      : point(0.14 + 0.2 * rand(), h)
    return { turf, rock, toe }
  }
  let a = section(0)
  for (let i = 0; i < last; ) {
    // Merge straight samples into broad facets. Always stop at a bend.
    const span = 4 + Math.floor(rand() * 5)
    let j = i + 1
    while (
      j < last &&
      j - i < span &&
      [0, 2].every(
        (k) => Math.abs(shore[j + 1][k] - shore[j][k] - (shore[j][k] - shore[j - 1][k])) < 1e-6,
      )
    )
      j++
    const b = section(j)
    const green = pick(grass)
    for (let k = i; k < j; k++) faces.push([shore[k], shore[k + 1], a.turf, green])
    faces.push([a.turf, shore[j], b.turf, green])
    turfEdge(faces, a.turf, b.turf, a.rock, b.rock, rand, 0.29)
    faces.push([a.rock, b.rock, a.toe, pick(slate)], [a.toe, b.rock, b.toe, pick(slate)])
    a = b
    i = j
  }
  return faces
}
