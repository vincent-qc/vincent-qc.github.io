import * as T from 'three'

// Bake the local transforms and material colors of one rigid part into a single draw.
export function batch(root,cast=true){
  root.updateWorldMatrix(true,true)
  const inverse=root.matrixWorld.clone().invert()
  const positions=[], normals=[], colors=[]
  const p=new T.Vector3(), normal=new T.Vector3()
  root.traverse(m=>{
    if(!m.geometry?.attributes.position)return
    const matrix=inverse.clone().multiply(m.matrixWorld)
    const rotation=new T.Matrix3().getNormalMatrix(matrix)
    const {index,attributes:{position,normal:n}}=m.geometry
    const color=m.material.color
    for(let j=0;j<(index?.count??position.count);j++){
      const i=index?index.getX(j):j
      p.fromBufferAttribute(position,i).applyMatrix4(matrix)
      normal.fromBufferAttribute(n,i).applyNormalMatrix(rotation)
      positions.push(p.x,p.y,p.z)
      normals.push(normal.x,normal.y,normal.z)
      colors.push(color.r,color.g,color.b)
    }
  })
  const geo=new T.BufferGeometry()
  for(const [name,data] of [['position',positions],['normal',normals],['color',colors]])
    geo.setAttribute(name,new T.Float32BufferAttribute(data,3))
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.8}))
  mesh.castShadow=cast
  mesh.receiveShadow=true
  root.clear().add(mesh)
  return mesh
}
