import * as T from 'three'
import { random } from '../ski/env.mjs'
import { boardWidth } from './env.mjs'

// Draw the whole lawn once. The large patches and the individual blades
// share a world-space map, including the small wedges along the bay.
export function lawn(vertices) {
  const canvas = document.createElement('canvas')
  const size = (canvas.width = canvas.height = 1536)
  const ctx = canvas.getContext('2d')
  const rand = random(314)
  ctx.fillStyle = '#a9cc77'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 115; i++) {
    const x = rand() * size,
      z = rand() * size,
      r = 50 + rand() * 240
    const wash = ctx.createRadialGradient(x, z, 0, x, z, r)
    const color = i % 2 ? '#6ba250' : '#d5df80'
    wash.addColorStop(0, color + '50')
    wash.addColorStop(1, color + '00')
    ctx.fillStyle = wash
    ctx.fillRect(x - r, z - r, 2 * r, 2 * r)
  }
  for (let i = 0; i < 8500; i++) {
    const x = rand() * size,
      z = rand() * size
    ctx.fillStyle = i % 2 ? '#64934d55' : '#f3f5a46b'
    ctx.fillRect(x, z, 2 + rand() * 5, 1 + rand() * 2)
  }
  for (let i = 0; i < 760; i++) {
    const x = rand() * size,
      z = rand() * size,
      h = 4 + rand() * 6
    ctx.fillStyle = i % 3 ? '#65974c91' : '#f3f7a994'
    ctx.beginPath()
    ctx.moveTo(x, z)
    ctx.lineTo(x - h * 0.58, z - h * 0.82)
    ctx.lineTo(x + h * 0.22, z - h * 0.32)
    ctx.lineTo(x + h * 0.66, z - h)
    ctx.lineTo(x + h * 0.61, z)
    ctx.fill()
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const geo = new T.BufferGeometry()
  const uv = []
  for (let i = 0; i < vertices.length; i += 3)
    uv.push(0.5 + vertices[i] / boardWidth, 0.5 - vertices[i + 2] / boardWidth)
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const grass = new T.Mesh(geo, new T.MeshStandardMaterial({ map }))
  grass.receiveShadow = true
  return grass
}
