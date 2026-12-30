import * as T from 'three'

const wood = '#a96a47'
const cube = new T.BoxGeometry()
function block(g, color, x, y, z, w, h, d) {
  const mesh = new T.Mesh(cube, new T.MeshStandardMaterial({ color }))
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  g.add(mesh)
  return mesh
}

const crownGreen = '#87af4b'
const leaf = new T.DodecahedronGeometry(1)
const group = () => new T.Group()
function solid(g, geo, color, x, y, z) {
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color }))
  m.position.set(x, y, z)
  g.add(m)
  return m
}
function round(g, color, x, y, z, r, h, top = r, n = 12) {
  const geo = new T.CylinderGeometry(top, r, h, n).toNonIndexed()
  geo.computeVertexNormals()
  return solid(g, geo, color, x, y, z)
}
function crown(g, color, x, y, z, w, h, d) {
  const m = solid(g, leaf, color, x, y, z)
  m.scale.set(w, h, d)
  return m
}
function put(g, model, x, z, s = 1, y = 0, angle = 0) {
  model.position.set(x, y, z)
  model.rotation.y = angle
  model.scale.setScalar(s)
  g.add(model)
  return model
}
function tree(pine = false) {
  const g = group()
  block(g, wood, 0, 0.51, 0, 0.15, 1.02, 0.15)
  if (pine) {
    for (const [y, r, c] of [
      [0.87, 0.62, '#24534b'],
      [1.32, 0.51, '#2b7054'],
      [1.72, 0.39, '#429261'],
    ])
      round(g, c, 0, y, 0, r, 1.14, 0, 7)
  } else {
    for (const [x, y, z, r, c] of [
      [-0.26, 1.06, 0.02, 0.55, '#397652'],
      [0.28, 1.16, 0.04, 0.52, '#549c55'],
      [-0.08, 1.49, -0.07, 0.57, crownGreen],
    ])
      crown(g, c, x, y, z, r, r * 0.85, r)
  }
  return g
}
export { block, put, group, tree, solid, crown, round, crownGreen, wood }
