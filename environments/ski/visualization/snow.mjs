import { divisions, terrain } from '../../lib/sim/terrain.mjs'
export { divisions }
import { cellSize } from '../../lib/sim/grid.mjs'
import { channel } from '../sim/course.mjs'

// Erode a strip of neighboring snow, keeping the lake collision boundary fixed.
// Use the nearest bank only so adjoining cuts never double the depth.
// Align the single bevel with two rows of snow mesh vertices.
export const bankWidth=cellSize*2/divisions,bankDepth=.36
export function snowHeight(s,x,z){
  let distance=bankWidth
  for(const o of s.obstacles){
    if(o.type!=='hole')continue
    const a=Math.max(0,Math.abs(x-o.x)-o.r)
    const b=Math.max(0,Math.abs(z-o.z)-o.r)
    if(a<distance&&b<distance)distance=Math.min(distance,Math.hypot(a,b))
  }
  for(const cut of s.cuts){
    const u=(x-cut.x)*cut.sx,v=(z-cut.z)*cut.sz
    if(u>=0&&v>=0)distance=Math.min(distance,Math.max(0,u+v-channel)*Math.SQRT1_2)
  }
  const t=1-distance/bankWidth
  return terrain(s,x,z).y-bankDepth*t
}

// Fit the runner to the snow, keeping the base clear of convex ridges.
export function runner(s,x,z,angle){
  const dx=Math.sin(angle),dz=Math.cos(angle)
  const sample=t=>snowHeight(s,x+t*dx,z+t*dz)
  const slope=(sample(.9)-sample(-.9))/1.8
  let y=-Infinity
  for(let i=-4;i<=4;i++){
    const t=i*.225
    y=Math.max(y,sample(t)-slope*t)
  }
  return {y,pitch:-Math.atan(slope)}
}

// Use a wider footprint for the torso than for the skis.
export function posture(s,x,z){
  const h=(a,b)=>snowHeight(s,x+a,z+b)
  const left=h(-1,0),right=h(1,0),front=h(0,1),back=h(0,-1)
  return {gx:(right-left)/2,gz:(front-back)/2,y:(left+right+front+back+4*h(0,0))/8}
}
