import { put, group, tree, solid, crown, round, crownGreen, wood } from '../../lib/visualization/trees.js'
import * as T from 'three'
import { tile } from '../../lib/sim/grid.mjs'
import { block as box, fremont, salesforce, transamerica } from './landmarks.js'

const cream = '#f9eed5', ink = '#394958'
function rod(g, color, a, b, width) {
  const start = new T.Vector3(...a),
    end = new T.Vector3(...b)
  const m = start.clone().lerp(end, 0.5)
  const bar = box(g, color, m.x, m.y, m.z, width, start.distanceTo(end), width)
  bar.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize())
}
// Ski Mountain's three-tier, six-sided fir at unit spread. Use the
// broadleaf palette and leave the snow caps on the mountain.
function fir() {
  const g = group()
  box(g, wood, 0, 0.52, 0, 0.46, 1.04, 0.46)
  // Lift the three tiers together to clear the steepest grass slopes.
  for (const [y, radius, color] of [
    [1.14, 1.02, '#397652'],
    [1.765, 0.81, '#549c55'],
    [2.39, 0.6, crownGreen],
  ]) round(g, color, 0, y + 0.1, 0, radius, 1.5, 0, 6)
  return g
}

export function grove(trees) {
  const g = group()
  for (const { pine, fir: conifer, x, z, size } of trees) {
    // Fit the 1.02-radius skirt to the same 0.68 tree footprint.
    if (conifer) put(g, fir(), x, z, size * (2 / 3))
    else put(g, tree(pine), x, z, size)
  }
  return g
}
function pad(g, w, d, col = '#d5d1bf') {
  box(g, col, 0, 0.045, 0, w, 0.09, d)
}

// Plan the paving in local X/Z. Clipped corners echo the island's paths.
const plazaY = 0.07
function pavingRect(left, front, right, back, cut) {
  return [
    [left + cut, front],
    [right - cut, front],
    [right, front + cut],
    [right, back - cut],
    [right - cut, back],
    [left + cut, back],
    [left, back - cut],
    [left, front + cut],
  ]
}

function plaza(w, d) {
  const g = group()
  const outline = pavingRect(-w / 2, -d / 2, w / 2, d / 2, 0.34)
  const floor = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)))
  const slab = new T.ExtrudeGeometry(floor, { depth: plazaY, bevelEnabled: false })
  solid(g, slab, '#e4d3b6', 0, 0, 0).rotation.x = -Math.PI / 2
  return g
}

function towerRow(towers, vertical = false) {
  const length = towers.length * tile - 0.27
  const width = tile - 0.27
  const g = vertical ? plaza(width, length) : plaza(length, width)
  for (const [i, tower] of towers.entries()) {
    const along = (i - (towers.length - 1) / 2) * tile
    const x = vertical ? 0 : along,
      z = vertical ? along : 0
    put(g, tower(), x, z, 1, plazaY).scale.set(0.92, 0.79, 0.92)
  }
  return g
}

const towers = [salesforce, transamerica, fremont]
export function skyline({ w, d, spare = 2 }) {
  const length = Math.max(w, d)
  const row = length === 2 ? towers.filter((_, i) => i !== spare) : towers.slice(0, length)
  if (d === 3) [row[0], row[1]] = [row[1], row[0]]
  return towerRow(row, d > w)
}

// Clipped hedges between the lagoon lip and the colonnades. The wider
// bed turns back along the arcade, leaving the central arch unobstructed.
function palaceHedges(g) {
  const bed = (outline, height) => {
    const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x, -z)))
    const hedge = new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
    hedge.rotateX(-Math.PI / 2)
    solid(g, hedge, crownGreen, 0, 0, 0)
  }
  bed(
    [
      [-1.06, -0.44],
      [-1.94, -0.19],
      [-2.43, -0.36],
      [-2.46, 0.2],
      [-2.17, 0.73],
      [-1.89, 0.87],
      [-1.56, 0.61],
      [-1.37, 0.22],
      [-1, -0.16],
    ],
    0.48,
  )
  bed(
    [
      [1.16, -0.36],
      [1.98, -0.21],
      [2.34, -0.35],
      [2.28, 0.13],
      [1.95, 0.52],
      [1.58, 0.42],
      [1.14, -0.05],
    ],
    0.39,
  )
}

