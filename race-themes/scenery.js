import * as T from 'three'
import { tile } from './grid.mjs'
import { block as box, fremont, salesforce, transamerica, campus } from './landmarks.js'

const steel = '#dbe9ee',
  cream = '#f9eed5',
  ink = '#394958',
  blue = '#81bdd1',
  terra = '#c35b40',
  wood = '#a96a47'
const crownGreen = '#87af4b'
const leaf = new T.DodecahedronGeometry(1)
const group = () => new T.Group()
function solid(g, geo, color, x, y, z) {
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color }))
  m.position.set(x, y, z)
  g.add(m)
  return m
}
function round(g, color, x, y, z, r, h, top = r, n = 12) {
  const geo = new T.CylinderGeometry(top, r, h, n).toNonIndexed()
  geo.computeVertexNormals()
  return solid(g, geo, color, x, y, z)
}
function crown(g, color, x, y, z, w, h, d) {
  const m = solid(g, leaf, color, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function rod(g, color, a, b, width) {
  const start = new T.Vector3(...a),
    end = new T.Vector3(...b)
  const m = start.clone().lerp(end, 0.5)
  const bar = box(g, color, m.x, m.y, m.z, width, start.distanceTo(end), width)
  bar.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize())
}
function put(g, model, x, z, s = 1, y = 0, angle = 0) {
  model.position.set(x, y, z)
  model.rotation.y = angle
  model.scale.setScalar(s)
  g.add(model)
  return model
}
function tree(pine = false) {
  const g = group()
  box(g, wood, 0, 0.51, 0, 0.15, 1.02, 0.15)
  if (pine) {
    for (const [y, r, c] of [
      [0.87, 0.62, '#24534b'],
      [1.32, 0.51, '#2b7054'],
      [1.72, 0.39, '#429261'],
    ])
      round(g, c, 0, y, 0, r, 1.14, 0, 7)
  } else {
    for (const [x, y, z, r, c] of [
      [-0.26, 1.06, 0.02, 0.55, '#397652'],
      [0.28, 1.16, 0.04, 0.52, '#549c55'],
      [-0.08, 1.49, -0.07, 0.57, crownGreen],
    ])
      crown(g, c, x, y, z, r, r * 0.85, r)
  }
  return g
}
export function grove(rand, forest = false, city = false) {
  const g = group()
  const n = city ? (rand() < 0.48 ? 1 : 2) : forest ? 4 : 2 + Math.floor(rand() * 2)
  const radius = city ? (n === 1 ? 0.04 : 0.63) : 0.79
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n + rand() * 0.3
    put(
      g,
      tree(forest && rand() > 0.24),
      Math.cos(a) * radius,
      Math.sin(a) * radius,
      city ? (n === 1 ? 1.27 : 0.95) + rand() * 0.13 : 0.56 + rand() * 0.38,
    )
  }
  if (n > 1) crown(g, '#719c45', 0.1, 0.13, -0.15, 0.46, 0.29, 0.48)
  return g
}
function pad(g, w, d, col = '#d5d1bf') {
  box(g, col, 0, 0.045, 0, w, 0.09, d)
}

// Plan the paving in local X/Z. Clipped corners echo the island's paths.
const plazaY = 0.07
function pavingRect(left, front, right, back, cut = 0.18) {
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

function plaza(w, d, paths, lawns = []) {
  const g = group()
  const shape = (points) => new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)))
  const floor = shape(pavingRect(-w / 2, -d / 2, w / 2, d / 2, 0.34))
  // Cut through to the island's continuous turf. Fill just the paths back
  // in with flush concrete so the paving never has overlapping top faces.
  floor.holes.push(...lawns.map(shape))
  for (const path of paths) {
    const walk = shape(path)
    floor.holes.push(walk)
    solid(g, new T.ShapeGeometry(walk), '#b6b3a9', 0, plazaY, 0).rotation.x = -Math.PI / 2
  }
  const slab = new T.ExtrudeGeometry(floor, { depth: plazaY, bevelEnabled: false })
  solid(g, slab, '#e4d3b6', 0, 0, 0).rotation.x = -Math.PI / 2
  return g
}

function plazaTree(g, x, z) {
  const bed = put(g, group(), x, z, 0.8, plazaY)
  round(bed, '#f3ebd7', 0, 0.08, 0, 0.56, 0.16, 0.6)
  round(bed, '#779944', 0, 0.17, 0, 0.45, 0.02)
  put(bed, tree(), 0, 0, 1, 0.17)
}

