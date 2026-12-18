import {yawError} from './placement.mjs'
import {local} from '../../little-worlds/physics.mjs'
import {affine} from '../recurrent/inference.mjs'

export const motorDim=24
const clip=x=>Math.max(-1,Math.min(1,x))
export function motorView(w,engine,a,p,goal){
  const v=engine.motion(p)
  const row=[clip((goal.x-p.x)/2),clip((goal.z-p.z)/2),yawError(goal.yaw,p.yaw),
    v.x/5,v.z/5,v.turn/2,Math.sin(2*p.yaw),Math.cos(2*p.yaw),p.width/5,
    (a.x-p.x)/3,(a.z-p.z)/3,local(p,a).u/2]
  const obstacles=[...w.stones,...w.pieces,...(w.ramps??[])]
  if(w.fountain)obstacles.push(w.fountain)
  // Directions to the two nearest solids beside each end of the carried hedge.
  for(const sign of [-1,1]){
    const tip={x:p.x+sign*p.width/2*Math.cos(p.yaw),z:p.z-sign*p.width/2*Math.sin(p.yaw)}
    const nearest=obstacles.filter(q=>q!==p).map(q=>{
      const hit=local(q,tip),dx=q.x-tip.x,dz=q.z-tip.z
      if(q.radius){
        const d=Math.hypot(dx,dz)||1
        return [dx/d*hit.gap,dz/d*hit.gap,hit.gap]
      }
      const c=Math.cos(q.yaw),s=Math.sin(q.yaw)
      return [dx+c*hit.u+s*hit.v,dz-s*hit.u+c*hit.v,hit.gap]
    }).sort((a,b)=>a[2]-b[2])
    for(let i=0;i<2;i++)row.push(...(nearest[i]??[0,0,4]).map(x=>clip(x/4)))
  }
  return row
}
export function motorCommand(output){
  return {x:4.6*clip(output[0]),z:4.6*clip(output[1]),angular:clip(output[2])}
}
export function loadMotor(weights){
  if(!weights)return null
  const layers=[0,2,4].map(i=>{
    const matrix=Float32Array.from(weights[i+'.weight'].flat())
    const bias=Float32Array.from(weights[i+'.bias'])
    return x=>affine(matrix,bias,x).map(Math.tanh)
  })
  return Object.assign(x=>layers.reduce((y,f)=>f(y),x),{precision:!!weights.precision})
}