// A lagoon-facing octagon with eight sandstone arches.
function palace() {
  const g = group(),
    sand = '#dbad79',
    trim = '#f0ce9a'
  const hall = put(g, group(), 0, 1.02)
  const eighth = Math.PI / 4
  const drum = (r, y, h, col) => {
    const ring = round(hall, col, 0, y, 0, r, h, r, 8)
    ring.rotation.y = eighth / 2
  }
  drum(1.55, 0.065, 0.13, '#d6bd94')
  drum(1.46, 2.04, 0.15, trim)
  drum(1.38, 2.35, 0.5, sand)
  drum(1.43, 2.62, 0.095, trim)
  round(hall, '#ae7855', 0, 2.715, 0, 1.23, 0.105, 1.18, 16)
  // Three broad tiers of sloping facets, with no lantern at the crown.
  for (const [lo, hi, r, top] of [
    [2.765, 3.01, 1.17, 0.96],
    [3.01, 3.2, 0.96, 0.57],
    [3.2, 3.265, 0.57, 0.16],
  ])
    round(hall, '#efdfc3', 0, (lo + hi) / 2, 0, r, hi - lo, top, 16)

  const arch = new T.Shape()
  arch.moveTo(-0.51, 2)
  arch.lineTo(-0.51, 0.13)
  arch.lineTo(-0.365, 0.13)
  for (let j = 0; j <= 8; j++) {
    const a = (j * Math.PI) / 8
    arch.lineTo(-0.365 * Math.cos(a), 1.47 + 0.365 * Math.sin(a))
  }
  arch.lineTo(0.365, 0.13)
  arch.lineTo(0.51, 0.13)
  arch.lineTo(0.51, 2)
  arch.closePath()
  const opening = new T.ExtrudeGeometry(arch, { depth: 0.26, bevelEnabled: false })
  const foot = 0.425, capital = 1.82
  const mid = (foot + capital) / 2, height = capital - foot
  for (let i = 0; i < 8; i++) {
    const face = put(hall, group(), 0, 0, 1, 0, i * eighth)
    solid(face, opening, sand, 0, 0, 1)
    const pier = put(hall, group(), 0, 0, 1, 0, (i + 0.5) * eighth)
    box(pier, trim, 0, 0.27, 1.29, 0.42, 0.31, 0.42)
    // A narrow terracotta pilaster leaves the sandstone visible on both sides.
    box(pier, sand, 0, mid, 1.2, 0.42, height, 0.24)
    box(pier, '#af6746', 0, mid, 1.395, 0.28, height, 0.15)
    box(pier, trim, 0, 1.9, 1.29, 0.44, 0.16, 0.44)
    box(pier, '#c89260', 0, 2.37, 1.32, 0.27, 0.55, 0.2)
    box(pier, trim, 0, 2.67, 1.33, 0.31, 0.11, 0.24)
  }

  // Mirror two freestanding colonnades with a gap beside the rotunda.
  const arc = [
    [1.67, 2.1],
    [2.22, 1.78],
    [2.65, 1.34],
    [2.91, 0.77],
    [2.98, 0.11],
  ]
  for (const sign of [-1, 1]) {
    for (const [i, [x, z]] of arc.entries()) {
      if (i % 2 === 0) {
        box(g, sand, sign * x, 0.71, z, 0.32, 1.42, 0.34)
        box(g, trim, sign * x, 1.45, z, 0.42, 0.21, 0.41)
      } else {
        round(g, trim, sign * x, 0.62, z, 0.112, 1.24, 0.093, 8)
      }
      if (i === 0) continue
      const [u, v] = arc[i - 1],
        dx = sign * (x - u),
        dz = z - v
      for (const [y, h, w, color] of [
        [0.085, 0.17, 0.37, sand],
        [1.19, 0.16, 0.255, sand],
        [1.3, 0.08, 0.3, trim],
      ])
        box(
          g,
          color,
          (sign * (u + x)) / 2,
          y,
          (z + v) / 2,
          w,
          h,
          Math.hypot(dx, dz) + 0.03,
        ).rotation.y = Math.atan2(dx, dz)
    }
  }
  palaceHedges(g)
  return g
}
function victorian(color, roof) {
  const g = group()
  const polygon = (points) => new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  const extrude = (shape, depth) => new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false })

  // Keep the original ridge and overhang. The lower wall makes the pitch steeper.
  const peak = 2.18 + 0.34 * Math.tan(0.66) + 0.06 / Math.cos(0.66)
  const eave = 0.34 + 0.4 * Math.cos(0.66) + 0.06 * Math.sin(0.66)
  const half = 0.68, spring = 1.68
  const slope = (peak - 0.08 - spring) / half
  // Round both sides of the wall/foundation join to the same mesh coordinates.
  const base = Math.fround(0.345), depth = Math.fround(1.81)
  box(g, cream, 0, base / 2, 0, Math.fround(2 * half), base, depth)
  const wall = polygon([
    [-half, base], [-half, spring], [0, peak - 0.08], [half, spring], [half, base],
  ])
  solid(g, extrude(wall, depth), color, 0, 0, -depth / 2).name = 'House paint'

  // One folded cross-section from eave to eave, including the underside.
  function pitched(x, top, thickness, length) {
    const y = top - slope * x
    return extrude(polygon([
      [-x, y], [0, top], [x, y], [x, y - thickness], [0, top - thickness], [-x, y - thickness],
    ]), length)
  }
  solid(g, pitched(eave, peak, 0.17, 2.1), roof, 0, 0, -1.05)
  const fascia = pitched(eave - 0.006, peak - 0.008, 0.154, 0.09)
  for (const z of [-1.06, 1.06]) solid(g, fascia, cream, 0, 0, z - 0.045)

  // Seat the low side of the stack just inside the roof.
  const low = peak - slope * (0.42 + 0.11)
  const exposed = 0.444125, top = low + exposed
  const levels = [low - 0.025, top - 0.56 * exposed, top - 0.28 * exposed, top]
  for (let i = 0; i < 3; i++) {
    const bottom = levels[i], upper = levels[i + 1]
    box(g, i === 1 ? '#bfbfbf' : '#989898', 0.42, (bottom + upper) / 2, 0.56, 0.22, upper - bottom, 0.34)
  }

  // The sill and crown center on the bay. One continuous frame stands
  // proud of the paint, with the pane slightly behind its outer face.
  function bay(x, y, sign, width, paneWidth, height) {
    const projection = 0.31
    box(g, color, x, y, sign, width, 1.017075, projection).name = 'House paint'
    function arch(inset) {
      const r = paneWidth / 2 - inset, shoulder = height - paneWidth / 2
      const points = [[-r, inset], [r, inset]]
      for (let i = 0; i <= 16; i++) {
        const angle = (i * Math.PI) / 16
        points.push([r * Math.cos(angle), shoulder + r * Math.sin(angle)])
      }
      return polygon(points)
    }
    const frame = arch(0), opening = arch(0.075)
    frame.holes.push(opening)
    const sill = y - Math.fround(height) / 2
    const face = sign * (1 + projection / 2)
    const rim = solid(g, extrude(frame, 0.072), '#fff6df', x, sill, face - sign * 0.006)
    const glass = solid(g, new T.ShapeGeometry(opening), '#567991', x, sill, face + sign * 0.009)
    glass.name = 'House glass'
    if (sign < 0) rim.rotation.y = glass.rotation.y = Math.PI
  }
  const frontX = 0.21, frontWidth = 0.76
  bay(frontX, 0.9725, -1, frontWidth, 0.57, 0.805)
  const eaveY = peak - 0.17 - slope * half
  bay(0, (base + eaveY) / 2, 1, 0.89488, 0.59616, 0.84088)

  // From the front, the door sits between the bay and the negative X edge.
  const doorX = (frontX - frontWidth / 2 - half) / 2
  const height = 0.83, rail = 0.066
  const rect = (x, y) => polygon([[-x, y], [x, y], [x, height - y], [-x, height - y]])
  const frame = rect(0.165, 0)
  frame.holes.push(rect(0.11, rail))
  solid(g, extrude(frame, 0.1), '#603823', doorX, 0.055, -0.992)
  box(g, '#a55d34', doorX, 0.055 + height / 2, -0.945, 0.22, height - 2 * rail, 0.044)
  return g
}
const pastels = ['#f08673', '#f6a77d', '#f1c35c', '#61bba7', '#8aa8dc', '#bf90c3']
export function sutro(onSummit = false) {
  const g = group()
  const red = '#da422d',
    white = '#fff9ea'
  if (!onSummit) crown(g, '#84ae58', 0, 0.1, 0, 1.48, 0.73, 1.48)
  const point = (i, y, r) => [
    Math.cos((2 * Math.PI * i) / 3) * r,
    y,
    Math.sin((2 * Math.PI * i) / 3) * r,
  ]
  // Three truss sections retain the original antenna deck height.
  const levels = [
    [onSummit ? 0.04 : 0.42, 1.04],
    [1.98, 0.72],
    [3.78, 0.52],
    [5.15, 0.87],
  ]
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < levels.length - 1; j++) {
      const a = point(i, ...levels[j]),
        b = point(i, ...levels[j + 1]),
        c = point(i + 1, ...levels[j + 1])
      rod(g, j === 1 ? white : red, a, b, 0.24)
      rod(g, red, b, c, 0.165)
      rod(g, j === 1 ? white : '#b7382d', a, c, 0.18)
    }
    const [deck, radius] = levels.at(-1)
    const tip = 6.56
    const middle = point(i, (deck + tip) / 2, radius)
    rod(g, white, point(i, deck, radius), middle, 0.18)
    rod(g, red, middle, point(i, tip, radius), 0.18)
  }
  return g
}

const sfTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Los_Angeles',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function ferryClock(tower, whiteDial) {
  const hands = put(tower, group(), 0, 0, 1, 2.42)
  hands.name = 'Ferry clock hands'
  const bar = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const faces = []
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2
    const face = put(tower, group(), 0, 0, 1, 2.42, angle)
    round(face, ink, 0, 0, -0.45, 0.34, 0.06).rotation.x = Math.PI / 2
    round(face, whiteDial, 0, 0, -0.49, 0.278, 0.03).rotation.x = Math.PI / 2
    const pivot = put(hands, group(), 0, 0, 1, 0, angle)
    const hour = solid(pivot, bar, ink, 0, 0, -0.52)
    const minute = solid(pivot, bar, ink, 0, 0, -0.545)
    hour.scale.set(0.062, 0.16, 0.025)
    minute.scale.set(0.042, 0.24, 0.02)
    faces.push({ hour, minute })
  }
  let lastMinute
  hands.updateClock = (now = Date.now()) => {
    const tick = Math.floor(now / 60000)
    if (tick === lastMinute) return
    lastMinute = tick
    const [h, m] = sfTime.format(now).split(':').map(Number)
    // Viewed from local -Z, positive Z rotation runs clockwise.
    for (const { hour, minute } of faces) {
      hour.rotation.z = (((h % 12) + m / 60) * Math.PI) / 6
      minute.rotation.z = (m * Math.PI) / 30
    }
  }
  hands.updateClock()
}

