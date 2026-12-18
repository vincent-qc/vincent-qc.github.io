import {limit,north} from '../../little-worlds/fort.mjs'
export const rays=128,scanDim=69,scanCommands=13
const step=2*Math.PI/rays
const directions=Array.from({length:rays},(_,i)=>[Math.cos(i*step),Math.sin(i*step)])
const hall=north.map(p=>({...p,width:p.w,depth:p.d,yaw:0,fixed:true}))

// Cast against visible foliage, not the smaller contact shapes. Loose hedges
// return a range but do not count as secure cover. Ramps and water are see-through.
export function scan(w,a,center){
  const bound=w.limit??limit
  const sign=Math.sign(center.x),cx=sign*5.45,cz=-5.05
  const solids=[...w.pieces,...w.stones,...hall].map((p,id)=>{
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),dx=p.x-a.x,dz=p.z-a.z
    return {id,c,s,x:dx*c-dz*s,z:dx*s+dz*c,u:p.width/2,v:p.depth/2,
      kind:p.fixed ? .5 : 0,locked:!!(p.fixed||p.lock)}
  })
  function cast(dx,dz){
    const edge=Math.min((Math.sign(dx||1)*bound-a.x)/(dx||1e-12),(Math.sign(dz||1)*bound-a.z)/(dz||1e-12))
    let near=edge,block=Infinity,id=-1,kind=1,lock=1
    for(const q of solids){
      const x=dx*q.c-dz*q.s||1e-12,z=dx*q.s+dz*q.c||1e-12
      const tx=q.x/x,tz=q.z/z,rx=Math.abs(q.u/x),rz=Math.abs(q.v/z)
      const lo=Math.max(0,tx-rx,tz-rz)
      if(lo>=Math.min(tx+rx,tz+rz))continue
      if(lo<near){near=lo;kind=q.kind;lock=+q.locked}
      if(q.locked&&lo<block){block=lo;id=q.id}
    }
    const tx=(cx+Math.sign(dx||1)*2.55-a.x)/(dx||1e-12)
    const tz=(cz+Math.sign(dz||1)*2.35-a.z)/(dz||1e-12)
    const inside=Math.abs(a.x-cx)<2.55&&Math.abs(a.z-cz)<2.35
    const depth=inside?Math.min(tx,tz):4.5
    const slot=tx<tz?(dx*sign>0?3:1):(dz>0?0:2)
    return {near,kind,lock,id,slot,depth,open:block>Math.min(edge,depth+.8)}
  }
  const hits=directions.map(([x,z])=>cast(x,z))
  const row=new Float32Array(rays*4),gaps=Array(4).fill(null)
  let exposed=0,run=null
  function add(hit,angle,width){
    if(!hit.open){run=null;return}
    exposed+=width
    if(!run||run.slot!==hit.slot)run={slot:hit.slot,start:angle,width:0}
    run.width+=width
    if(!gaps[hit.slot]||gaps[hit.slot].width<run.width)gaps[hit.slot]=run
  }
  // Start at a closed interval or a face change so openings wrapping 2π
  // are measured once. Refine transitions between distinct occluders.
  const start=Math.max(0,hits.findIndex((h,i)=>!h.open||h.slot!==hits[(i+rays-1)%rays].slot))
  for(let k=start;k<start+rays;k++){
    const j=k%rays,h=hits[j],b=hits[(j+1)%rays],offset=j*4
    row[offset]=h.near/24;row[offset+1]=h.kind;row[offset+2]=h.lock
    const n=h.id!==b.id||h.open!==b.open?8:1
    for(let t=0;t<n;t++){
      const angle=(k+t/n)*step
      const hit=t?cast(Math.cos(angle),Math.sin(angle)):h
      if(hit.open)row[offset+3]+=1/n
      add(hit,angle,step/n)
    }
  }
  const goals=gaps.map(g=>{
    if(!g)return null
    const angle=g.start+g.width/2,dx=Math.cos(angle),dz=Math.sin(angle),h=cast(dx,dz)
    const vertical=g.slot%2===1
    const clamp=(x,r)=>Math.max(-r,Math.min(r,x))
    return {slot:g.slot,ray:Math.floor(angle/step)%rays,width:g.width/(2*Math.PI),
      x:vertical?cx+(g.slot===1?-sign:sign)*2.55:cx+clamp(a.x+dx*h.depth-cx,1.45),
      z:vertical?cz+clamp(a.z+dz*h.depth-cz,1.3):cz+(g.slot===0?2.35:-2.35),
      yaw:vertical?Math.PI/2:0}
  })
  return {row,goals,exposed:exposed/(2*Math.PI)}
}
