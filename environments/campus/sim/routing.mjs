import {
  bodyClearance,
  bodyContact,
  parts,
  reach,
  dragonHeight,
} from './bodies.mjs'
import { tile } from '../../lib/sim/grid.mjs'
import {
  line,
  groundHeight,
  level,
  layouts,
  layoutFor,
  radius,
  cornerGap,
  layoutIndex,
  move,
  motionProbe,
  balconyFloor,
} from './layout.mjs'
import { surface } from './navigation.mjs'

export const spacing = tile / 4
const square = (x) => x * x
const dist2 = (a, b) =>
  square(a.x - b.x) + square(a.z - b.z) + square(a.y - b.y)
const geometry = layouts.map(({ solids, flights, deck }) => ({
  deck,
  steps: flights.flat(),
  glass: solids.filter((b) => b.kind === 'glass'),
  walls: solids.filter((b) =>
    ['wall', 'glass', 'parapet', 'pillar', 'border', 'fence'].includes(b.kind),
  ),
}))
function wallDistance2(b, x, z) {
  return (
    square(Math.max(0, b.x - x, x - b.X)) +
    square(Math.max(0, b.z - z, z - b.Z))
  )
}
function gap(x, y, z, variant) {
  let d2 = 4
  for (const b of geometry[variant].walls) {
    // The upper landing is solid at street level but supports the stair exit.
    if (
      b.bottom >= y + dragonHeight ||
      b.top <= y + 0.2 ||
      (b === balconyFloor && y > 0)
    )
      continue
    d2 = Math.min(d2, wallDistance2(b, x, z))
  }
  let d = Math.sqrt(d2)
  for (const t of layouts[variant].trees)
    d = Math.min(d, Math.sqrt(square(x - t.x) + square(z - t.z)) - t.radius)
  return d
}

// Keep a little over half of the bridge’s free space for steering error.
const margin = 0.04
const shifts = [0, -0.12, 0.12, -0.24, 0.24, -0.36, 0.36]
// Prefer turning room. In alleys narrower than the dragon's length,
// keep the centerline and check the available headings along each link.
function waypoint(x, y, z, variant) {
  const { glass, deck } = geometry[variant]
  // Keep the landing centered between the rails, even beside the east wing.
  if (y === level && Math.abs(x - (deck.x + deck.X) / 2) < 1e-7) {
    if (Math.abs(z - (deck.z - spacing)) < 1e-7)
      return { x, y, z: deck.z - spacing - 0.24 }
    if (
      layouts[variant].bridgeRight &&
      Math.abs(z - (deck.z - 2 * spacing)) < 1e-7
    )
      // Start the bend a little deeper into Gates, clear of the east rail.
      return { x: x - 0.2, y, z: z - 0.28 }
  }
  const desired = reach + 0.06
  let best = { x, y, z },
    score = gap(x, y, z, variant)
  if (score >= desired || (y > 0 && y < level)) return best
  for (const dx of shifts)
    for (const dz of shifts) {
      if (!dx && !dz) continue
      const X = x + dx,
        Z = z + dz
      const value =
        Math.min(desired, gap(X, y, Z, variant)) - 0.02 * Math.hypot(dx, dz)
      if (
        value <= score ||
        Math.abs(surface(X, Z, y === level, variant).height - y) > 0.001
      )
        continue
      best = { x: X, y, z: Z }
      score = value
    }
  // Leave both glass openings free of turn targets. A straight link spans each gap.
  if (
    y === level &&
    glass.some((b) => wallDistance2(b, best.x, best.z) < square(reach))
  )
    return null
  return score < parts[0].radius + margin ? null : best
}

export function clearBody(p, heading, margin = 0) {
  const sin = Math.sin(heading),
    cos = Math.cos(heading)
  const variant = layoutIndex(p)
  for (const { offset, radius } of parts) {
    const x = p.x + offset * sin,
      z = p.z + offset * cos
    if (gap(x, p.y, z, variant) < radius + margin) return false
    if (
      p.cornerProps?.length &&
      cornerGap(x, z, p.cornerProps) < radius + margin
    )
      return false
  }
  return true
}

