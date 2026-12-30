import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const materials=new Map(), shapes=new Map()
export function group(parent,x=0,y=0,z=0){
  const g=new T.Group()
  g.position.set(x,y,z)
  parent.add(g)
  return g
}
function solid(g,geo,c,x,y,z){
  if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.78}))
  const m=new T.Mesh(geo,materials.get(c))
  m.position.set(x,y,z)
  m.castShadow=m.receiveShadow=true
  g.add(m)
  return m
}
export function box(g,c,x,y,z,w,h,d,r=.045){
  const key=[w,h,d,r].join()
  if(!shapes.has(key))shapes.set(key,new RoundedBoxGeometry(w,h,d,2,r))
  return solid(g,shapes.get(key),c,x,y,z)
}