function office(col, h) {
  const g = group()
  pad(g, 2.7, 2.65)
  box(g, col, 0, h * 0.5, 0, 2, h, 1.84)
  for (let y = 0.52; y < h - 0.2; y += 0.55) box(g, ink, 0, y, 0, 2.02, 0.23, 1.86)
  box(g, cream, 0, h, 0, 2.11, 0.14, 1.95)
  box(g, '#9aa6ae', 0.31, h + 0.16, 0, 0.85, 0.24, 1.2)
  return g
}
// A folded white screen wraps the transit hall above an open street level.
export function salesforcePark() {
  const g = group()
  const pearl = '#f4f2e9',
    glass = '#46677b'
  const roof = 1.64
  function terrace(color, x, z, bottom, height, bevel = 0) {
    const side = [
      [-1, 0],
      [-0.95, 0.61],
      [-0.82, 0.94],
      [-0.57, 1],
      [0, 0.83],
      [0.57, 1],
      [0.82, 0.94],
      [0.95, 0.61],
      [1, 0],
    ]
    const outline = new T.Shape()
    outline.moveTo(-x, 0)
    for (const [u, v] of side.slice(1)) outline.lineTo(u * x, v * z)
    for (const [u, v] of side.slice(1)) outline.lineTo(-u * x, -v * z)
    const geo = new T.ExtrudeGeometry(outline, {
      depth: height - 2 * bevel,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
    })
    solid(g, geo, color, 0, bottom + bevel, 0).rotation.x = -Math.PI / 2
  }
  terrace('#d6d4c7', 2.77, 0.92, 0, 0.06)
  terrace(glass, 0.94, 0.5, 0.06, 0.7)
  for (const sign of [-1, 1])
    for (const side of [-1, 1])
      rod(g, pearl, [sign * 1.81, 0.06, 0], [sign * 1.81, 0.78, side * 0.55], 0.17)
  terrace(pearl, 2.68, 0.82, 0.7, 0.69, 0.12)
  terrace(glass, 2.62, 0.78, 1.39, 0.09)
  terrace(pearl, 2.78, 0.92, 1.48, 0.09)
  terrace('#74a34c', 2.72, 0.86, 1.57, 0.07)
  terrace('#f4d6a1', 2.52, 0.69, roof, 0.02)
  terrace('#a2c95c', 2.31, 0.48, roof + 0.02, 0.02)
  for (const x of [-2, -1.06, 1.06, 2]) {
    const outer = Math.abs(x) > 1.5
    put(g, tree(), x, outer ? -0.1 : 0.16, outer ? 0.52 : 0.69, roof + 0.04)
  }
  round(g, cream, 0, roof + 0.07, 0, 0.43, 0.08).scale.x = 1.34
  crown(g, '#70bdc9', 0, roof + 0.11, 0, 0.49, 0.24, 0.37)
  return g
}

// Use the same two street frontages for the all-SF skyline and the
// dedicated Downtown theme. Keep the middle clear for the roof garden.
export function skylineBlock(length, withPyramid = false) {
  const columns = { 2: 3, 3: 4, 4: 6 }[length]
  const pitch = (length * tile - 2.95) / (columns - 1)
  const x = (i) => (i - (columns - 1) / 2) * pitch
  const row = 1.9
  const width = length * tile - 0.27
  const end = width / 2 - 0.21
  const lawns = []
  const paths = []
  if (length === 4) {
    // The entrance between the tree pairs turns toward the pyramid.
    const left = x(3) - 0.56,
      right = x(3) + 0.56
    paths.push([
      [left, -2.93],
      [right, -2.93],
      [right, -0.29],
      [right + 0.2, -0.09],
      [end, -0.09],
      [end, 0.6],
      [left + 0.2, 0.6],
      [left, 0.4],
    ])
    lawns.push(pavingRect(right + 0.22, -1.24, end, -0.28))
    lawns.push(pavingRect(right + 0.22, 0.8, x(5) - 1.37, 2.87, 0.3))
  } else {
    // Shorter blocks have room for a promenade alongside the roof garden.
    paths.push(pavingRect(x(0) + 1.16, -2.62, end, -1.18))
    paths.push(pavingRect(-end, 1.18, x(2) - 1.28, 2.62))
    if (length === 3) lawns.push(pavingRect(x(1) + 2.82, -0.96, end, 0.53, 0.25))
  }
  const g = plaza(width, 2 * tile - 0.27, paths, lawns)
  put(g, salesforcePark(), x(1), 0, 0.94, plazaY).scale.z = 0.85
  put(g, salesforce(), x(2), row, 0.82, plazaY)
  put(g, withPyramid ? transamerica() : fremont(), x(0), -row, 0.86, plazaY)
  if (length > 2) put(g, transamerica(), x(columns - 1), row, 0.88, plazaY)
  // On the widest block, leave a path between the two pairs at the front.
  for (let i = 1; i < columns; i++) plazaTree(g, x(i), length === 4 && i === 3 ? row : -row)
  for (let i = 0; i < 2; i++) plazaTree(g, x(i), row)
  return g
}

