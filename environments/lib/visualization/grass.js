import * as T from 'three'
import { random } from '../util/random.mjs'
import { boardWidth } from '../sim/grid.mjs'

// Draw the whole lawn once. The large patches and a few small flecks
// share a world-space map, including the small wedges along the bay.
export function lawnTexture(turf) {
  const canvas = document.createElement('canvas')
  const size = (canvas.width = canvas.height = 1536)
  const ctx = canvas.getContext('2d')
  const rand = random(314)
  ctx.fillStyle = turf
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 35; i++) {
    const x = rand() * size,
      z = rand() * size,
      r = 50 + rand() * 240
    const wash = ctx.createRadialGradient(x, z, 0, x, z, r)
    const color = i % 2 ? '#6ba250' : '#d5df80'
    wash.addColorStop(0, color + '20')
    wash.addColorStop(1, color + '00')
    ctx.fillStyle = wash
    ctx.fillRect(x - r, z - r, 2 * r, 2 * r)
  }
  for (let i = 0; i < 1700; i++) {
    const x = rand() * size,
      z = rand() * size
    ctx.fillStyle = i % 2 ? '#64934d38' : '#f3f5a443'
    ctx.fillRect(x, z, 2 + rand() * 5, 1 + rand() * 2)
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function lawn(vertices, turf, ramp, deckLength, edgeY = -Infinity) {
  const map = turf?.isTexture ? turf : lawnTexture(turf)
  const geo = new T.BufferGeometry()
  const uv = []
  for (let i = 0; i < vertices.length; i += 3) {
    // Unfold vertical grass faces into the same map so the flecks keep
    // their scale as the lawn wraps over the edge.
    const drop = Math.max(0, edgeY - vertices[i + 1])
    const scale = 1 + drop / (boardWidth / 2)
    uv.push(0.5 + vertices[i] * scale / boardWidth, 0.5 - vertices[i + 2] * scale / boardWidth)
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  // Ski lights the parent ramp, even when extra triangles are necessary
  // along a cut. Keep the separate cliff lip and lagoon on their own normals.
  const colors = new Float32Array(vertices.length).fill(1)
  const shade = new T.Color('#e1f3dc')
  if (ramp)
    for (let i = 0; i < deckLength; i += 9) {
      const x = (vertices[i] + vertices[i + 3] + vertices[i + 6]) / 3
      const z = (vertices[i + 2] + vertices[i + 5] + vertices[i + 8]) / 3
      const { gx, gz } = ramp(x, z)
      const length = Math.hypot(gx, 1, gz)
      for (let k = i; k < i + 9; k += 3) {
        geo.attributes.normal.setXYZ(k / 3, -gx / length, 1 / length, -gz / length)
        if (length > 1.000001) shade.toArray(colors, k)
      }
    }
  // On the shaded side of a cliff the sun cannot separate the facets.
  // Give each triangle a little more sky light as it tilts upward.
  if (Number.isFinite(edgeY)) {
    for (let i = deckLength; i < vertices.length; i += 9) {
      if (Math.min(vertices[i + 1], vertices[i + 4], vertices[i + 7]) >= edgeY) continue
      const tilt = geo.attributes.normal.getY(i / 3)
      colors.fill(Math.max(0.54, Math.min(1, 0.72 + 0.72 * tilt)), i, i + 9)
    }
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  const grass = new T.Mesh(geo, new T.MeshStandardMaterial({ map, vertexColors: true }))
  grass.receiveShadow = true
  return grass
}
