import * as T from 'three'
import { box, group } from './models.js'

const cap = new T.SphereGeometry(0.063, 10, 7)
const paint = new T.MeshStandardMaterial({
  color: '#bd2032',
  flatShading: true,
})
const fabric = new T.MeshStandardMaterial({
  color: '#ed1728',
  side: T.DoubleSide,
  roughness: 0.95,
})

export function redPennant(scene, dx = 1, dz = -1) {
  const post = group(scene)
  post.rotation.y = -0.32
  box(post, '#bd2032', 0, 1.24, 0, 0.075, 2.48, 0.075, 0.025)
  const finial = new T.Mesh(cap, paint)
  finial.position.y = 2.49
  post.add(finial)
  const geo = new T.PlaneGeometry(1, 1, 12, 1)
  const cloth = new T.Mesh(geo, fabric)
  cloth.position.y = 2.04
  post.add(cloth)
  return { post, dx, dz, geo, length: 1.13, wave: 1 }
}

export function flutter(flags, time) {
  const wind = time * 4.8 + 0.55 * Math.sin(time * 1.8)
  for (const { geo, dx, dz, canada, length, wave } of flags) {
    const { position, uv } = geo.attributes
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        phase = wind - u * 6.4 + 0.45 * dx + 0.28 * dz
      position.setXYZ(
        i,
        -length * u,
        (uv.getY(i) - 0.5) * (canada ? 1.27 : 0.77 * (1 - u)) +
          u * (0.07 * Math.sin(phase) - 0.05),
        wave * u * (0.17 * Math.sin(phase) + 0.055 * Math.sin(phase * 2)),
      )
    }
    position.needsUpdate = true
    geo.computeVertexNormals()
  }
}
