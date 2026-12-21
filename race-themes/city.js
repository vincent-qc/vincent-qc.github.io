import * as T from 'three'
import { campus, salesforce, fremont, transamerica, block } from './landmarks.js'
import {
  put,
  round,
  group,
  salesforcePark,
  sutro,
  tree,
  skylineBlock,
  towerRow,
  palace,
  ferry,
  victorian,
  pastels,
} from './scenery.js'
import { tile, world } from './grid.mjs'
import { lawnY } from './banks.mjs'

const cream = '#fff0d0',
  stone = '#d8cbb4',
  ink = '#344955'

function palmPlaza() {
  const g = group()
  // Continue MB0's paving to the far corner and connect across to MB2.
  block(g, stone, 0, 0.04, (tile - 2.96) / 2, 2.96, 0.08, tile)
  block(g, stone, 1.96, 0.03, 0, 0.96, 0.06, 1.16)
  round(g, cream, 0, 0.16, 0, 0.74, 0.16, 0.74, 8)
  round(g, '#83ad52', 0, 0.245, 0, 0.58, 0.03, 0.58, 8)
  round(g, '#a87043', 0, 1.15, 0, 0.15, 1.82, 0.09, 7)

  // One folded blade with a raised spine and a drooping tip.
  const blade = new T.BufferGeometry()
  blade.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, 0, 0.57, 0.15, 0.23, 0.53, 0.32, 0, 0.57, 0.15, -0.23, 1.14, -0.23, 0],
      3,
    ),
  )
  blade.setIndex([0, 1, 2, 0, 2, 3, 2, 1, 4, 2, 4, 3, 0, 3, 1, 1, 3, 4])
  const frond = blade.toNonIndexed()
  frond.computeVertexNormals()
  for (let i = 0; i < 8; i++) {
    const leaf = new T.Mesh(
      frond,
      new T.MeshStandardMaterial({ color: i % 2 ? '#87b845' : '#39834e' }),
    )
    leaf.position.y = 2.02
    leaf.rotation.order = 'YXZ'
    leaf.rotation.y = (i * Math.PI) / 4 + 0.2
    if (i % 2) {
      leaf.rotation.z = 0.46
      leaf.scale.x = 0.83
    }
    g.add(leaf)
  }
  return g
}

// 550 Terry Francois. Two low glass wings frame the planted courtyard.
function terryFrancois() {
  const g = group()
  const frame = '#e3e1d8',
    glass = '#507384'
  block(g, stone, 0, 0.04, 0, 2.96, 0.08, 2.96)
  // Group the windows into three bands to match the scale of MB1 and MB2.
  block(g, glass, 0, 0.77, 0.79, 2.71, 1.4, 1.13)
  for (const y of [0.16, 0.59, 1.02, 1.45]) block(g, frame, 0, y, 0.79, 2.76, 0.085, 1.18)
  for (const x of [-1.31, -0.65, 0, 0.65, 1.31]) block(g, frame, x, 0.81, 0.79, 0.072, 1.32, 1.16)
  block(g, '#b4bec1', 0.26, 1.57, 0.86, 1.8, 0.16, 0.6)

  const wing = put(g, group(), -0.69, -0.38, 1, 0, 0.19)
  block(wing, '#6c99a9', 0, 0.77, 0, 1.08, 1.38, 1.58)
  for (const y of [0.18, 0.61, 1.04, 1.47]) block(wing, frame, 0, y, 0, 1.13, 0.056, 1.61)
  block(wing, frame, 0, 0.48, -0.91, 1.11, 0.83, 0.31)
  block(wing, '#80a462', 0, 0.9, -0.94, 0.94, 0.04, 0.2)
  put(g, tree(), 0.66, -0.61, 0.65, 0.08)
  put(g, palmPlaza(), 0, -tile)
  return g
}

function skyline({ w, d }) {
  const length = Math.max(w, d)
  if (Math.min(w, d) === 2) return skylineBlock(length)
  const towers = [salesforce, transamerica, fremont].slice(0, length)
  if (d === 3) [towers[0], towers[1]] = [towers[1], towers[0]]
  return towerRow(towers, d > w)
}