function ferry() {
  const g = group()
  const stone = '#c8c5be',
    white = '#f4f2e9',
    slate = '#515b67'
  pad(g, 5.92, 2.92, '#d2cdc1')
  box(g, stone, 0, 0.66, 0, 5.6, 1.14, 1.68)
  box(g, white, 0, 1.22, 0, 5.76, 0.11, 1.81)

  // One row of broad openings, with just two cuts to suggest each arch.
  const opening = new T.Shape(
    [
      [-0.19, 0],
      [0.19, 0],
      [0.19, 0.56],
      [0.1, 0.67],
      [-0.1, 0.67],
      [-0.19, 0.56],
    ].map(([x, y]) => new T.Vector2(x, y)),
  )
  const window = new T.ExtrudeGeometry(opening, { depth: 0.06, bevelEnabled: false })
  for (const s of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const middle = i === 0
      solid(g, window, ink, i * 0.6, middle ? 0.1 : 0.32, s * 0.84 - 0.03).scale.set(
        middle ? 1.45 : 1,
        middle ? 1.45 : 1,
        1,
      )
    }
    box(g, slate, 0, 1.34, s * 0.4, 5.6, 0.14, 0.83).rotation.x = s * 0.2
  }

  // Scale the clock and crown together about the center of the roof.
  const towerScale = 1.12
  const tower = put(g, group(), 0, 0, towerScale, 1.25 * (1 - towerScale))
  box(tower, white, 0, 2.11, 0, 0.87, 1.72, 0.87)
  ferryClock(tower, white)
  box(tower, white, 0, 2.99, 0, 1, 0.12, 1)
  box(tower, slate, 0, 3.2, 0, 0.68, 0.3, 0.68)
  box(tower, white, 0, 3.42, 0, 0.87, 0.14, 0.87)
  box(tower, white, 0, 3.64, 0, 0.51, 0.3, 0.51)
  round(tower, white, 0, 3.91, 0, 0.17, 0.24, 0.15, 8)
  round(tower, '#886d51', 0, 4.1, 0, 0.17, 0.14, 0.05, 8)
  return g
}

export { put, round, group, tree, palace, ferry, victorian, pastels }
