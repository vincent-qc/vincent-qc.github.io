import {speeds,extra,compass,clear,context,forecast} from './tactics.mjs'
import {create, north, limit, move, act, nearby, height} from '../little-worlds/fort.mjs'

export function rng(seed){
  let n=seed|0
  return ()=>{n=(Math.imul(n,1664525)+1013904223)|0;return (n>>>0)/4294967296}
}
export const prep=12, ticks=72, dt=1/6
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function layout(seed,legacy=false){
  const margin=legacy ? .7 : 1.05
  const random=rng(seed), w=create(), placed=[...north]
  // Keep the arena's existing meshes, rotating their collision boxes with them.
  for(const [i,p] of w.pieces.entries()){
    p.angle=Math.floor(random()*4)
    if(p.angle%2)[p.w,p.d]=[p.d,p.w]
    if(i===0||i===1)p.fixed=true
    let tries=0
    do{
      if(++tries>200)return layout(seed+1000000,legacy)
      p.x=(random()*2-1)*(limit-p.w/2-.6)
      p.z=(random()*2-1)*(limit-p.d/2-.6)
    }while(placed.some(q=>Math.abs(q.x-p.x)<(p.w+q.w)/2+1.2&&Math.abs(q.z-p.z)<(p.d+q.d)/2+1.2))
    placed.push(p)
  }
  for(const a of w.actors){
    let tries=0
    do{
      if(++tries>200)return layout(seed+1000000,legacy)
      a.x=random()*20-10
      a.z=(2+random()*8)*(a.id<2?-1:1)
    }while(placed.some(q=>Math.abs(q.x-a.x)<q.w/2+margin&&Math.abs(q.z-a.z)<q.d/2+margin))
    a.x0=a.x;a.z0=a.z
    placed.push({...a,w:legacy?1.6:3.4,d:legacy?1.6:3.4})
  }
  w.legacy=legacy
  w.clearance=legacy ? .46 : 1.02
  w.tick=0;w.hidden=0
  return w
}
// Clip the line joining eye positions against an axis-aligned blocker.
function blocked(a,b,p){
  const dx=b.x-a.x||1e-10,dz=b.z-a.z||1e-10
  const x=(p.x-a.x)/dx,z=(p.z-a.z)/dz
  const u=Math.abs(.5*p.w/dx),v=Math.abs(.5*p.d/dz)
  const near=Math.max(0,x-u,z-v),far=Math.min(1,x+u,z+v)
  if(near>=far)return false
  const t=a.y<b.y?near:far
  return a.y+(b.y-a.y)*t+1.05<height
}
export function sees(w,a,b){
  if(!w.legacy&&distance(a,b)>8.5)return false
  for(const p of north)if(blocked(a,b,p))return false
  for(const p of w.pieces)if(!p.stair&&blocked(a,b,p))return false
  return true
}
const directions=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)])
directions.push([0,0])
export const features=['sightlines','nearest','other','teammate','momentum','height','edge','motion','carry','cover','stair','stay',...extra]
function decide(w,a,weights){
  const h=a.id<2, mate=w.actors[a.id^1], b=w.actors[h?2:0], c=w.actors[h?3:1]
  const speed=(w.legacy?(h?3:3.6):speeds[Number(!h)])*dt
  const ctx=weights.length>12?context(w,a,b,c,blocked):null
  const p=nearby(w,a)
  const canGrab=p&&!p.fixed&&!p.lock&&!p.held&&a.y===0
  const tmp={...a}
  let best=-Infinity,choice,escape,bestEscape=-Infinity
  // Score one-step counterfactuals with the actual browser collision routine.
  for(let carry=0;carry<=(canGrab?1:0);carry++){
    if(carry&&act(w,a,'grab',p)!=='Holding')break
    for(const [dx,dz] of (w.legacy?directions:compass)){
      if(carry&&!dx&&!dz)continue
      const px=p?.x,pz=p?.z
      move(w,a,dx*speed,dz*speed,dt)
      const x=a.x-tmp.x,z=a.z-tmp.z
      const d1=distance(a,b),d2=distance(a,c)
      let cover=10,stair=10
      for(const q of w.pieces){
        const gap=Math.max(Math.abs(q.x-a.x)-q.w/2,Math.abs(q.z-a.z)-q.d/2)
        if(q.stair)stair=Math.min(stair,gap)
        else cover=Math.min(cover,gap)
      }
      const score=!w.legacy&&!clear(w,a)?-Infinity:weights[0]*(Number(sees(w,a,b))+Number(sees(w,a,c)))+
        weights[1]*Math.min(d1,d2)+weights[2]*Math.max(d1,d2)+
        weights[3]*Math.min(5,distance(a,mate))+
        weights[4]*(x*(a.mx||0)+z*(a.mz||0))+weights[5]*a.y+
        weights[6]*Math.max(0,Math.abs(a.x)-8,Math.abs(a.z)-8)+
        weights[7]*Math.hypot(x,z)+weights[8]*carry+
        weights[9]*Math.min(3,cover)+weights[10]*Math.min(3,stair)+weights[11]*(!dx&&!dz)+(ctx?forecast(w,a,ctx,weights,x,z,sees):0)
      if(score>best){best=score;choice={dx:dx*speed,dz:dz*speed,p:carry?p:null}}
      // If the last decision stalled, favor a clear route. One stationary
      // tick still lets an actor brake before changing direction.
      if(!w.legacy&&tmp.speed<.3&&x*x+z*z>speed*speed*.6&&score>bestEscape){
        bestEscape=score
        escape={dx:dx*speed,dz:dz*speed,p:carry?p:null}
      }
      if(carry){p.x=px;p.z=pz}
      Object.assign(a,tmp)
      if(carry)a.held=p
    }
    if(carry)act(w,a,'grab')
  }
  if(h&&!sees(w,a,b)&&!sees(w,a,c))return choice
  return escape??choice
}
export function step(w,blue,orange){
  for(const a of w.actors){a.x0=a.x;a.z0=a.z}
  let reversals=0,pace=0
  for(const a of w.actors){
    if(a.id>=2&&w.tick<prep)continue
    const {dx,dz,p}=decide(w,a,a.id<2?blue:orange)
    const x=a.x,z=a.z
    if(p)act(w,a,'grab',p)
    move(w,a,dx,dz,dt)
    if((a.mx||0)*(a.x-x)+(a.mz||0)*(a.z-z)<-1)reversals+=a.id<2?1:-1
    pace+=(a.id<2?1:-1)*a.speed/speeds[Number(a.id>=2)]
    a.mx=(a.x-x)/dt;a.mz=(a.z-z)/dt
    if(a.held)act(w,a,'grab')
  }
  if(w.tick++<prep)return 0
  let visible=0,proximity=0
  for(const a of w.actors.slice(0,2)){
    let count=0,d=32
    for(const b of w.actors.slice(2)){
      if(sees(w,a,b))count++
      d=Math.min(d,distance(a,b))
    }
    if(count)visible++
    proximity+=Math.max(0,1-d/16)
  }
  w.visible=visible
  w.hidden+=2-visible
  if(!w.legacy)return 1-visible/2-.045*reversals+.045*pace
  return .8*(1-visible/2)+.2*(1-proximity/2)
}
export function play(seed,blue,orange){
  const w=layout(seed)
  let reward=0
  for(let i=0;i<ticks;i++)reward+=step(w,blue,orange)
  return [reward/(ticks-prep),w.hidden/((ticks-prep)*2)]
}
