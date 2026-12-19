import { runner, posture, snowHeight, bankDepth, bankWidth, divisions } from './snow.mjs'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { dragon } from '../little-worlds/bots.js'
import { box, group } from '../little-worlds/models.js'
import {
  stopPose,
  stopTime,
  reset,
  step,
  policy,
  pushAction,
  bankCut,
  bankLip,
  channel,
  compass,
  dt,
  size,
  terrain,
  cellSize,
  courseWidth,
  waterLevel,
  skate,
  opening,
} from './env.mjs'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { earth } from '../little-worlds/island.js'
import weights from './policy.json'

const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 140)
camera.position.set(10, 29, 39)
const renderer = new T.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7))
document.body.append(renderer.domElement)
const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(0, 0, 0)
controls.enablePan = false
controls.maxPolarAngle = 1.48
controls.update()
onresize = () => {
  renderer.setSize(innerWidth, innerHeight)
  camera.left = -(camera.right = innerWidth / 2)
  camera.bottom = -(camera.top = innerHeight / 2)
  camera.zoom = Math.min(innerWidth, innerHeight - 140) / (courseWidth + 9.5)
  camera.top += 1.4
  camera.bottom += 1.4
  controls.minZoom = camera.zoom * 0.7
  controls.maxZoom = camera.zoom * 4
  camera.updateProjectionMatrix()
}
onresize()
scene.background = new T.Color('#f4f8fd')
scene.add(new T.HemisphereLight(0xfffaff, 0xb7d3ff, 1.94))
const sun = new T.DirectionalLight(0xfff5e6, 1.94)
sun.position.set(-9, 23, 12)
scene.add(sun)
const island = group(scene)
earth(island, true)
const baseScale = (courseWidth + 1.5) / 24
island.scale.set(baseScale, 1, baseScale)
// Shared vertices keep waves continuous across connected openings. Stagger
// the rows and jitter the interior so the facets don't form a square lattice.
const waterWidth = courseWidth + 1.1
const cols = Math.round(waterWidth), rows = Math.round(waterWidth * 1.1)
const waves = new T.PlaneGeometry(waterWidth, waterWidth, cols, rows)
const points = waves.attributes.position
for (let i = 0; i < points.count; i++) {
  const row = Math.floor(i / (cols + 1))
  const col = i % (cols + 1)
  if (row === 0 || row === rows || col === 0 || col === cols) continue
  points.setXY(
    i,
    points.getX(i) + (row % 2 ? 0.24 : -0.24) + 0.16 * Math.sin(43 * i),
    points.getY(i) + 0.17 * Math.sin(17 * i),
  )
}
// A submerged blue shelf remains visible through the translucent surface.
const shelf = new T.Mesh(waves, new T.MeshBasicMaterial({ color: '#26688b' }))
shelf.rotation.x = -Math.PI / 2
shelf.position.y = waterLevel - 0.58
scene.add(shelf)
const lake = new T.Mesh(
  waves,
  new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    uniform float time;
    varying vec3 world;
    void main(){
      vec3 p = position;
      p.z += .057*sin(dot(p.xy,vec2(2.1,1.3))-time*1.55)
           + .034*sin(dot(p.xy,vec2(-1.4,3.6))+time*1.92)
           + .018*sin(dot(p.xy,vec2(5.1,1.2))-time*2.25);
      world = (modelMatrix*vec4(p,1.)).xyz;
      gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader: `
    varying vec3 world;
    void main(){
      // One normal per displaced triangle, with broad sky reflections.
      vec3 n = normalize(cross(dFdx(world),dFdy(world)));
      vec3 eye = normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));
      float sky = smoothstep(-.26,.28,dot(n.xz,vec2(-.64,.77)));
      float glint = smoothstep(.14,.31,dot(n.xz,vec2(-.64,.77)));
      float grazing = pow(1.-clamp(dot(n,eye),0.,1.),3.);
      vec3 tint = mix(vec3(.013,.265,.49),vec3(.17,.77,.89),sky);
      tint = mix(tint,vec3(.86,.99,1.),.52*glint+.25*grazing);
      gl_FragColor = vec4(tint,.57+.16*sky+.18*grazing);
      #include <colorspace_fragment>
    }`,
  }),
)
lake.rotation.x = -Math.PI / 2
lake.position.y = 0.05 + waterLevel
scene.add(lake)
const cone = new T.ConeGeometry(1, 1, 8),
  circle = new T.CircleGeometry(1, 32)
