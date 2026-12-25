import { hipRoof } from './hip-roof.js'
import * as T from 'three'
import { earth } from '../little-worlds/island.js'
import { group } from '../little-worlds/models.js'
import { batch } from '../little-worlds/batch.js'
import { lawn } from '../race-themes/grass.js'

const stone = '#efd4a5',
  trim = '#fff0cf',
  copper = '#71988d',
  dark = '#334858',
  steel = '#66747e',
  glass = '#45748a',
  walk = '#e6d7bd'
const cube = new T.BoxGeometry(),
  foliage = new T.DodecahedronGeometry(),
  materials = new Map()
function mesh(g, geo, c, x, y, z) {
  if (!materials.has(c))
    materials.set(c, new T.MeshStandardMaterial({ color: c }))
  const m = new T.Mesh(geo, materials.get(c))
  g.add(m)
  m.position.set(x, y, z)
  return m
}
function box(g, c, x, y, z, w, h, d) {
  const m = mesh(g, cube, c, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function round(g, c, x, y, z, r, h, top = r, n = 16) {
  return mesh(g, new T.CylinderGeometry(top, r, h, n), c, x, y, z)
}
function roof(g, w, d, y, h, color = copper) {
  const geo = hipRoof(w, d, h)
  mesh(g, geo, color, 0, y, 0)
}
function fineArts(g) {
  box(g, stone, 0, 1.1, 0, 8, 2.2, 2.8)
  roof(g, 8.26, 3, 2.2, 0.65)
  for (const s of [-1, 1]) {
    box(g, stone, s * 3.48, 1.16, 0, 1.18, 2.32, 3.3)
    roof(group(g, s * 3.48, 0, 0), 1.39, 1.37, 2.32, 0.24)
    box(g, trim, s * 3.48, 2.3, 0, 1.32, 0.17, 3.39)
    box(g, glass, s * 3.48, 1.15, 1.66, 0.49, 1.16, 0.04)
  }
  for (let i = -2; i <= 2; i++) {
    box(g, glass, i * 1.14, 1.15, -1.41, 0.64, 1.12, 0.05)
    const color = i === 0 ? glass : '#b28d68'
    box(g, color, i * 1.14, 0.81, 1.41, 0.87, 0.96, 0.05)
    round(g, color, i * 1.14, 1.28, 1.41, 0.435, 0.05).rotation.x = Math.PI / 2
    box(g, glass, i * 1.14, 1.97, 1.41, 0.63, 0.21, 0.04)
  }
  for (let i = 0; i < 3; i++)
    box(g, trim, 0, 0.06 * (1 + i), 2.1 - 0.24 * i, 5.8, 0.12 * (1 + i), 0.27)
}
function hunt(g) {
  box(g, '#7399a1', 0, 1.18, 0, 5.5, 2.36, 3.05)
  for (const y of [0.15, 2.36]) box(g, '#e4e7de', 0, y, 0, 5.77, 0.22, 3.31)
  for (const s of [-1, 1]) {
    for (let j = -4; j <= 4; j++)
      box(g, '#f6f6ec', j * 0.68, 1.18, s * 1.55, 0.145, 2.37, 0.25)
    box(g, '#cdd6d4', s * 2.76, 1.18, 0, 0.12, 2.37, 2.92)
  }
  box(g, trim, 0, 0.87, 1.97, 2, 0.15, 1.03)
}
const slate = '#68717d',
  buff = '#e1c69d',
  plinth = '#d1c7b8'

// Both facades face local +Z. Leave the gallery open behind the piers.
function loggia(g, bays) {
  const span = bays * 0.92
  box(g, buff, 0, 1.16, -0.48, span + 0.34, 2.32, 2.02)
  box(g, plinth, 0, 0.04, 1.06, span + 0.36, 0.08, 1.1)
  box(g, buff, 0, 1.91, 1.04, span + 0.34, 0.82, 1.06)
  box(g, trim, 0, 1.51, 1.58, span + 0.34, 0.095, 0.09)
  for (let i = 0; i <= bays; i++) {
    const x = i * 0.92 - span / 2
    box(g, buff, x, 0.84, 1.44, 0.34, 1.68, 0.4)
    box(g, plinth, x, 0.16, 1.44, 0.36, 0.32, 0.42)
    if (i === bays) break
    box(g, dark, x + 0.46, 2.085, 1.58, 0.735, 0.34, 0.06)
    box(g, glass, x + 0.46, 0.49, 0.54, 0.43, 0.86, 0.05)
    box(g, glass, x + 0.46, 1.31, 0.54, 0.43, 0.34, 0.05)
    box(g, dark, x + 0.46, 1.19, -1.5, 0.54, 1.45, 0.05)
  }
  box(g, slate, 0, 2.35, 0.05, span + 0.62, 0.1, 3.33)
  roof(group(g, 0, 0, 0.05), span + 0.62, 3.33, 2.4, 0.65, slate)
}

function endBay(g) {
  box(g, buff, 0, 1.19, 0, 1.26, 2.38, 3.86)
  const cap = group(g, 0, 0, 0)
  cap.rotation.y = Math.PI / 2
  roof(cap, 4.06, 1.55, 2.38, 0.37, slate)
  for (const side of [-1, 1]) {
    box(g, glass, side * 0.635, 1.23, 0.45, 0.05, 1.24, 0.76)
    box(g, dark, 0, 0.49, side * 1.94, 0.62, 0.98, 0.05)
    box(g, glass, 0, 1.52, side * 2, 0.98, 1.05, 0.21)
    box(g, slate, 0, 2.08, side * 2, 1.1, 0.09, 0.32)
  }
}
function purnell(g) {
  loggia(g, 6)
  endBay(group(g, -3.5, 0, 0))
  box(g, '#c52c45', -4.02, 1.04, 1.96, 0.28, 2.03, 0.065)
  // Stage fly tower set back from the low roof over the Cut.
  const tower = group(g, -1.27, 0, -0.88)
  box(tower, stone, 0, 1.76, 0, 2.04, 3.52, 2.14)
  box(tower, slate, 0, 3.53, 0, 2.29, 0.12, 2.37)
  roof(tower, 2.4, 2.37, 3.59, 0.48, slate)
  const end = group(g, 3.03, 0, -0.38)
  box(end, steel, 0, 1.27, 0, 1.22, 2.54, 2.24)
  box(end, dark, 0, 2.21, 1.13, 1.16, 0.48, 0.06)
  const cap = group(end)
  cap.rotation.y = Math.PI / 2
  roof(cap, 2.48, 1.45, 2.54, 0.34, slate)
}
function cohon(g) {
  loggia(g, 8)
  endBay(group(g, -4.46, 0, 0))
  const addition = group(g, 4.27, 0, -0.07)
  box(addition, steel, 0, 1.11, 0, 0.98, 2.22, 2.82)
  box(addition, glass, 0, 1.02, 1.43, 0.91, 1.71, 0.08)
  const cap = group(addition)
  cap.rotation.y = Math.PI / 2
  roof(cap, 3.12, 1.23, 2.22, 0.32, slate)
}
function gates(g) {
  // Two oblique zinc volumes with a lighter glazed seam.
  box(g, '#82afbc', 0, 1.27, -0.65, 2.14, 2.54, 3.6)
  for (const [x, z, w, d, h, a] of [
    [-0.84, 1, 3.8, 3.42, 3.65, -0.24],
    [0.99, -1.91, 2.9, 2.44, 2.86, 0.31],
  ]) {
    const wing = group(g, x, 0, z)
    wing.rotation.y = a
    box(wing, '#354048', 0, h / 2, 0, w, h, d)
    box(wing, steel, 0, h, 0, w + 0.05, 0.11, d + 0.05)
    for (let side = 0; side < 4; side++) {
      const face = group(wing)
      face.rotation.y = (side * Math.PI) / 2
      const length = side % 2 ? d : w,
        depth = side % 2 ? w : d
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 3; i++) {
          const width = (i + row) % 3 === 0 ? 0.14 : 0.23
          box(
            face,
            glass,
            (i - 1) * length * 0.308,
            h * (0.19 + row * 0.299),
            depth / 2,
            length * width,
            h * 0.16,
            0.07,
          )
        }
    }
  }
}
function bridge(g) {
  box(g, steel, 0, 1.34, 0, 1.28, 0.19, 5.3)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const panel = box(
        g,
        new T.Color().setHSL(0.74 - i * 0.066, 0.79, 0.58),
        s * 0.59,
        1.66,
        (i - 5.5) * 0.44,
        0.11,
        0.46,
        0.437,
      )
      panel.userData.panel = true
    }
    box(g, dark, s * 0.59, 1.93, 0, 0.12, 0.09, 5.3)
  }
}
export function campus(scene) {
  const rock = group(scene)
  earth(rock, true)
  rock.scale.set(1.02, 0.83, 1.02)
  const colors = rock.children[0].geometry.attributes.color
  for (let i = 0; i < colors.count; i++) {
    const v = Math.sqrt(colors.getY(i))
    colors.setXYZ(i, 0.41 * v, 0.27 * v, 0.22 * v)
  }
  const g = group(scene)
  box(g, '#81a956', 0, -0.22, 0, 24, 0.42, 24)
  scene.add(
    lawn(
      [-12, 0, -12, -12, 0, 12, 12, 0, 12, -12, 0, -12, 12, 0, 12, 12, 0, -12],
      '#91bf68',
    ),
  )
  const cfa = group(g, -3.65, 0, 9.54)
  cfa.rotation.y = Math.PI
  fineArts(cfa)
  const library = group(g, -9.23, 0, 0.14)
  library.rotation.y = Math.PI / 2
  hunt(library)
  gates(group(g, 7.95, 0, -8.03))
  bridge(group(g, 7, 0, -3.46))
  purnell(group(g, 7.3, 0, 0.27))
  const uc = group(g, 6.43, 0, 9.52)
  uc.scale.x = 0.95
  uc.rotation.y = Math.PI
  cohon(uc)
  // The Mall ends at Hamerschlag's steps. The Cut crosses it at the Fence.
  let layer = 0
  function path(x, z, X, Z, w = 0.86) {
    const p = group(g, (x + X) / 2, 0.01 + 0.001 * layer++, (z + Z) / 2)
    p.rotation.y = Math.atan2(X - x, Z - z)
    box(p, walk, 0, 0, 0, w, 0.018, Math.hypot(X - x, Z - z) + w)
  }
  for (const x of [-5.51, 1.51]) path(x, -5.05, x, 7.29)
  for (const z of [2.54, 7.29]) path(-5.51, z, 11.45, z, 0.72)
  path(-5.51, -5.05, 3.94, -5.05)
  path(-5.51, -5.05, -2, -2.32, 0.66)
  path(1.51, -5.05, -2, -2.32, 0.66)
  path(-5.51, 0.22, -2, -2.32, 0.66)
  path(1.51, 0.22, -2, -2.32, 0.66)
  path(-2, -2.32, -2, -5.55)
  path(-7.38, 0.14, -5.51, 0.14)
  path(3.94, -5.05, 3.94, -3.48)
  path(3.94, -3.48, 10.91, -3.48)
  path(2.3, -3.48, 2.3, 2.54, 0.73)
  path(2.3, -3.48, 3.94, -3.48)
  path(6.87, 2.54, 6.87, 7.95, 0.65)
  path(-5.51, 2.06, -9.9, 6.98)
  path(-9.9, 6.98, -5.51, 6.98)
  const fence = group(g, -0.19, 0, 3.42)
  for (const x of [-1.1, 0, 1.1])
    box(fence, '#b32740', x, 0.4, 0, 0.19, 0.8, 0.21)
  for (const y of [0.26, 0.62]) box(fence, '#dd3041', 0, y, 0, 2.48, 0.25, 0.18)
  const trees = [
    [-10, -9, 1.08],
    [-8.2, -7.7, 0.77],
    [-9.8, -5.3, 0.9],
    [2.91, -6.9, 0.8],
    [4.25, -2.45, 0.71],
    [2.97, -8.96, 0.85],
    [-6.77, -3.57, 0.74],
    [-6.76, -1.65, 0.65],
    [-6.8, 1.73, 0.76],
    [-8.96, 3.57, 0.91],
    [-10.32, 9.75, 1.05],
    [-8.58, 8.9, 0.8],
    [4.43, 3.52, 0.63],
    [8.88, 3.52, 0.7],
    [10.66, 3.52, 0.6],
    [4.43, 6.24, 0.64],
    [8.88, 6.24, 0.65],
    [10.66, 6.24, 0.67],
    [10.6, -5.72, 0.82],
    [-4.36, 5.86, 0.66],
    [-2.3, 5.86, 0.62],
    [0.04, 5.86, 0.72],
  ]
  trees.forEach(([x, z, r], i) => {
    round(g, '#795639', x, 0.6 * r, z, 0.115, 1.26 * r, 0.08, 6)
    const m = mesh(
      g,
      foliage,
      ['#52935f', '#80af49', '#e9ac3a', '#6ca345', '#559958'][i % 5],
      x,
      1.59 * r,
      z,
    )
    m.scale.set(r, 1.19 * r, r)
    m.rotation.y = i * 2
  })
  const windows = group(scene),
    panels = group(scene),
    lit = []
  g.traverse((m) => {
    if (m.userData.panel) lit.push([panels, m])
    else if (m.material === materials.get(glass)) lit.push([windows, m])
  })
  for (const [target, m] of lit) target.attach(m)
  batch(g)
  return { windows: batch(windows).material, panels: batch(panels).material }
}
