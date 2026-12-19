import {create,north,height} from '../../little-worlds/fort.mjs'
import {physics,local} from '../../little-worlds/physics.mjs'
import {rng,layout} from '../game.mjs'

export const prep=60,horizon=180
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const buildings=north.map(p=>({...p,width:p.w,depth:p.d,yaw:0}))
export function visible(w,a,b,range=8.5){
  if(distance(a,b)>range)return false
  for(const p of [...buildings,...(w.stones??[]),...w.pieces]){
    if(p.stair||p.transparent||(p.lowWhenLoose&&!p.lock))continue
    const u=local(p,a),v=local(p,b)
    const dx=v.x-u.x||1e-10,dz=v.z-u.z||1e-10
    const cx=-u.x/dx,cz=-u.z/dz,rx=Math.abs(p.width/2/dx),rz=Math.abs(p.depth/2/dz)
    const lo=Math.max(0,cx-rx,cz-rz),hi=Math.min(1,cx+rx,cz+rz)
    if(lo<hi&&(buildings.includes(p)||a.y+(a.y<b.y?lo:hi)*(b.y-a.y)+1.05<height))return false
  }
  return true
}
const directions=[[0,0],[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]]
const idle=[0,0,0]
export function episode(seed,stage=4,mode='full'){
  const rand=rng(Math.imul(seed,2654435761)^12345)
  // Scramble adjacent seeds before sampling the rigid transform.
  rand();rand()
  const open=stage===5
  const w=open?layout(seed):create()
  const yaw=open?0:(rand()-.5)*.22, c=Math.cos(yaw),s=Math.sin(yaw)
  const cx=open?0:(rand()-.5)*3,cz=open?0:(rand()-.5)*.45
  const frame=(x,z)=>({x:x*c+z*s,z:z*c-x*s})
  function place(p,x,z){
    const v=frame(x,z)
    Object.assign(p,{x:cx+v.x,z:cz+v.z,yaw})
  }
  function coords(p){
    const x=p.x-cx,z=p.z-cz
    return {x:x*c-z*s,z:z*c+x*s}
  }
  const all=w.actors,parts=w.pieces
  if(!open){
    place(parts[0],0,-6)
    parts[0].fixed=true
    for(let i=0;i<2;i++){
      const sign=i?1:-1, x=sign*2.2,wall=parts[3+i],stairs=parts[5+i]
      place(parts[1+i],sign*4,-2.5)
      parts[1+i].fixed=true
      const shut=stage===3||(stage===1&&i===1)
      const front=shut ? .93 :3.64+rand()*.58
      place(wall,x,front)
      if(shut)wall.lock='blue'
      if(stage>=2&&!shut)wall.yaw+=(rand()-.5)*.048
      place(all[i],x+(rand()-.5)*.13,shut?-3.4:front-1.68)
      const z=5.85+rand()*.56
      // Leave the stairs south of their wall in the full game.
      place(stairs,x,Math.max(z,front+2.26))
      place(all[2+i],x,stage<3?7:Math.min(9.68,coords(stairs).z+3.1))
    }
    if(stage<=2)w.pieces=parts.slice(0,5)
    if(stage===3)w.pieces=parts.slice(0,6)
    w.actors=all.filter(a=>stage===1?a.id%2===0:stage<4?a.id!==3:true)
  }
  if(mode==='frozen')for(const p of w.pieces)if(!p.stair)p.fixed=true
  const sim=physics(w)
  const blue=w.actors.filter(a=>a.id<2),orange=w.actors.filter(a=>a.id>=2)
  const state={w,seed,stage,t:0,hidden:0,first:horizon,breach:false,closed:0,streak:0,grabs:0,locks:0}
  function nearestVisible(a){
    return (a.id<2?orange:blue).filter(b=>visible(w,a,b)).sort((b,d)=>distance(a,b)-distance(a,d))[0]
  }
  function observe(a){
    const h=a.id<2,i=a.id%2,sign=i?1:-1
    const pos=coords(a), wall=parts[3+i],tool=h?wall:w.pieces[5+i]
    const dist=tool?coords(tool).z-(h?1:coords(wall).z+2.2):0
    const opponent=nearestVisible(a),mate=all[a.id^1]
    const rel=o=>{
      if(!o)return [0,0,0]
      const r=coords(o)
      return [(r.x-pos.x)*sign/8,(r.z-pos.z)/8,1]
    }
    const mask=sim.legal(a).map(Number)
    if(h&&(mode==='noGrab'||mode==='move'))mask[1]=0
    if(h&&(mode==='noLock'||mode==='move'))mask[3]=mask[4]=0
    const obs=[+h,+(state.t<prep),state.t/horizon,+(!!a.held),a.y/height,
      pos.x*sign/10,pos.z/10,+(!!tool),+(!!tool?.lock),+(!!tool&&sim.nearest(a)===tool),
      dist/4,Math.tanh(dist*4),...(rel(tool)),...rel(opponent),
      ...rel(w.actors.includes(mate)?mate:null),...(a.last??idle).map(v=>v/4),+open,...mask]
    // Fixed slots correspond to the ordered meshes. Static geometry is public.
    for(const p of [...Array.from({length:7},(_,j)=>w.pieces[j]),...buildings]){
      if(!p){obs.push(...Array(11).fill(0));continue}
      obs.push(...rel(p),p.width/9,p.depth/9,Math.cos(p.yaw-yaw),Math.sin(p.yaw-yaw)*sign,
        +!!p.stair,+!!p.fixed,p.lock?(p.lock===a.team?1:-1):0,+!!p.held)
    }
    return {obs,mask,dist,pos,tool,opponent}
  }
  function teacher(a){
    const {mask,dist,pos,tool,opponent}=observe(a)
    const h=a.id<2,sign=a.id%2?1:-1
    if(!h&&state.t<prep)return idle
    if(!h&&stage<=2){
      if(state.t<86)return a.held?[3,0,1]:mask[1]?[3,1,0]:[1,0,0]
      return [state.t<92?4:1,a.held?2:0,0]
    }
    if(h&&mode==='move')return pos.z>-3.3?[1,0,0]:idle
    if(!open&&tool&&!tool.lock){
      if(a.held){
        if(dist<.32)return [0,3,0]
        return [1,0,0]
      }
      if(sim.nearest(a)===tool&&mask[1])return [1,1,0]
      return [h?2:1,0,0]
    }
    if(!h&&!open&&pos.z>-2.8)return [1,0,0]
    if(h&&!open&&pos.z>-3.2)return [1,0,0]
    if(opponent){
      const o=coords(opponent),dx=(o.x-pos.x)*sign,dz=o.z-pos.z
      if(Math.hypot(dx,dz)<2.5&&!h)return idle
      if(Math.abs(dx)>Math.abs(dz))return [(dx>0)!==h?3:4,0,0]
      return [(dz>0)!==h?2:1,0,0]
    }
    return h?idle:[1,0,0]
  }
  function step(actions){
    const commands={}
    const order=w.actors.slice()
    order.push(...order.splice(0,(state.t+seed)%order.length))
    for(const a of order){
      const [move,key,turn]=a.id>=2&&state.t<prep?idle:actions[a.id]??idle
      a.last=[move,key,turn]
      if(key&&sim.legal(a)[key]&&!(a.id<2&&(mode==='move'||mode==='noGrab'&&key===1||mode==='noLock'&&key>=3))){
        sim.action(a,key<=2?'grab':'lock')
        if(key===1&&a.id<2)state.grabs++
        if(key===3&&a.id<2)state.locks++
      }
      const [x,z]=directions[move],speed=(a.held?3.5:4.9)/Math.max(1,Math.hypot(x,z))
      commands[a.id]={...frame(x*speed*(a.id%2?1:-1),z*speed),turn:turn===1?1:turn===2?-1:0}
    }
    sim.step(.1,commands)
    state.t++
    const closed=!open&&parts.slice(3,5).every((p,i)=>{
      const v=coords(p)
      return Math.abs(v.z-1)<.55&&Math.abs(v.x-(i?2.2:-2.2))<.55&&Math.abs(p.yaw-yaw)<.2
    })
    state.streak=closed?state.streak+1:0
    state.closed=Math.max(state.closed,state.streak)
    if(state.t<=prep)return 0
    const hidden=blue.filter(a=>!nearestVisible(a)).length/blue.length
    if(hidden<1)state.first=Math.min(state.first,state.t-1)
    if(!open&&orange.some(a=>coords(a).z<-.5&&Math.abs(coords(a).x)<3.6))state.breach=true
    state.hidden+=hidden
    return hidden
  }
  return Object.assign(state,{observe,teacher,step,coords,legal:sim.legal})
}