const paints = new Map()
function shape(parent, geo, color, x, y, z, w, h, d) {
  if (!paints.has(color)) paints.set(color, new T.MeshStandardMaterial({ color, flatShading: true }))
  const m = new T.Mesh(geo, paints.get(color))
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  parent.add(m)
  return m
}
function disc(g, c, x, y, z, w, d) {
  const m = shape(g, circle, c, x, y, z, w, d, 1)
  m.rotation.x = -Math.PI / 2
  return m
}
const puff = new T.SphereGeometry(1, 10, 7)
const course = group(scene),
  tracks = []
for (let i = 0; i < 280; i++) {
  const mark = shape(scene, circle, '#cddfed', 0, 0.053, 0, 0.049, 0.22, 1)
  mark.visible = false
  tracks.push(mark)
}
let seed = 10000,
  s,
  path,
  elapsed,
  delay,
  manual = false,
  lean = 0,
  balance = 0,
  extension = 0,
  track = 0,
  heading = 0
const up = new T.Vector3(0, 1, 0)
function tilt(mesh, x, z, yaw = 0) {
  const { gx, gz } = terrain(s, x, z)
  mesh.quaternion.setFromUnitVectors(up, new T.Vector3(-gx, 1, -gz).normalize())
  mesh.rotateY(yaw)
}
// Construct a single deck with open shafts. Split each patch along the
// same diagonal as the collision surface, omitting all internal faces.
let deck
function buildDeck() {
  const vertices = [],
    colors = [],
    snowFaces = []
  function tri(a, b, c, tint) {
    const color = new T.Color(tint)
    for (const v of [a, b, c]) {
      vertices.push(...v)
      colors.push(color.r, color.g, color.b)
    }
  }
  function face(a, b, low, color) {
    const c = [b[0], low, b[2]],
      d = [a[0], low, a[2]]
    tri(a, b, c, color)
    tri(a, c, d, color)
  }
  const point = (i, j) => [
    (i - size / 2) * cellSize,
    0.05 + terrain(s, (i - size / 2) * cellSize, (j - size / 2) * cellSize).y,
    (j - size / 2) * cellSize,
  ]
  // Continue the snow bevel at the same angle to the lip, then drop to the water.
  const profileLayers = (toe) => [
    [0, -bankDepth, 0],
    [bankLip, -bankDepth * (1 + bankLip / bankWidth), 0],
    [toe, 0, 1],
  ]
  const layers = profileLayers(0.87)
  const channelLayers = profileLayers(0.36)
  function strip(left, right) {
    for (let n = 0; n < layers.length - 1; n++) {
      tri(left[n], left[n + 1], right[n], '#f7fbff')
      tri(right[n], left[n + 1], right[n + 1], '#f7fbff')
    }
  }
  function snowBank(cell) {
    const { x, z, r, edges, corners } = cell
    function profile(i, j, corner) {
      const [dx, dz] = compass[i],
        [ex, ez] = compass[j]
      const along = r - (corner === 1 ? bankCut : 0)
      const X = x + r * dx + along * ex,
        Z = z + r * dz + along * ez
      const h = 0.05 + terrain(s, X, Z).y
      return layers.map(([depth, rise, fade]) => {
        // Pin both banks at the shared grid vertex.
        if (corner === 3) depth = 0
        const shift = corner === 1 ? depth * (Math.SQRT2 - 1) : 0
        return [
          X - depth * dx - shift * ex,
          (h + rise) * (1 - fade) - 0.96 * fade,
          Z - depth * dz - shift * ez,
        ]
      })
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        prev = (i + 3) % 4
      if (edges[i]) strip(profile(i, prev, corners[prev]), profile(i, j, corners[i]))
      if (!corners[i] || corners[i] >= 2) continue
      const clip = corners[i] === 1
      const a = profile(i, j, corners[i]),
        b = profile(j, i, corners[i])
      if (clip) {
        const X = x + r * (compass[i][0] + compass[j][0]),
          Z = z + r * (compass[i][1] + compass[j][1])
        tri([X, 0.05 + snowHeight(s, X, Z), Z], a[0], b[0], '#f7fbff')
      }
      strip(a, b)
    }
  }
  for (let k = 0; k < s.cells.length; k++) {
    if (s.cells[k].type === 'hole') {
      snowBank(s.cells[k])
      continue
    }
    const i = k % size,
      j = Math.floor(k / size)
    const cuts = s.cells[k].cuts ?? []
    // Subdivide before cutting, preserving the ramp diagonal and shared vertices.
    for (let u = 0; u < divisions; u++)
      for (let v = 0; v < divisions; v++) {
        const at = (du, dv) => point(i + (u + du) / divisions, j + (v + dv) / divisions)
        const a = at(0, 0),
          b = at(1, 0),
          c = at(0, 1),
          d = at(1, 1)
        for (let polygon of [
          [a, c, b],
          [b, c, d],
        ]) {
          const ys = polygon.map((p) => terrain(s, p[0], p[2]).y)
          const slope = Math.max(...ys) - Math.min(...ys)
          const center = (axis) => (polygon[0][axis] + polygon[1][axis] + polygon[2][axis]) / 3
          const { gx, gz } = terrain(s, center(0), center(2))
          const tint = slope > 0.001 ? '#c9e2f4' : '#f7fbff'
          for (const { x, z, sx, sz } of cuts) {
            const distance = (p) => (p[0] - x) * sx + (p[2] - z) * sz - channel
            const clipped = []
            polygon.forEach((p, n) => {
              const q = polygon[(n + 1) % polygon.length],
                u = distance(p),
                v = distance(q)
              if (u >= 0) clipped.push(p)
              if (u < 0 !== v < 0) clipped.push(p.map((val, m) => val + ((q[m] - val) * u) / (u - v)))
            })
            polygon = clipped
          }
          if (polygon.length < 3) continue
          snowFaces.push([vertices.length / 3, (polygon.length - 2) * 3, gx, gz])
          for (const p of polygon) p[1] = 0.05 + snowHeight(s, p[0], p[2])
          for (let n = 2; n < polygon.length; n++) tri(polygon[0], polygon[n - 1], polygon[n], tint)
        }
        if (!j && !v) face(a, b, -0.99, '#94bcda')
        if (i === size - 1 && u === divisions - 1) face(b, d, -0.99, '#94bcda')
        if (j === size - 1 && v === divisions - 1) face(d, c, -0.99, '#94bcda')
        if (!i && !u) face(c, a, -0.99, '#94bcda')
      }
    for (const { x, z, sx, sz } of cuts) {
      // Join the two opposing banks, leaving a continuous diagonal channel.
      const section = (t) => {
        const X = x + sx * channel * (1 - t),
          Z = z + sz * channel * t
        const h = 0.05 + terrain(s, X, Z).y
        return channelLayers.map(([depth, rise, fade]) => [
          X - sx * depth * Math.SQRT1_2 * Math.sin(Math.PI * t),
          (h + rise) * (1 - fade) - 0.96 * fade,
          Z - sz * depth * Math.SQRT1_2 * Math.sin(Math.PI * t),
        ])
      }
      const middle = section(0.5)
      strip(section(0), middle)
      strip(middle, section(1))
    }
  }
  // A continuous, mitred ice rim. Recede toward the water at exposed
  // edges, blending back to full height beside the snow.
  const half = (size * cellSize) / 2
  // Shape the lower silhouette directly in the outer wall plane.
  function wallBottom(index, axis, side) {
    // Each end contributes half of a shared corner point.
    const span = 12
    const offset = index - span / 2
    const tooth = Math.floor(offset / span)
    if (tooth < 0 || tooth >= size - 1) {
      const fromCorner = Math.min(index, size * 12 - index)
      return -1 - 1.15 * (1 - 2 * fromCorner / span)
    }
    const depth = 1.15 * [1.35, 0.85, 1.1, 1.85, 0.95, 1.25][(tooth + axis * 3 + side + 1) % 6]
    return -1 - depth * (1 - Math.abs(2 * (offset % span) / span - 1))
  }
  function rim(axis, side, index) {
    const t = (2 * index) / (size * 12) - 1
    const point = (inset, y) => {
      const u = t * (half + inset),
        v = side * (half + inset)
      return axis ? [u, y, v] : [v, y, u]
    }
    const [x, , z] = point(0, 0)
    // Fade over roughly a tile beside water. Keep both ends of a corner
    // identical by measuring distance to snow along the entire boundary.
    let top = 0.34 + 0.28 * terrain(s, x, z).y
    for (let i = 0; i <= size * 12; i++) {
      const q = (2 * i) / (size * 12) - 1
      const u = axis ? half * q : side * half,
        v = axis ? side * half : half * q
      if (opening(s, u, v)) continue
      const d = Math.hypot(x - u, z - v)
      top = Math.max(top, terrain(s, u, v).y + 0.78 - 0.78 * d)
    }
    const cx = Math.sign(x) * half,
      cz = Math.sign(z) * half
    const corner =
      terrain(s, cx, cz).y * (opening(s, cx, cz) ? 0.28 : 1) + (opening(s, cx, cz) ? 0.34 : 0.78)
    top = T.MathUtils.lerp(top, corner, T.MathUtils.smoothstep(Math.abs(t), 0.76, 1))
    const bottom = wallBottom(index, axis, side)
    return [
      point(0, -1),
      point(0.04, top - 0.18),
      point(0.16, top - 0.025),
      point(0.29, top + 0.018),
      point(0.47, top + 0.018),
      point(0.61, top - 0.04),
      point(0.75, top - 0.18),
      point(0.75, bottom),
      // Return the serrated underside to the inner wall, mitred at corners.
      point(0, bottom),
      point(0, -1),
    ]
  }
  const ice = ['#deeffa', ...Array(5).fill('#f7fbff'), ...Array(3).fill('#9ecbeb')]
  for (const side of [-1, 1])
    for (const axis of [0, 1]) {
      let prev = rim(axis, side, 0)
      for (let i = 1; i <= size * 12; i++) {
        const next = rim(axis, side, i)
        ice.forEach((c, j) => {
          tri(prev[j], prev[j + 1], next[j], c)
          tri(next[j], prev[j + 1], next[j + 1], c)
        })
        prev = next
      }
    }
  if (deck) {
    course.remove(deck)
    deck.geometry.dispose()
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  // Keep one lighting normal across each original ramp, even where the snow dips.
  for (const [start, count, gx, gz] of snowFaces) {
    const length = Math.hypot(gx, 1, gz)
    for (let i = start; i < start + count; i++)
      geo.attributes.normal.setXYZ(i, -gx / length, 1 / length, -gz / length)
  }
  if (!deck) deck = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }))
  deck.geometry = geo
  course.add(deck)
}
let previous
function snapshot() {
  return { x: s.x, y: s.y, z: s.z, heading, extension, lean, balance }
}
const crown = new T.DodecahedronGeometry(1)
// Tall pines have a continuous tapered spire with flared, uneven skirts.
const spires = [
  [
    [0.78, 0],
    [0.46, 0.69],
    [0.59, 0.59],
    [0.3, 1.32],
    [0.41, 1.23],
    [0, 2.38],
  ],
  [
    [0.68, 0],
    [0.44, 0.48],
    [0.51, 0.45],
    [0.34, 0.94],
    [0.4, 0.91],
    [0.22, 1.58],
    [0.28, 1.54],
    [0, 2.64],
  ],
  [
    [0.82, 0],
    [0.47, 0.83],
    [0.64, 0.71],
    [0.27, 1.56],
    [0, 2.24],
  ],
].map(
  (points) =>
    new T.LatheGeometry(
      points.map(([r, y]) => new T.Vector2(r, y)),
      7,
    ),
)
const firCones = [cone, new T.ConeGeometry(1, 1, 6), new T.ConeGeometry(1, 1, 9)]
function drawTree({ x, z, scale, model, rotation }) {
  const g = group(course, x, 0.05 + snowHeight(s, x, z), z)
  g.scale.setScalar(scale)
  const shadow = disc(g, '#c8dbed', 0, 0.012, 0, 0.92, 0.69)
  tilt(shadow, x, z)
  shadow.rotateX(-Math.PI / 2)
  const tree = group(g)
  tree.rotation.y = rotation
  if (model === 2) {
    // Short, spreading crown with separate snow pillows.
    box(tree, '#715544', 0, 0.58, 0, 0.38, 1.24, 0.38)
    for (const [dx, y, dz, r] of [
      [-0.39, 1.22, 0.09, 0.68],
      [0.39, 1.31, 0.16, 0.65],
      [0.08, 1.39, -0.38, 0.63],
      [0, 1.84, 0, 0.72],
    ]) {
      shape(tree, crown, '#38766c', dx, y, dz, r, r * 0.92, r)
      shape(tree, crown, '#f5fbff', dx, y + 0.24, dz, r * 1.02, r * 0.75, r * 1.02)
    }
    return
  }
  const variant = Math.floor((rotation * 3) / (2 * Math.PI))
  const spread = 1 + 0.12 * Math.sin(rotation * 5)
  if (model === 1) {
    const base = 1.43 + 0.3 * Math.cos(rotation * 3)
    box(tree, '#77503d', 0, base * 0.55, 0, 0.26, base * 1.14, 0.26)
    const geo = spires[variant]
    shape(tree, geo, '#234d52', 0, base, 0, spread, 1, spread)
    shape(tree, geo, '#eff7ff', 0, base + 0.19, 0, spread * 0.995, 0.98, spread * 0.995)
    return
  }
  box(tree, '#795844', 0, 0.52, 0, 0.46, 1.04, 0.46)
  const count = [2, 3, 4][variant]
  const height = [1.86, 1.5, 1.18][variant]
  for (let i = 0; i < count; i++) {
    const w = (1.02 - (0.42 * i) / (count - 1)) * spread
    const y = 0.39 + height / 2 + (i * 1.25) / (count - 1)
    shape(tree, firCones[variant], '#24645b', 0, y, 0, w, height, w)
    shape(tree, firCones[variant], '#f6fbff', 0, y + 0.21, 0, w * 0.96, height * 0.92, w * 0.96)
  }
}
const fabric = new T.MeshStandardMaterial({ color: '#ed1728', side: T.DoubleSide, roughness: 0.95 })
const pennants = [
  [1, -1],
  [-1, 1],
  [1, 1],
].map(([dx, dz]) => {
  const post = group(scene)
  post.rotation.y = -0.32
  box(post, '#bd2032', 0, 1.24, 0, 0.075, 2.48, 0.075, 0.025)
  shape(post, puff, '#bd2032', 0, 2.49, 0, 0.063, 0.063, 0.063)
  const geo = new T.PlaneGeometry(1, 1, 12, 1)
  const cloth = new T.Mesh(geo, fabric)
  cloth.position.y = 2.04
  post.add(cloth)
  return { post, dx, dz, geo }
})
function canadianFlag() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  ctx.scale(5.12, 5.12)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 200, 100)
  ctx.fillStyle = '#ed1627'
  ctx.fillRect(0, 0, 50, 100)
  ctx.fillRect(150, 0, 50, 100)
  const half = [
    [0, 6],
    [8, 22],
    [16, 18],
    [12, 43],
    [23, 31],
    [25, 37],
    [40, 34],
    [36, 48],
    [42, 51],
    [21, 68],
    [24, 75],
    [1.5, 72],
    [2, 94],
  ]
  ctx.beginPath()
  for (const [x, y] of half) ctx.lineTo(100 + x, y)
  for (const [x, y] of half.reverse()) ctx.lineTo(100 - x, y)
  ctx.fill()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const post = group(scene)
  post.rotation.y = 0.22
  box(post, '#40536a', 0, 1.68, 0, 0.086, 3.36, 0.086)
  shape(post, puff, '#e1b464', 0, 3.4, 0, 0.1, 0.1, 0.1)
  const geo = new T.PlaneGeometry(1, 1, 24, 4)
  const cloth = new T.Mesh(geo, new T.MeshBasicMaterial({ map, side: T.DoubleSide }))
  cloth.position.y = 2.6
  post.add(cloth)
  return { post, geo, dx: -1, dz: -1, canada: true }
}
const summit = canadianFlag()
const flags = [...pennants, summit]
function finishFlags() {
  summit.post.position.set(
    s.start.x - 0.55,
    snowHeight(s, s.start.x - 0.55, s.start.z - 1.25) + 0.05,
    s.start.z - 1.25,
  )
  const inset = cellSize / 2 - 0.16
  for (const { post, dx, dz } of pennants) {
    const x = s.goal.x + dx * inset,
      z = s.goal.z + dz * inset
    post.position.set(x, snowHeight(s, x, z) + 0.05, z)
  }
}
function flutter(time) {
  const wind = time * 4.8 + 0.55 * Math.sin(time * 1.8)
  for (const { geo, dx, dz, canada } of flags) {
    const { position, uv } = geo.attributes
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        phase = wind - u * 6.4 + 0.45 * dx + 0.28 * dz
      position.setXYZ(
        i,
        (canada ? -2.54 : -1.13) * u,
        (uv.getY(i) - 0.5) * (canada ? 1.27 : 0.77 * (1 - u)) + u * (0.07 * Math.sin(phase) - 0.05),
        (canada ? 1.65 : 1) * u * (0.17 * Math.sin(phase) + 0.055 * Math.sin(phase * 2)),
      )
    }
    position.needsUpdate = true
    geo.computeVertexNormals()
  }
}
function start() {
  s = reset(seed++)
  path = s.path
  elapsed = delay = lean = balance = extension = track = 0
  heading = s.heading
  previous = snapshot()
  course.clear()
  buildDeck()
  for (const m of tracks) m.visible = false
  for (const cell of s.cells) for (const tree of cell.trees ?? []) drawTree(tree)
  finishFlags()
}
start()
const skis = []
const rig = group(scene)
const rider = group(rig, 0, 0.095, 0)
disc(rig, '#9cbcd7', 0.12, 0.014, 0, 0.65, 0.94)
for (const side of [-1, 1]) {
  const ski = group(rig, side * 0.252, 0, -0.13)
  skis.push(ski)
  box(ski, '#ef4b29', 0, 0.073, 0, 0.195, 0.084, 1.85)
  box(ski, '#ef4b29', 0, 0.135, 0.99, 0.195, 0.084, 0.27).rotation.x = -0.55
  box(ski, '#203d56', 0, 0.122, 0.73, 0.188, 0.018, 0.09)
}
const $ = (q) => document.querySelector(q)
const keys = new Set()

