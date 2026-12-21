import * as T from 'three'
import { random } from '../ski/env.mjs'
import { addShelf, waterColor, waveHeight } from '../ski/water.js'
import { bankStep } from './banks.mjs'

// X measures travel along the sheet, Y runs across the bay. Bend the
// moving vertices around a quarter circle, then let them fall vertically.
const vertexShader = `
  ${waveHeight}
  uniform float time, edge;
  attribute vec2 stream;
  varying vec3 surface;
  varying float bend, progress;
  flat varying float tip;
  void main(){
    float wave = waveHeight(position.xy, time);
    vec3 p = vec3(position.xy, wave);
    // Keep the wave normals in the original plane as each face rolls over.
    surface = (modelMatrix * vec4(p,1.)).xyz;
    bend = progress = 0.;
    if(stream.y > 0.){
      float radius = stream.x;
      float start = edge - (radius < .5 ? .82 : .52);
      float arc = max(0., p.x - start);
      float angle = min(arc / radius, 1.5707963);
      float vertical = arc - radius * angle;
      bend = smoothstep(start - 1.2, start + .25, p.x);
      p.x = min(p.x, start) + (radius + wave) * sin(angle);
      float drop = radius * (1. - cos(angle)) + vertical + .9 * (vertical + exp(-vertical) - 1.);
      p.z = wave * cos(angle) - drop;
      progress = drop / stream.y;
    }
    tip = progress;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
  }`

const fragmentShader = `
  ${waterColor}
  varying vec3 surface;
  varying float bend, progress;
  flat varying float tip;
  void main(){
    vec4 water = waterColor(surface);
    // Replace the submerged shelf's contribution gradually over the bend.
    vec3 blue = mix(vec3(.02,.18,.3),water.rgb,.61);
    water = mix(water,vec4(blue,1.),smoothstep(0.,.85,bend));
    // Keep a faceted outline without stretching a tip across a whole face.
    float fade = mix(progress,tip,.35);
    water.rgb = mix(water.rgb,vec3(.39,.85,.92),.46*smoothstep(.55,1.05,fade));
    water.a *= 1.-smoothstep(.82,1.09,fade);
    gl_FragColor = water;
    #include <colorspace_fragment>
  }`

function waterSurface(scene, geometry, level, edge) {
  const uniforms = { time: { value: 0 }, edge: { value: edge } }
  const lake = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
    }),
  )
  lake.rotation.x = -Math.PI / 2
  lake.position.y = level + 0.05
  scene.add(lake)
  return lake
}

// Both water bodies use the same stagger and face spacing in world units.
const jitterX = (row, id) => (row % 2 ? 0.21 : -0.21) + 0.14 * Math.sin(43 * id)
const jitterY = (id) => 0.16 * Math.sin(17 * id)

export function stillWater(scene, width, depth, level) {
  const cols = Math.round(width)
  const rows = Math.round(depth * 1.1)
  const geo = new T.PlaneGeometry(width, depth, cols, rows)
  const points = geo.attributes.position
  const indices = []
  for (let row = 1; row <= rows; row++) {
    for (let col = 1; col <= cols; col++) {
      const id = row * (cols + 1) + col
      if (row < rows && col < cols)
        points.setXY(id, points.getX(id) + jitterX(row, id), points.getY(id) + jitterY(id))
      connect(indices, row, id - cols - 2, id - 1)
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('stream', new T.BufferAttribute(new Float32Array(points.count * 2), 2))
  // The opaque bed must stay above the moving bay beneath the island.
  addShelf(scene, geo, level + 0.22)
  return waterSurface(scene, geo, level, width / 2)
}

function connect(indices, row, a, b) {
  if (row % 2) indices.push(a, b, a + 1, a + 1, b, b + 1)
  else indices.push(a, b, b + 1, a, b + 1, a + 1)
}

export function bayWater(scene, width, level, shore) {
  const start = shore[0][2] + 1.5 * bankStep
  const end = shore.at(-1)[2] - 1.5 * bankStep
  const cols = Math.round(width)
  const rows = Math.round(width * 1.1)
  const rowAt = (z) => Math.round((z / width + 0.5) * rows)
  const first = rowAt(start),
    last = rowAt(end)
  const edge = width / 2
  // Leave room for even the innermost facets to dip under the surface.
  addShelf(scene, new T.PlaneGeometry(width - 0.4, width).translate(-0.2, 0, 0), level)

  // Only rows in the channel need extra columns. The two flanking
  // rows turn tightly against the rock to form the sides of the falls.
  const geometry = new T.BufferGeometry()
  const indices = [],
    streams = [],
    lines = []
  const rand = random(915)
  for (let row = 0; row <= rows; row++) {
    const side = row === first - 1 || row === last + 1
    const falls = row >= first - 1 && row <= last + 1
    const lip = row === first || row === last
    const radius = side ? 0.26 : lip ? 1.06 : (row % 2 ? 0.8 : 1.14) + 0.22 * rand()
    const depth = falls ? 5.1 + 1.55 * rand() - (lip || side ? 0.48 : 0) : 0
    const count = cols + (falls ? 7 : 0)
    const offset = streams.length / 2
    const y = row === first ? -start : row === last ? -end : edge - (width * row) / rows
    lines.push({ offset, count, y, side, lip, falls })
    for (let col = 0; col <= count; col++) {
      streams.push(radius, depth)
      if (!row || !col) continue
      // Stop the hidden land grid before the side folds down the cliff.
      if (falls !== lines[row - 1].falls && col > cols - 2) continue
      const a = lines[row - 1].offset + col - 1,
        b = offset + col - 1
      connect(indices, row, a, b)
    }
  }
  // Close the recessed back below the shelf.
  for (let col = cols + 1; col < lines[first - 1].count; col++) {
    const a = lines[last + 1].offset + col,
      b = lines[first - 1].offset + col
    indices.push(a, b, a + 1, b, b + 1, a + 1)
  }
  const points = new T.BufferAttribute(new Float32Array((3 * streams.length) / 2), 3)
  points.setUsage(T.DynamicDrawUsage)
  geometry.setIndex(indices)
  geometry.setAttribute('position', points)
  geometry.setAttribute('stream', new T.Float32BufferAttribute(streams, 2))
  const lake = waterSurface(scene, geometry, level, edge)

  function updateWater(seconds) {
    const time = seconds * 0.25
    lake.material.uniforms.time.value = time
    const travel = time * 0.86
    const cycle = Math.floor(travel)
    const phase = travel - cycle
    for (let row = 0; row <= rows; row++) {
      const { offset, count, y, side, lip, falls } = lines[row]
      for (let col = 0; col <= count; col++) {
        // At wrap, each point inherits its neighbor's position and jitter.
        const u = Math.max(0, col - 1 + phase)
        const id = row * (cols + 1) + col - cycle
        const fade = Math.min(1, u, falls ? 1 : Math.max(0, cols - 1 - u))
        const dx = jitterX(row, id)
        const dy = !row || row === rows ? 0 : jitterY(id)
        const x = -edge + (Math.min(u, falls ? count : cols - 1) * width) / (cols - 1) + dx * fade
        let v = y + dy * fade
        if (side || lip) {
          const limit = row <= first ? -start : -end
          const target = limit + (side ? (row < first ? 0.08 : -0.08) : 0)
          v = T.MathUtils.lerp(v, target, T.MathUtils.smoothstep(x, edge - 2, edge - 0.55))
        }
        points.setXYZ(offset + col, x, v, 0)
      }
    }
    points.needsUpdate = true
  }
  updateWater(0)
  return { lake, updateWater }
}