// Narrow lots share a single curb line even when the towers change.
export function towerRow(towers, vertical = false) {
  const length = towers.length * tile - 0.27
  const width = tile - 0.27
  const end = length / 2 - 0.17
  const sidewalk = pavingRect(-end, -1.32, end, -0.52, 0.13)
  const g = vertical
    ? plaza(width, length, [sidewalk.map(([x, z]) => [z, x])])
    : plaza(length, width, [sidewalk])
  for (const [i, tower] of towers.entries()) {
    const along = (i - (towers.length - 1) / 2) * tile
    const x = vertical ? 0 : along,
      z = vertical ? along : 0
    put(g, tower(), x + 0.32, z + 0.32, 0.79, plazaY)
    plazaTree(g, x - 0.91, z - 0.91)
  }
  return g
}

// Low clipped beds between the lagoon lip and the colonnades. The wider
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
    0.32,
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
    0.26,
  )
}

// A lagoon-facing octagon. Each opening spans two piers, and the
// paired terracotta columns sit just outside the sandstone arches.
function palace() {
  const g = group(),
    sand = '#dbad79',
    trim = '#f0ce9a',
    terra = '#af6746'
  const hall = put(g, group(), 0, 1.02, 1, 0, 0.2)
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
  for (let i = 0; i < 8; i++) {
    const face = put(hall, group(), 0, 0, 1, 0, i * eighth)
    solid(face, opening, sand, 0, 0, 1)
    const pier = put(hall, group(), 0, 0, 1, 0, (i + 0.5) * eighth)
    box(pier, trim, 0, 0.27, 1.29, 0.42, 0.31, 0.42)
    for (const side of [-1, 1]) {
      round(pier, terra, side * 0.094, 1.12, 1.405, 0.086, 1.42, 0.075, 8)
    }
    box(pier, trim, 0, 1.9, 1.36, 0.41, 0.16, 0.27)
    box(pier, '#c89260', 0, 2.37, 1.32, 0.27, 0.55, 0.2)
    box(pier, trim, 0, 2.67, 1.33, 0.31, 0.11, 0.24)
  }

  // The low colonnades sweep out from the rotunda and toward the water.
  const arc = [
    [1.55, 1.54],
    [2.1, 1.22],
    [2.53, 0.78],
    [2.79, 0.21],
    [2.86, -0.45],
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
    put(g, tree(), sign * 2.29, 2.19, 0.87)
  }
  palaceHedges(g)
  return g
}
function fort() {
  const g = group()
  pad(g, 2.85, 2.75)
  for (const s of [-1, 1]) {
    box(g, '#a75a42', 0, 0.73, s * 1.02, 2.6, 1.38, 0.56)
    box(g, '#b36345', s * 1.02, 0.73, 0, 0.56, 1.38, 1.48)
    for (const x of [-0.91, -0.45, 0, 0.45, 0.91]) box(g, ink, x, 0.78, s * 1.31, 0.22, 0.44, 0.04)
    box(g, cream, 0, 1.45, s * 1.02, 2.68, 0.13, 0.62)
  }
  box(g, ink, 0, 0.35, -1.33, 0.5, 0.67, 0.04)
  return g
}
function lighthouse() {
  const g = group()
  crown(g, '#7d8584', 0, 0.1, 0, 1.38, 0.5, 1.22)
  round(g, cream, 0, 1.37, 0, 0.63, 2.15, 0.39, 8)
  round(g, terra, 0, 1.49, 0, 0.54, 0.47, 0.49, 8)
  round(g, ink, 0, 2.46, 0, 0.61, 0.16)
  round(g, '#ffcf5a', 0, 2.79, 0, 0.41, 0.53)
  round(g, terra, 0, 3.21, 0, 0.62, 0.39, 0.08, 8)
  return g
}
function victorian(color, roof) {
  const g = group()
  box(g, color, 0, 0.98, 0, 1.36, 1.96, 1.81)
  // Keep the base trim off the exposed party walls at the ends of the row.
  for (const z of [-0.915, 0.915]) box(g, cream, 0, 0.2, z, 1.35, 0.29, 0.03)
  // A pitched roof, projecting bay and contrasting trim.
  for (const s of [-1, 1]) {
    box(g, roof, s * 0.34, 2.18, 0, 0.8, 0.12, 2.1).rotation.z = -s * 0.66
    for (const z of [-1.06, 1.06])
      box(g, cream, s * 0.34, 2.18, z, 0.8, 0.1, 0.09).rotation.z = -s * 0.66
  }
  const gable = new T.Shape()
  gable.moveTo(-0.68, 1.9)
  gable.lineTo(0.68, 1.9)
  gable.lineTo(0, 2.45)
  solid(g, new T.ExtrudeGeometry(gable, { depth: 1.82, bevelEnabled: false }), color, 0, 0, -0.91)
  box(g, cream, 0.21, 1.09, -1, 0.76, 1.57, 0.31)
  for (const y of [0.77, 1.49]) {
    for (const x of [0.05, 0.38]) box(g, ink, x, y, -1.164, 0.24, 0.45, 0.04)
    box(g, color, 0.21, y - 0.3, -1.17, 0.83, 0.13, 0.09)
  }
  box(g, ink, -0.41, 0.59, -0.925, 0.32, 0.91, 0.07)
  box(g, cream, -0.41, 1.49, -0.925, 0.39, 0.53, 0.06)
  box(g, ink, -0.41, 1.49, -0.971, 0.26, 0.39, 0.04)
  // A flatter rear elevation with sash windows and a shared cornice.
  for (const y of [0.72, 1.49]) {
    box(g, cream, 0, y + 0.34, 0.944, 1.36, 0.085, 0.09)
    for (const x of [-0.32, 0.32]) {
      box(g, cream, x, y, 0.936, 0.46, 0.59, 0.08)
      box(g, ink, x, y, 0.986, 0.32, 0.46, 0.04)
    }
  }
  box(g, terra, 0.42, 2.28, 0.56, 0.22, 0.84, 0.34)
  return g
}
const pastels = ['#f08673', '#f1c35c', '#61bba7', '#8aa8dc', '#bf90c3', '#f6a77d']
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
  const levels = [
    [onSummit ? 0.04 : 0.42, 1.04],
    [1.66, 0.72],
    [2.94, 0.52],
    [4.16, 0.57],
    [5.15, 0.87],
  ]
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < levels.length - 1; j++) {
      const a = point(i, ...levels[j]),
        b = point(i, ...levels[j + 1]),
        c = point(i + 1, ...levels[j + 1])
      rod(g, j % 2 ? white : red, a, b, 0.19)
      rod(g, red, b, c, 0.13)
      rod(g, '#b7382d', a, c, 0.095)
    }
    for (let j = 0; j < 3; j++)
      rod(
        g,
        j % 2 ? white : red,
        point(i, 5.15 + j * 0.47, 0.87),
        point(i, 5.62 + j * 0.47, 0.87),
        0.13,
      )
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
      hour.rotation.z = ((h % 12 + m / 60) * Math.PI) / 6
      minute.rotation.z = (m * Math.PI) / 30
    }
  }
  hands.updateClock()
}