export function passable(a, b, sleepers = []) {
  const n = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.08))
  const p = motionProbe(a)
  const heading = Math.atan2(b.x - a.x, b.z - a.z)
  if (!clearBody(p, heading, margin)) return false
  const dx = (b.x - a.x) / n,
    dz = (b.z - a.z) / n
  for (let k = 0; k < n; k++) {
    const x = p.x + dx,
      z = p.z + dz
    move(p, dx, dz, sleepers)
    if (!clearBody(p, heading, margin)) return false
    if (Math.abs(p.x - x) > 1e-7 || Math.abs(p.z - z) > 1e-7) return false
  }
  return Math.abs(p.y - b.y) < 1e-5
}

export function buildGraph(variant) {
  const { fenceUp, bridgeRight, hallsSwapped, stairUp } = layouts[variant]
  const { steps } = geometry[variant]
  const nodes = [],
    adj = []
  const lattice = Array.from({ length: 33 * 33 }, () => [])
  // Both floors can have a node at the same horizontal position. A tread has
  // one shared node, with height taken from physics rather than the raster.
  for (let j = 1; j < 32; j++)
    for (let i = 1; i < 32; i++) {
      const x = line(i / 4),
        z = line(j / 4),
        cell = lattice[j * 33 + i]
      const stair = steps.find(
        (b) => x >= b.x && x <= b.X && z >= b.z && z <= b.Z,
      )
      for (const up of [false, true]) {
        const s = surface(x, z, up, variant)
        if (s.clearance < 0.15) continue
        const y = stair?.top ?? (up ? level : groundHeight(x, z))
        if (cell.some((k) => nodes[k].y === y)) continue
        const point = waypoint(x, y, z, variant)
        if (!point) continue

        const add = (p) => {
          if (nodes.some((q) => dist2(q, p) < square(spacing * 0.35))) return
          const id = nodes.length
          nodes.push({
            id,
            ...p,
            fenceUp,
            bridgeRight,
            hallsSwapped,
            stairUp,
            room: surface(p.x, p.z, up, variant).clearance,
          })
          adj.push([])
          cell.push(id)
        }
        // Split a tight outer corner into two points tangent to the turn.
        if (
          (i === 1 || i === 31) &&
          (j === 1 || j === 31) &&
          gap(point.x, y, point.z, variant) < reach
        ) {
          for (const [dx, dz] of [
            [0.15, 0.35],
            [0.35, 0.15],
          ])
            add({ x: x - Math.sign(x) * dx, y, z: z - Math.sign(z) * dz })
        } else {
          // Keep a straight line through the half-tile alleys. Where the
          // lane widens, retain the inset waypoint for turns off the edge.
          if ((i === 1 || i === 31) !== (j === 1 || j === 31)) add({ x, y, z })
          add(point)
        }
      }
    }

  // Follow shifted samples by actual distance. Straight spans may cross
  // a missing lattice point at a doorway or between the Purnell pillars.
  function spansOpening(a, b) {
    if (a.x !== b.x && a.z !== b.z) return false
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }
    return !nodes.some((q) => dist2(q, mid) < square(0.72 * spacing))
  }
  for (const u of nodes)
    for (const v of nodes) {
      if (v.id >= u.id) break
      const length = Math.hypot(u.x - v.x, u.z - v.z)
      if (
        length > 2.4 * spacing ||
        (length > 1.7 * spacing && !spansOpening(u, v))
      )
        continue
      if (!passable(u, v) || !passable(v, u)) continue
      // A centered alley has enough clearance to cruise without a detour.
      const straightLane =
        (u.x === v.x && Math.abs(u.x) === line(7.75)) ||
        (u.z === v.z && Math.abs(u.z) === line(7.75))
      const cost = straightLane
        ? length
        : length * (1 + 0.035 / Math.min(u.room, v.room))
      adj[u.id].push({ id: v.id, cost })
      adj[v.id].push({ id: u.id, cost })
    }
  return {
    nodes,
    lattice,
    edges: adj,
    closed: new Uint8Array(nodes.length),
    cache: new Map(),
  }
}
// The website installs just the selected layout before its first tick.
// Gym episodes build layouts on demand.
const graphs = []
function baseGraph(variant) {
  return graphs[variant] ??= buildGraph(variant)
}

