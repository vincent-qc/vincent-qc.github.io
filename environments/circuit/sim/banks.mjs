import { bankCut, compass, divisions } from '../../lib/sim/terrain.mjs'
import { size, tile, boardWidth, world } from './env.mjs'

export const landHeight = 0.55
export const lawnY = -0.035
const half = tile / 2,
  steps = divisions * 2,
  pitch = tile / steps
const n = size * steps

// The outer rim meets the two ends of the bay at these same heights.
export const turfY = lawnY - 0.38
export const bankStep = pitch

// Follow the rotunda and leave the ends of the colonnades on dry ground.
// Clockwise in XZ so the walls face into the basin.
export const lagoonShore = [
  [-2.55, -0.55],
  [-1.98, -0.29],
  [-1.12, -0.54],
  [-0.36, -0.62],
  [0.5, -0.59],
  [1.98, -0.31],
  [2.55, -0.57],
  [2.26, -1.41],
  [2.52, -2.29],
  [1.81, -2.78],
  [0.51, -2.96],
  [-0.74, -2.93],
  [-1.96, -2.76],
  [-2.51, -2.25],
  [-2.2, -1.41],
]

// Shared samples across cell boundaries prevent cracks. Each piece of
// land contributes its nearest distance, just as in ski's snowHeight.
export function banks(track, patches, bottom, landscape) {
  // Cut only the flat interior of the two front Palace lots. Leave enough
  // turf at the corners for a diagonal bay shore or the island rim.
  const site = landscape?.lagoon
  const cx = site && (site.x + 0.5) * steps
  const cz = site && (site.z + 0.5) * steps
  const lagoon = site && {
    x: world(site.x),
    z: world(site.z),
    halfWidth: tile - 3 * pitch,
    back: 0,
    front: -tile + pitch,
  }
  const wet = (c) => c?.kind === 'bridge' || (c?.kind === 'water' && !landscape?.inland.has(c))
  const field = new Float64Array((n + 1) ** 2).fill(Infinity)
  const index = (i, j) => j * (n + 1) + i
  function stamp(cell, dist) {
    const pad = steps / 2
    for (
      let j = Math.max(0, cell.z * steps - pad);
      j <= Math.min(n, (cell.z + 1) * steps + pad);
      j++
    ) {
      const z = (j - cell.z * steps) * pitch - half
      for (
        let i = Math.max(0, cell.x * steps - pad);
        i <= Math.min(n, (cell.x + 1) * steps + pad);
        i++
      ) {
        const x = (i - cell.x * steps) * pitch - half
        const k = index(i, j)
        field[k] = Math.min(field[k], dist(x, z))
      }
    }
  }
  for (const cell of track.cells) {
    const { x, z } = cell
    const water = wet(cell)
    const cuts = []
    for (let i = 0; i < 4; i++) {
      const [dx, dz] = compass[i],
        [ex, ez] = compass[(i + 1) % 4]
      const a = track.at(x + dx, z + dz),
        b = track.at(x + ex, z + ez)
      if (a && b && wet(a) !== water && wet(b) !== water) cuts.push([dx + ex, dz + ez])
    }
    if (!water) {
      // The usual five-sample bevel cuts through waterfront paving. Leave
      // two samples for the chamfered tower plaza and one for square slabs.
      let cut = bankCut
      if (cuts.length && landscape?.sites) {
        const site = landscape.sites.find((s) => s.cells.includes(cell))
        if (site?.kind === 'skyline') cut = 2 * pitch
        if (site?.kind === 'campus' || site?.kind === 'ferry') cut = pitch
      }
      stamp(cell, (u, v) => {
        const a = Math.abs(u) - half,
          b = Math.abs(v) - half
        let d = Math.max(a, b, (a + b) * Math.SQRT1_2)
        for (const [sx, sz] of cuts)
          d = Math.max(d, (u * sx + v * sz - (tile - cut)) * Math.SQRT1_2)
        return d
      })
    } else {
      for (const [sx, sz] of cuts) {
        stamp(cell, (u, v) =>
          Math.max(
            Math.abs(u) - half,
            Math.abs(v) - half,
            (tile - bankCut - u * sx - v * sz) * Math.SQRT1_2,
          ),
        )
      }
    }
    if (cell.kind === 'bridge') continue
    // Protect the actual road footprint, including the triangular portions
    // of diagonals extending into water cells. The deck needs no support.
    const { road, edge } = patches.get(cell)
    for (const mesh of [road, edge]) {
      for (let k = 0; k < mesh.length; k += 9) {
        const edges = []
        for (let j = 0; j < 3; j++) {
          const a = k + 3 * j,
            b = k + 3 * ((j + 1) % 3)
          const x = mesh[a],
            z = mesh[a + 2],
            dx = mesh[b] - x,
            dz = mesh[b + 2] - z
          const len2 = dx * dx + dz * dz
          if (len2 < 1e-12) break
          edges.push({ x, z, dx, dz, len2 })
        }
        if (
          edges.length !== 3 ||
          Math.abs(edges[0].dx * edges[1].dz - edges[1].dx * edges[0].dz) < 1e-10
        )
          continue
        stamp(cell, (u, v) => {
          let inside = true,
            d2 = Infinity
          for (const { x, z, dx, dz, len2 } of edges) {
            const a = u - x,
              b = v - z
            if (dx * b > dz * a) inside = false
            const t = Math.max(0, Math.min(1, (a * dx + b * dz) / len2))
            d2 = Math.min(d2, (a - dx * t) ** 2 + (b - dz * t) ** 2)
          }
          return inside ? 0 : Math.sqrt(d2) - pitch * Math.SQRT2
        })
      }
    }
  }
  const vertices = []
  const shoreline = new Map()
  // Adjacent triangles and the outer rim share vertex identities.
  const points = new Array(field.length)
  function point(i, j) {
    const k = index(i, j)
    const d = field[k]
    return (points[k] ??= [
      i * pitch - boardWidth / 2,
      d <= 0 ? lawnY : d < 1.5 * pitch ? turfY : bottom,
      j * pitch - boardWidth / 2,
    ])
  }
  function tri(a, b, c) {
    // Keep the level triangles and trace their perimeter from the wet
    // side. This preserves the clipped corners and diagonal road margins.
    if (a[1] === lawnY && b[1] === lawnY && c[1] === lawnY) vertices.push(...a, ...b, ...c)
    else if (a[1] === lawnY && b[1] === lawnY) shoreline.set(a, b)
    else if (b[1] === lawnY && c[1] === lawnY) shoreline.set(b, c)
    else if (c[1] === lawnY && a[1] === lawnY) shoreline.set(c, a)
  }
  function bankSquare(i, j, mirror) {
    if (
      lagoon &&
      Math.abs(i + 0.5 - cx) * pitch < lagoon.halfWidth &&
      (j + 0.5 - cz) * pitch > lagoon.front &&
      (j + 0.5 - cz) * pitch < lagoon.back
    )
      return
    const a = point(i, j),
      b = point(i + 1, j),
      c = point(i, j + 1),
      d = point(i + 1, j + 1)
    // On dry land follow the summit's ramp diagonal. Shore cuts still
    // take precedence anywhere the square reaches the bay.
    const drySummit = mirror && a[1] === lawnY && b[1] === lawnY && c[1] === lawnY && d[1] === lawnY
    const splitAD = drySummit || Math.abs(a[1] - d[1]) < Math.abs(b[1] - c[1])
    // A diagonal shoreline can cross a hill crease in either direction.
    // Split the dry face at the crossing and share the point with the cliff.
    if (landscape && splitAD !== mirror) {
      const [p, q, r, s] = splitAD ? [a, b, c, d] : [b, d, a, c]
      if (p[1] === lawnY && s[1] === lawnY && (q[1] === lawnY) !== (r[1] === lawnY)) {
        const mid = [(p[0] + s[0]) / 2, lawnY, (p[2] + s[2]) / 2]
        const [start, end, dry] = r[1] === lawnY ? [p, s, r] : [s, p, q]
        tri(start, dry, mid)
        tri(mid, dry, end)
        shoreline.set(start, mid)
        shoreline.set(mid, end)
        return
      }
    }
    if (splitAD) {
      tri(a, c, d)
      tri(a, d, b)
    } else {
      tri(a, c, b)
      tri(b, c, d)
    }
  }

  // Walk the actual bank heights, including both slopes into the channel.
  const rim = []
  for (let i = 0; i < n; i++) rim.push(point(i, 0))
  for (let i = 0; i < n; i++) rim.push(point(n, i))
  for (let i = 0; i < n; i++) rim.push(point(n - i, n))
  for (let i = 0; i < n; i++) rim.push(point(0, n - i))

  // Keep large grass planes intact. Subdivide only the patches crossed by
  // water so the exact shoreline and the cliff samples stay unchanged.
  const solid = []
  function patch(i, j, w, h, mirror) {
    let wet = 0
    for (let u = i; u <= i + w; u++)
      for (let v = j; v <= j + h; v++) if (field[index(u, v)] > 0) wet++
    if (wet === (w + 1) * (h + 1)) return
    if (!wet) {
      point(i, j)
      point(i + w, j)
      point(i, j + h)
      point(i + w, j + h)
      solid.push({ i, j, w, h, mirror })
    } else if (w === h && w > 1 && w % 2 === 0) {
      const d = w / 2
      for (const x of [i, i + d]) for (const z of [j, j + d]) patch(x, z, d, d, mirror)
    } else {
      for (let u = i; u < i + w; u++) for (let v = j; v < j + h; v++) bankSquare(u, v, mirror)
    }
  }

  for (const lot of track.cells) {
    const x = lot.x * steps,
      z = lot.z * steps
    if (site && Math.abs(lot.x - site.x) === 0.5 && lot.z === site.z - 0.5) {
      for (let i = x; i < x + steps; i++)
        for (let j = z; j < z + steps; j++) bankSquare(i, j, false)
      continue
    }
    const pad = landscape?.graded?.get(lot)
    if (!pad) {
      patch(x, z, steps, steps, landscape?.flipped?.has(lot) ?? false)
      continue
    }
    const [xs, zs] = pad.cuts(lot).map((axis) => axis.map((k) => k * steps))
    for (let i = 1; i < xs.length; i++)
      for (let j = 1; j < zs.length; j++) {
        const dx = (xs[i - 1] + xs[i]) / (2 * steps) - 0.5
        const dz = (zs[j - 1] + zs[j]) / (2 * steps) - 0.5
        const mirror = (lot.x + dx - pad.x) * (lot.z + dz - pad.z) > 0
        patch(x + xs[i - 1], z + zs[j - 1], xs[i] - xs[i - 1], zs[j] - zs[j - 1], mirror)
      }
  }

  // Match just the vertices requested by the adjoining patch. A center
  // on the shared diagonal preserves both planes when an edge is split.
  for (const { i, j, w, h, mirror } of solid) {
    const loop = []
    function edge(x, z, dx, dz, length) {
      for (let t = 0; t < length; t++) {
        const p = points[index(x + dx * t, z + dz * t)]
        if (p) loop.push(p)
      }
    }
    edge(i, j, 0, 1, h)
    edge(i, j + h, 1, 0, w)
    edge(i + w, j + h, 0, -1, h)
    edge(i + w, j, -1, 0, w)
    if (loop.length === 4) {
      const [a, c, d, b] = loop
      if (mirror) {
        tri(a, c, d)
        tri(a, d, b)
      } else {
        tri(a, c, b)
        tri(b, c, d)
      }
    } else {
      const center = [
        (i + w / 2) * pitch - boardWidth / 2,
        lawnY,
        (j + h / 2) * pitch - boardWidth / 2,
      ]
      for (let k = 0; k < loop.length; k++) tri(loop.at(k - 1), loop[k], center)
    }
  }
  // The bay is one connected opening, from one side of the bridge
  // channel to the other. Walk the edges in their original winding.
  const shore = [rim.find((p, i) => i >= n && i < 2 * n && p[1] === lawnY && rim[i + 1][1] < lawnY)]
  while (shoreline.has(shore.at(-1))) {
    const k = shore.at(-1)
    shore.push(shoreline.get(k))
    shoreline.delete(k)
  }
  // Trace the coast at sea level first. Lift shared rim samples only once.
  if (landscape) {
    const { rise } = landscape
    for (let i = 0; i < vertices.length; i += 3)
      vertices[i + 1] += rise(vertices[i], vertices[i + 2])
    for (const p of new Set([...rim, ...shore])) if (p[1] === lawnY) p[1] += rise(p[0], p[2])
  }
  return { vertices, rim, shore, lagoon }
}