function coit() {
  const g = group()
  round(g, stone, 0, 0.04, 0, 0.8, 0.1, 0.79, 10)
  round(g, cream, 0, 0.2, 0, 0.74, 0.25, 0.69, 10)
  // The shaft tapers into the tall arches. The smaller upper arcade
  // steps inward, ending in a narrow parapet around the open lookout.
  round(g, '#ebdbbd', 0, 1.66, 0, 0.535, 2.74, 0.44, 12)
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5
    const rib = block(g, cream, 0.483 * Math.sin(a), 1.66, 0.483 * Math.cos(a), 0.105, 2.74, 0.092)
    rib.rotation.order = 'YXZ'
    rib.rotation.y = a
    rib.rotation.x = -0.035
  }
  for (const [base, r, h] of [
    [3, 0.48, 0.54],
    [3.67, 0.413, 0.245],
  ]) {
    round(g, cream, 0, base, 0, r, 0.11, r, 12)
    round(g, ink, 0, base + h / 2, 0, r * 0.82, h, r * 0.82, 12)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      const arch = put(g, group(), 0, 0, 1, base, a)
      block(arch, cream, 0, h / 2, r * 0.86, r * 0.35, h, 0.145)
      for (const side of [-1, 1])
        block(arch, cream, side * r * 0.21, h - 0.045, r * 0.85, r * 0.19, 0.12, 0.126).rotation.z =
          side * 0.65
    }
  }
  round(g, cream, 0, 3.57, 0, 0.47, 0.19, 0.46, 12)
  round(g, cream, 0, 3.94, 0, 0.424, 0.088, 0.42, 12)
  round(g, '#877e70', 0, 3.983, 0, 0.34, 0.02)
  return g
}

export function homes(site, rise, rand) {
  const length = Math.max(site.w, site.d)
  const count = 2 * length
  const width = (length * tile - 1.32) / count
  const vertical = site.d > site.w
  // The projecting bay faces local -Z. Choose the inward normal of the row.
  const angle = vertical
    ? (Math.sign(world(site.x)) * Math.PI) / 2
    : world(site.z) < 0
      ? Math.PI
      : 0
  const g = group()
  const offset = Math.floor(rand() * pastels.length)
  // One continuous frontage, including across tile boundaries. Step each
  // footing up to the high end of its unit on inclined streets.
  for (let i = 0; i < count; i++) {
    const along = (i - (count - 1) / 2) * width
    const x = vertical ? 0 : along,
      z = vertical ? along : 0
    const ground = (u) =>
      rise(world(site.x) + (vertical ? 0 : u), world(site.z) + (vertical ? u : 0))
    const h = Math.max(ground(along - width / 2), ground(along + width / 2)) + 0.012
    block(g, stone, x, h - 0.15, z, width, 0.3, 1.94).rotation.y = angle
    const house = victorian(pastels[(i + offset) % pastels.length], i % 2 ? '#714d51' : '#445a71')
    put(g, house, x, z, 0.8, h, angle).scale.x = width / 1.36
  }
  if (site.w === 2 && site.d === 2) {
    for (const x of [-2, -0.95, 0.3, 1.6, 2.4]) {
      const z = world(site.z) < 0 ? -1.84 : 1.84
      put(g, tree(), x, z, 0.62 + rand() * 0.15, rise(world(site.x) + x, world(site.z) + z) - 0.06)
    }
  }
  return g
}

export function populateCity(plan, rand, add, plant) {
  const { sites, rise } = plan
  for (const site of sites) {
    const { kind, x, z, w, d } = site
    switch (kind) {
      case 'skyline':
        add(skyline(site), 'Downtown', x, z, 1, lawnY, d > w && w === 2 ? Math.PI / 2 : 0)
        break
      case 'campus': {
        // The bay is toward -X and +Z. Keep the linked pair on the inner
        // side of a full block, with MB0 in its outermost corner.
        const full = w === 2 && d === 2
        add(
          campus(),
          'Mission Bay',
          full ? x - 0.5 : x,
          z,
          0.985,
          lawnY,
          w > d ? Math.PI / 2 : Math.PI,
        )
        if (full) add(terryFrancois(), 'MB0', x + 0.5, z - 0.5, 1, lawnY, Math.PI)
        break
      }
      case 'park':
        add(salesforcePark(), 'Salesforce Park', x, z, 1, lawnY, d > w ? Math.PI / 2 : 0)
        break
      case 'palace':
        add(palace(), 'Palace of Fine Arts', x, z)
        break
      case 'ferry':
        add(ferry(), 'Ferry Building', x, z)
        break
      case 'sutro':
        add(sutro(true), 'Sutro Tower', x, z, 0.76, lawnY + rise(world(x), world(z)) - 0.05, 0.3)
        break
      case 'coit':
        add(coit(), 'Coit Tower', x, z, 1, lawnY + rise(world(x), world(z)))
        break
      case 'ladies':
        add(homes(site, rise, rand), 'Painted Ladies', x, z)
        break
      case 'grove':
        plant(site, 0.94 + rand() * 0.09)
    }
  }
}