export function installGraph({ variant, points, lattice, links }) {
  if (graphs[variant]) return graphs[variant]
  const { fenceUp, bridgeRight, hallsSwapped, stairUp } = layouts[variant]
  const nodes = points.map(([x, y, z, room], id) => ({
    id, x, y, z, fenceUp, bridgeRight, hallsSwapped, stairUp, room,
  }))
  // Each undirected link is stored once. Ascending IDs preserve the original
  // neighbor order, including tie breaks between equally short paths.
  const edges = nodes.map(() => [])
  for (const [i, neighbors] of links.entries()) {
    for (const [id, cost] of neighbors) {
      edges[i].push({ id, cost })
      edges[id].push({ id: i, cost })
    }
  }
  return graphs[variant] = {
    nodes, lattice, edges, closed: new Uint8Array(nodes.length), cache: new Map(),
  }
}

// Only refit nodes and edges near the corner. Keep the rest of the graph shared.
const cornerGraphs = new WeakMap()
function graphFor(p) {
  const graph = baseGraph(layoutIndex(p))
  if (!p.cornerProps?.length) return graph
  const layout = layoutFor(p)
  if (cornerGraphs.has(layout)) return cornerGraphs.get(layout)
  const { cornerProps } = layout
  const closed = new Uint8Array(graph.nodes.length)
  const nodes = graph.nodes.map((n) => {
    const room = cornerGap(n.x, n.z, cornerProps)
    if (room > reach + 2.4 * spacing + margin) return n
    if (room < parts[0].radius + margin) closed[n.id] = 1
    return { ...n, cornerProps, room: Math.min(n.room, room - radius) }
  })
  const edges = graph.edges.map((list, i) => {
    const a = nodes[i]
    if (!a.cornerProps) return list
    if (closed[i]) return []
    return list.filter(
      ({ id }) =>
        !closed[id] && passable(a, nodes[id]) && passable(nodes[id], a),
    )
  })
  // The diagonal bench can leave room for the torso but no legal heading.
  for (const [i, links] of edges.entries()) if (!links.length) closed[i] = 1
  const net = { ...graph, nodes, edges, closed, cache: new Map() }
  cornerGraphs.set(layout, net)
  return net
}
let queue = new Int32Array(0)
let pending = new Uint8Array(0)
const dynamic = new WeakMap()
const turnMargin = 0.34
const openLink = (a, b, sleeper) => bodyClearance(a, b, sleeper) >= turnMargin

// Check the two landing links and their approaches using the same clearance
// as the planner. A clear doorway alone doesn't guarantee a way to reach it.
const onBalcony = (p) =>
  p.y === level &&
  p.x >= balconyFloor.x &&
  p.x <= balconyFloor.X &&
  p.z >= balconyFloor.z &&
  p.z <= balconyFloor.Z
const balconyGraphs = []
function balconyGraph(variant) {
  const { nodes, edges: adj } = baseGraph(variant)
  const balcony = nodes.filter(onBalcony)
  const entrances = nodes.filter(
    (p) => !onBalcony(p) && adj[p.id].some(({ id }) => onBalcony(nodes[id])),
  )
  return { adj, balcony, entrances, nodes }
}
function balconyConnected(sleeper) {
  const variant = layoutIndex(sleeper)
  const { adj, balcony, entrances, nodes } =
    balconyGraphs[variant] ??= balconyGraph(variant)
  const seen = new Set(entrances)
  for (const a of seen) {
    for (const { id } of adj[a.id]) {
      const b = nodes[id]
      if (!onBalcony(b) || seen.has(b)) continue
      if (openLink(a, b, sleeper)) seen.add(b)
    }
  }
  return (
    seen.size > entrances.length &&
    balcony.every((p) => seen.has(p) || !openLink(p, p, sleeper))
  )
}

