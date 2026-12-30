import * as T from 'three'

// Reuse one burst across runs. The crown opens into a thin sheet, then
// breaks into droplets with staggered launch times and ballistic arcs.
export function createSplash(scene, level) {
  const burst = new T.Group()
  scene.add(burst)
  burst.visible = false
  const geometry = new T.IcosahedronGeometry(1)
  const foam = new T.MeshStandardMaterial({ color: 0xf2ffff, flatShading: true })
  const blue = new T.MeshStandardMaterial({ color: 0x69e4fa, flatShading: true })
  const drops = Array.from({ length: 30 }, (_, i) => {
    const drop = new T.Mesh(geometry, i % 3 ? foam : blue)
    burst.add(drop)
    const angle = i * 2.4
    const speed = 1.1 + ((i * 7) % 11) * 0.16
    return {
      drop,
      dx: Math.cos(angle) * speed,
      dz: Math.sin(angle) * speed,
      vy: 2.8 + ((i * 11) % 17) * 0.19,
      lag: (i % 5) * 0.025,
      radius: 0.045 + (i % 4) * 0.021,
    }
  })
  const sheet = new T.CylinderGeometry(1, 0.48, 1, 40, 1, true)
  const points = sheet.attributes.position
  for (let i = 0; i <= 40; i++) {
    const a = (i * Math.PI) / 20
    points.setY(i, 0.14 + 0.27 * Math.sin(10 * a) + 0.16 * Math.cos(3 * a))
  }
  sheet.translate(0, 0.5, 0)
  sheet.computeVertexNormals()
  const crown = new T.Mesh(
    sheet,
    new T.MeshStandardMaterial({
      color: 0x9cefff,
      flatShading: true,
      side: T.DoubleSide,
    }),
  )
  burst.add(crown)
  const rings = [0, 1].map(() => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.93, 1, 32),
      new T.MeshBasicMaterial({ color: 0xeaffff, transparent: true, depthWrite: false }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.renderOrder = 2
    burst.add(ring)
    return ring
  })
  return (x, z, age) => {
    burst.visible = age >= 0 && age < 1.55
    if (!burst.visible) return
    burst.position.set(x, level + 0.05, z)
    const spread = 0.35 + 1.65 * age
    crown.visible = age < 0.5
    crown.position.y = -0.12
    crown.scale.set(spread, Math.max(0.001, 20 * age * (0.5 - age)), spread)
    for (const { drop, dx, dz, vy, lag, radius } of drops) {
      const t = age - lag
      const y = t * (vy - 5.8 * t)
      drop.visible = t >= 0 && y >= 0
      if (!drop.visible) continue
      drop.position.set(dx * (0.13 + t), y, dz * (0.13 + t))
      drop.scale.set(radius, radius * (1 + 0.2 * Math.abs(vy - 11.6 * t)), radius)
      drop.rotation.set(dz * t, 0, -dx * t)
    }
    rings.forEach((ring, i) => {
      const t = (age - 0.19 * i) / 1.32
      ring.visible = t >= 0 && t < 1
      ring.position.y = 0.055
      ring.scale.setScalar(0.32 + 2.15 * t)
      ring.material.opacity = 0.95 * (1 - t)
    })
  }
}