function ferry() {
  const g = group()
  const stone = '#c8c5be', white = '#f4f2e9', slate = '#515b67'
  pad(g, 5.92, 2.92, '#d2cdc1')
  box(g, stone, 0, 0.66, 0, 5.6, 1.14, 1.68)
  box(g, white, 0, 1.22, 0, 5.76, 0.11, 1.81)

  // One row of broad openings, with just two cuts to suggest each arch.
  const opening = new T.Shape(
    [[-0.19, 0], [0.19, 0], [0.19, 0.56], [0.1, 0.67], [-0.1, 0.67], [-0.19, 0.56]]
      .map(([x, y]) => new T.Vector2(x, y)),
  )
  const window = new T.ExtrudeGeometry(opening, { depth: 0.06, bevelEnabled: false })
  for (const s of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const middle = i === 0
      solid(g, window, ink, i * 0.6, middle ? 0.1 : 0.32, s * 0.84 - 0.03)
        .scale.set(middle ? 1.45 : 1, middle ? 1.45 : 1, 1)
    }
    box(g, slate, 0, 1.34, s * 0.4, 5.6, 0.14, 0.83).rotation.x = s * 0.2
  }

  // Let the stepped white crown and large dials carry the tower silhouette.
  const tower = put(g, group(), 0, -0.35)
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
function pier() {
  const g = group()
  pad(g, 2.75, 2.75, wood)
  for (const s of [-1, 1]) {
    const hut = put(g, group(), s * 0.65, 0)
    box(hut, s > 0 ? terra : '#508ca2', 0, 0.6, 0, 1.08, 1.1, 1.97)
    box(hut, cream, 0, 0.53, -1, 0.67, 0.86, 0.07)
    for (const j of [-1, 1])
      box(hut, ink, j * 0.31, 1.24, 0, 0.8, 0.13, 2.21).rotation.z = -j * 0.52
  }
  return g
}
function cableCar() {
  const g = group()
  pad(g, 3, 1.68)
  for (const s of [-1, 1]) {
    box(g, ink, 0, 0.115, s * 0.39, 3, 0.06, 0.09)
    box(g, '#8e3025', 0, 0.51, s * 0.58, 2.54, 0.49, 0.08)
    for (const x of [-1.15, -0.39, 0.39, 1.15]) box(g, cream, x, 1.04, s * 0.58, 0.09, 0.7, 0.09)
    box(g, cream, 0, 0.76, s * 0.59, 2.58, 0.11, 0.11)
  }
  box(g, ink, 0, 0.24, 0, 2.42, 0.26, 1.05)
  box(g, '#c54932', 0, 0.56, 0, 2.53, 0.51, 1.1)
  box(g, '#365460', 0, 1, 0, 1.7, 0.63, 1.04)
  box(g, '#e9b45e', 0, 1.44, 0, 2.86, 0.19, 1.44)
  box(g, ink, 0, 1.61, 0, 2.23, 0.17, 0.8)
  return g
}
function alcatraz() {
  const g = group()
  crown(g, '#747678', 0, -0.12, 0, 2.24, 0.83, 1.29)
  crown(g, '#a0aa66', 0, 0.22, 0, 2, 0.61, 1.17)
  box(g, '#d9d1b8', -0.23, 1, 0, 2.23, 0.75, 0.91)
  box(g, ink, -0.23, 1.38, 0, 2.28, 0.13, 0.97)
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) box(g, ink, i * 0.338 - 1.08, 1.13, s * 0.46, 0.16, 0.22, 0.04)
  put(g, lighthouse(), 1.16, -0.13, 0.51, 0.54)
  box(g, wood, -0.23, 0.2, -1.06, 1.94, 0.12, 0.41)
  for (const x of [-1.06, -0.23, 0.6]) box(g, ink, x, 0.13, -1.23, 0.095, 0.56, 0.095)
  return g
}
function park() {
  const g = group()
  round(g, '#be6a49', 0, 0.21, 0, 1.39, 0.42, 1.42, 12)
  round(g, '#6da851', 0, 0.44, 0, 1.32, 0.06, 1.32)
  for (let i = -4; i <= 4; i++) {
    const section = put(g, group(), 0, 0, 1, 0, (i * Math.PI) / 6)
    box(section, '#834735', 0, 0.63, -1.25, 0.69, 0.57, 0.3)
    box(section, '#257266', 0, 0.69, -1.04, 0.57, 0.19, 0.33).rotation.x = 0.46
    box(section, cream, 0, 0.96, -1.25, 0.7, 0.09, 0.36)
  }
  box(g, '#e19c6e', 0, 0.5, -0.23, 0.98, 0.05, 0.98).rotation.y = Math.PI / 4
  box(g, '#7eb757', 0, 0.54, -0.23, 0.6, 0.05, 0.6).rotation.y = Math.PI / 4
  box(g, '#225847', 0, 1, 1.14, 1.28, 1.03, 0.18)
  box(g, ink, 0, 1, 1.03, 1.02, 0.68, 0.09)
  for (const s of [-1, 1]) {
    box(g, cream, s * 0.86, 1.12, 0.81, 0.06, 1.52, 0.06)
    box(g, cream, s * 0.86, 1.9, 0.81, 0.46, 0.26, 0.1)
  }
  return g
}
function arena() {
  const g = group()
  pad(g, 2.77, 2.77)
  round(g, ink, 0, 0.52, 0, 1.13, 0.96, 1.23, 16)
  for (let i = 0; i < 3; i++) {
    round(g, '#d0e0eb', 0, 0.78 + i * 0.26, 0, 1.18 + i * 0.046, 0.23, 1.25 + i * 0.046, 16)
    round(g, '#588196', 0, 0.91 + i * 0.26, 0, 1.21 + i * 0.046, 0.04, 1.21 + i * 0.046, 16)
  }
  round(g, steel, 0, 1.53, 0, 1.36, 0.25, 0.89, 16)
  round(g, '#3366a5', 0, 1.69, 0, 0.59, 0.08)
  return g
}
function ring() {
  const g = group()
  // Stacked, open annuli leave the courtyard and its trees visible.
  const bands = [
    [0.65, 1.18, '#496878', 2.56],
    [0.59, 0.08, steel, 2.68],
    [0.96, 0.08, steel, 2.68],
    [1.27, 0.16, steel, 2.75],
    [1.38, 0.07, '#45647a', 2.57],
  ]
  for (const [y, h, color, r] of bands) {
    const outline = new T.Shape()
    outline.absarc(0, 0, r, 0, 2 * Math.PI, false)
    const courtyard = new T.Path()
    courtyard.absarc(0, 0, r - 0.82, 0, 2 * Math.PI, true)
    outline.holes.push(courtyard)
    const band = new T.ExtrudeGeometry(outline, {
      depth: h,
      curveSegments: 14,
      bevelEnabled: false,
    })
    solid(g, band, color, 0, y - h / 2, 0).rotation.x = -Math.PI / 2
  }
  for (let i = 0; i < 7; i++)
    put(g, tree(), Math.cos(i * 1.7) * 1.02, Math.sin(i * 1.7) * 1.02, 0.54 + i * 0.04)
  round(g, blue, 0, 0.03, 0, 0.71, 0.06, 0.71, 10).scale.z = 0.64
  return g
}
function tents() {
  const g = group()
  pad(g, 2.9, 2.9)
  for (const x of [-0.66, 0.66])
    for (const z of [-0.66, 0.66]) {
      box(g, '#618597', x, 0.52, z, 1.18, 0.9, 1.18)
      round(g, steel, x, 1.18, z, 0.92, 0.56, 0.32, 4).rotation.y = Math.PI / 4
      round(g, '#8bb4c2', x, 1.55, z, 0.32, 0.18, 0.04, 4).rotation.y = Math.PI / 4
    }
  return g
}
function campusArt() {
  const g = group()
  pad(g, 2.71, 2.71)
  for (const [i, color] of ['#2a80df', '#e6543b', '#fdc92e', '#34a664'].entries()) {
    const f = put(g, group(), 0, 0, 1, 0, (i * Math.PI) / 2)
    rod(f, color, [0.78, 0.1, -0.72], [0.78, 2.16, 0.62], 0.42)
  }
  return g
}
export const themes = [
  { id: 'sf', name: 'San Francisco', turf: '#acca76' },
  {
    id: 'downtown',
    name: 'Downtown',
    turf: '#a7c38a',
    main: (_, withPyramid) => skylineBlock(2, withPyramid),
    side: (_, withPyramid) => towerRow([withPyramid ? fremont : transamerica]),
    extra: (rand) => grove(rand, false, true),
  },
  {
    id: 'mission',
    name: 'Mission Bay',
    turf: '#a8cf7b',
    main: campus,
    side: park,
    extra: arena,
    fill: (rand) => office(rand() < 0.5 ? '#c67254' : '#e1d2b7', 1.15 + rand() * 1.28),
  },
  {
    id: 'presidio',
    name: 'Presidio',
    turf: '#94b86a',
    main: palace,
    side: fort,
    extra: lighthouse,
  },
  {
    id: 'wharf',
    name: 'Fisherman’s Wharf',
    turf: '#c3c984',
    main: () => {
      const g = group()
      put(g, ferry(), 0, -tile / 2)
      for (const s of [-1, 1]) put(g, tree(), s * 2.13, 1.46, 0.92)
      return g
    },
    side: pier,
    extra: lighthouse,
    fill: pier,
    alcatraz: true,
  },
  {
    id: 'residential',
    name: 'Residential SF',
    turf: '#b8cd73',
    side: () => sutro(),
    extra: cableCar,
  },
  {
    id: 'valley',
    name: 'Silicon Valley',
    turf: '#99ce80',
    main: ring,
    side: tents,
    extra: campusArt,
    fill: (rand) => (rand() < 0.5 ? tents() : office('#9bcace', 1.24)),
  },
]
export { alcatraz, put, round, crown, group, tree, palace, ferry, victorian, pastels }