onkeydown = (e) => {
  if (manual && e.key === ' ') e.preventDefault()
  keys.add(e.key)
}
onkeyup = (e) => keys.delete(e.key)
onblur = () => {
  keys.clear()
}
$('#cam').onclick = () => {
  const top = camera.position.y < 35
  camera.position.set(...(top ? [0, 45, 0.01] : [10, 29, 39]))
  controls.update()
  $('#cam').textContent = top ? 'Island view' : 'Top view'
}
$('#next').onclick = start
$('#play').onclick = () => {
  manual = !manual
  $('#play').textContent = manual ? 'Watch agent' : 'Take control'
  start()
}
function stampTracks(cx, cz, heading, stride) {
  for (const side of [-1, 1]) {
    const m = tracks[track++ % tracks.length]
    const { x, z, yaw } = skate({ extension: stride }, side)
    m.position.set(
      cx + x * Math.cos(heading) + z * Math.sin(heading),
      0.054,
      cz - x * Math.sin(heading) + z * Math.cos(heading),
    )
    m.visible = !opening(s, m.position.x, m.position.z)
    m.position.y = 0.063 + snowHeight(s, m.position.x, m.position.z)
    tilt(m, m.position.x, m.position.z, heading + yaw)
    m.rotateX(-Math.PI / 2)
  }
}
function tick() {
  previous = snapshot()
  if (s.done) {
    if (s.done === 'goal' && delay < stopTime) {
      const pose = stopPose(s, delay)
      stampTracks(pose.x, pose.z, pose.yaw, extension * (1 - T.MathUtils.smoothstep(pose.t, 0, 0.34)))
    }
    if ((delay += dt) > (s.done === 'goal' ? stopTime + 1.15 : 1.8)) start()
    return
  }
  const tiltCommand = manual
    ? Number(keys.has('ArrowRight') || keys.has('d')) - Number(keys.has('ArrowLeft') || keys.has('a'))
    : policy(s, path, weights)
  const push = manual ? keys.has(' ') : pushAction(s, tiltCommand, weights)
  step(s, tiltCommand, push)
  // Positive tilt means skier's right, which is local -X on the dragon.
  lean = -s.tilt
  const speed = Math.hypot(s.vx, s.vz)
  const progress = 1 - s.stroke / 24
  const stroke = s.side * Math.sqrt(s.push)
  extension = s.extension
  balance += 0.21 * (stroke * (1 - T.MathUtils.smoothstep(progress, 0.62, 1)) - balance)
  if (speed > 0.19 && !s.falling) {
    heading = s.heading
    stampTracks(s.x, s.z, heading, extension)
  }
}
new GLTFLoader().load('body.glb', (asset) => {
  const actor = dragon(rider, 0, group, asset.scene.getObjectByName('Dragon'))
  const poles = [-1, 1].map((side) => {
    const pole = group(rider, side * 0.49, 0.68, 0.18)
    box(pole, '#263c5c', 0, -0.43, 0, 0.033, 1.13, 0.033)
    box(pole, '#ef4b29', 0, -0.89, 0, 0.15, 0.045, 0.15)
    return pole
  })
  let prev = performance.now()
  renderer.setAnimationLoop((now) => {
    const delta = Math.min(0.1, (now - prev) / 1e3),
      t = now / 1e3
    prev = now
    elapsed += delta
    while (elapsed >= dt) {
      elapsed -= dt
      tick()
    }
    flutter(t)
    lake.material.uniforms.time.value = t
    const mix = (key, value) => T.MathUtils.lerp(previous[key], value, elapsed / dt)
    const stopping = s.done === 'goal' && delay > 0
    const time = delay + elapsed - dt
    const stop = stopping ? stopPose(s, time) : null
    const x = stop?.x ?? mix('x', s.x),
      z = stop?.z ?? mix('z', s.z),
      yaw = stop?.yaw ?? mix('heading', heading)
    const settle = stop ? 1 - T.MathUtils.smoothstep(stop.t, 0, 0.34) : 1
    const stride = mix('extension', extension) * settle,
      weight = mix('balance', balance) * settle,
      turn = mix('lean', lean) * settle
    const body = posture(s, x, z)
    const drop = stop ? 0 : Math.max(0, terrain(s, x, z).y - mix('y', s.y))
    const air = s.falling ? T.MathUtils.smoothstep(drop, 0, 0.4) : 0
    rig.position.set(x, 0.056 + body.y - drop, z)
    rig.quaternion.setFromUnitVectors(up, new T.Vector3(-body.gx, 1, -body.gz).normalize())
    rig.rotateY(yaw)
    const inverse = rig.quaternion.clone().invert()
    const bob =
      -0.085 * Math.abs(turn) -
      0.075 * Math.abs(stride) -
      0.055 * Math.hypot(body.gx, body.gz)
    actor.pose(t, delta, 0, false, false, false)
    actor.heading = actor.root.rotation.y = 0
    actor.back.position.set(0.145 * weight + 0.29 * turn, 0.65 + bob, 0.06 * Math.abs(stride))
    actor.back.rotation.set(-0.86 - bob, 0.13 * weight, -turn * 0.68 - 0.19 * weight, 'ZXY')
    actor.head.rotation.x = 0.69
    actor.head.rotation.y = turn * 0.35
    actor.head.rotation.z += 0.16 * turn
    actor.root.getObjectByName('Tail').rotation.x = 1.12
    actor.paws.forEach((p, i) => {
      const side = i % 2 ? -1 : 1
      if (i < 2) {
        const foot = skate({ extension: stride }, side)
        const ski = skis[side < 0 ? 0 : 1]
        const offset = new T.Vector3(foot.x, 0, foot.z).applyQuaternion(rig.quaternion)
        const angle = yaw + foot.yaw
        const contact = runner(s, x + offset.x, z + offset.z, angle)
        offset.y = T.MathUtils.lerp(contact.y - body.y, offset.y, air)
        ski.position.copy(offset.applyQuaternion(inverse))
        ski.quaternion.setFromEuler(new T.Euler(contact.pitch, angle, 0, 'YXZ')).premultiply(inverse)
        ski.rotateZ(-0.25 * turn)
        p.quaternion.copy(ski.quaternion)
        p.position.copy(ski.position)
        p.position.y += 0.098
      } else {
        const y = 0.68 + bob - side * turn * 0.22,
          z2 = 0.15 - side * 0.35 * stride
        p.position.set(side * 0.49 + 0.145 * weight + 0.29 * turn, y, z2)
        const pole = poles[side < 0 ? 0 : 1]
        pole.position.copy(p.position)
        pole.rotation.set(1.02 + 0.33 * stride * side - 0.25 * turn * side, 0, side * 0.22 + 0.15 * turn)
      }
    })
    $('output').textContent = (manual ? 'YOU' : 'AI') + ' \xB7 ' + (s.steps * dt).toFixed(1) + ' s'
    $('aside').textContent = s.done
      ? { goal: time < stopTime ? '' : 'Finish!', hole: 'Fell through', timeout: 'Time up' }[s.done]
      : manual
        ? '← / → lean · Space pushes on flat snow'
        : ''
    renderer.render(scene, camera)
  })
})