// Search up to half a tile only when a capture isolates part of Gates.
// The balcony is flat, so we can check the slide at a fixed elevation.
export function restingSpot(p, players) {
  if (!onBalcony(p) || balconyConnected(p)) return null
  const q = { ...p }
  for (let i = 1; i <= 12; i++) {
    const r = (i * tile) / 24
    for (let j = 0; j < 16; j++) {
      const dx = r * Math.cos((j * Math.PI) / 8)
      const dz = r * Math.sin((j * Math.PI) / 8)
      q.x = p.x + dx
      q.z = p.z + dz
      if (!onBalcony(q) || !clearBody(q, q.heading, margin)) continue
      if (!balconyConnected(q)) continue
      let clear = true
      for (let k = 1; k <= i; k++) {
        q.x = p.x + (dx * k) / i
        q.z = p.z + (dz * k) / i
        if (
          !clearBody(q, q.heading) ||
          players.some((a) => a !== p && bodyContact(q, a))
        ) {
          clear = false
          break
        }
      }
      if (clear) return { x: p.x, z: p.z, dx, dz, progress: 0 }
    }
  }
  return null
}

// Filter once per sleeping pose, including links whose endpoints both clear
// the body but whose interiors do not.
export function network(g) {
  const graph = graphFor(g)
  const { nodes, edges: adj } = graph
  const sleeper = g.hiders.find((h) => h.caught)
  if (!sleeper) return graph
  const cached = dynamic.get(sleeper)
  if (cached?.x === sleeper.x && cached.z === sleeper.z) return cached.net
  const closed = Uint8Array.from(
    nodes,
    (p) => graph.closed[p.id] || !openLink(p, p, sleeper),
  )
  const edges = adj.map((list, i) =>
    closed[i]
      ? []
      : list.filter(
          ({ id }) => !closed[id] && openLink(nodes[i], nodes[id], sleeper),
        ),
  )
  const net = { ...graph, edges, closed, cache: new Map() }
  dynamic.set(sleeper, { x: sleeper.x, z: sleeper.z, net })
  return net
}

export function nearest(p, net = graphFor(p)) {
  const { nodes, lattice } = net
  const i = Math.round(p.x / spacing) + 16,
    j = Math.round(p.z / spacing) + 16
  let best = Infinity,
    id = -1
  function check(k) {
    if (net.closed[k]) return
    const d = dist2(p, nodes[k])
    if (d < best) {
      id = k
      best = d
    }
  }
  for (let z = Math.max(1, j - 2); z <= Math.min(31, j + 2); z++)
    for (let x = Math.max(1, i - 2); x <= Math.min(31, i + 2); x++)
      for (const k of lattice[z * 33 + x]) check(k)
  if (id === -1) for (let k = 0; k < nodes.length; k++) check(k)
  return id
}

// Distance to a target on the filtered graph. Cache by target node, never
// by role. Callers decide which targets a policy can observe.
export function field(net, target) {
  if (net.cache.has(target)) return net.cache.get(target)
  const n = net.nodes.length
  if (queue.length < n) {
    queue = new Int32Array(n)
    pending = new Uint8Array(n)
  }
  const distance = new Float64Array(n).fill(Infinity)
  const next = new Int16Array(n).fill(-1)
  distance[target] = 0
  let head = 0,
    tail = 1
  queue[0] = target
  while (head < tail) {
    const a = queue[head++ % n]
    pending[a] = 0
    for (const e of net.edges[a]) {
      const b = e.id,
        d = distance[a] + e.cost
      if (d >= distance[b] - 1e-7) continue
      distance[b] = d
      next[b] = a
      if (!pending[b]) {
        queue[tail++ % n] = b
        pending[b] = 1
      }
    }
  }
  const f = { distance, next }
  // Many layouts can be visited over a long self-play session.
  if (net.cache.size >= 64) net.cache.delete(net.cache.keys().next().value)
  net.cache.set(target, f)
  return f
}

export function route(net, start, end, limit = net.nodes.length) {
  const { next } = field(net, end)
  const path = []
  for (let id = start; id >= 0 && path.length < limit; id = next[id])
    path.push(net.nodes[id])
  return path
}
