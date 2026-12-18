import {episode,visible,prep,horizon} from './env.mjs'
import {local} from '../../little-worlds/physics.mjs'

// A command lasts three 10 Hz environment steps. Reconsider sooner than it
// takes to cross a dragon's diameter. All observations are egocentric.
export const repeat=3, width=12, count=9
const dirs=[[0,0],[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]]
const grid=(x,z)=>Math.floor((x+11)/2)*12+Math.floor((z+11)/2)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const clamp=x=>Math.max(-1,Math.min(1,x))
const buildings=[{x:0,z:-10.2,width:9,depth:2.6,yaw:0},{x:0,z:-8.57,width:3.5,depth:2.14,yaw:0}]

export function arena(seed,antiCamp=false){
  const game=episode(seed,5)
  const w=game.w,obstacles=[...w.pieces,...buildings]
  const memory=w.actors.map(a=>({dx:0,dz:0,blocked:0,wait:0,trail:[],seen:new Uint8Array(144),last:null}))
  function features(a,out,k=0){
    const m=memory[a.id],mate=w.actors[a.id^1],side=a.id<2?2:0
    const enemies=w.actors.slice(side,side+2).filter(b=>visible(w,a,b))
    if(enemies.length){
      const b=enemies.length===2&&dist(a,enemies[1])<dist(a,enemies[0])?enemies[1]:enemies[0]
      m.last={x:b.x,z:b.z,y:b.y,t:game.t}
    }
    const target=m.last&&game.t-m.last.t<21?m.last:null
    const q={x:0,z:0,y:a.y}
    for(let id=0;id<dirs.length;id++){
      const [u,v]=dirs[id]
      const f=u&&v ? .70710678 : 1
      const dx=u*f*(a.id%2?1:-1),dz=v*f
      q.x=a.x+dx*1.5;q.z=a.z+dz*1.5
      let gap=9,cover=9
      for(const p of obstacles){
        const r=local(p,q)
        if(p.stair&&r.z>1.15||a.y>=1.5)continue
        gap=Math.min(gap,r.gap)
        if(!p.stair)cover=Math.min(cover,r.gap)
      }
      const edge=11-Math.max(Math.abs(q.x),Math.abs(q.z))
      let free=Math.min(edge,gap)
      for(const b of w.actors)if(b!==a)free=Math.min(free,dist(q,b)-1.15)
      const cell=grid(q.x,q.z)
      const progress=target?clamp((dist(a,target)-dist(q,target))/1.5):0
      out[k++]=+(u===0&&v===0)
      out[k++]=clamp(free-1.15)
      out[k++]=+(free<1.05)
      out[k++]=clamp((m.dx*dx+m.dz*dz)/1.2)
      out[k++]=progress
      out[k++]=enemies.length?+visible(w,q,target):0
      out[k++]=clamp((dist(q,mate)-dist(a,mate))/1.5)
      out[k++]=clamp((edge-2)/3)
      out[k++]=clamp((cover-1)/2)
      out[k++]=+(edge>1&&!m.seen[cell])
      out[k++]=+(m.blocked>0&&a.last?.[0]===id)
      out[k++]=clamp((Math.hypot(a.x,a.z)-Math.hypot(q.x,q.z))/1.5)
    }
    const mask=game.legal(a)
    for(const x of mask)out[k++]=x
    out[k++]=+!!a.held
    out[k++]=+!!enemies.length
    out[k++]=+!!target
    out[k++]=+!!m.blocked
    out[k++]=a.y/1.8
    out[k++]=+!!m.wait
    out[k++]=game.t/horizon
    out[k++]=+(game.t<prep)
  }
  function advance(actions,fade=0,substeps=repeat,beforeTick,afterTick){
    const before=w.actors.map(a=>({x:a.x,z:a.z}))
    const active=game.t>=prep
    const rewards=[0,0,0,0]
    let score=0
    const commands=actions.map(([d,key,turn])=>[d,key,turn])
    for(let t=0;t<substeps;t++){
      beforeTick?.(t,commands)
      const hidden=game.step(commands)
      afterTick?.(t)
      score+=hidden
      for(const a of w.actors){
        const h=a.id<2
        if(active){
          const seen=w.actors.some(b=>(b.id<2)!==h&&visible(w,a,b))
          rewards[a.id]+=.5*(h?hidden:1-hidden)+.5*Number(h?!seen:seen)
        }
        commands[a.id][1]=0
      }
    }
    for(const a of w.actors){
      if(!active&&a.id>=2)continue
      const m=memory[a.id],p=before[a.id]
      m.dx=a.x-p.x;m.dz=a.z-p.z
      const [d,key,turn]=actions[a.id],stopped=Math.hypot(m.dx,m.dz)<.09
      const idle=stopped&&!d&&!key&&!turn
      m.wait=idle?m.wait+1:0
      m.blocked=stopped&&d?m.blocked+1:0
      const cell=grid(a.x,a.z)
      // A small displacement every step can still leave an agent circling
      // one corner. Check a trailing window of six decisions (1.8 seconds).
      m.trail.push(p)
      if(m.trail.length>6)m.trail.shift()
      const confined=antiCamp&&m.trail.length===6&&m.trail.every(q=>dist(q,a)<2)
      const bonus=(m.seen[cell]?0:.16*fade)-(confined ? .12 : 0)
      m.seen[cell]=1
      rewards[a.id]=rewards[a.id]/substeps+bonus-(idle ? .012 : 0)-(m.blocked>=2 ? .09 : 0)
    }
    return {rewards,score}
  }
  return {game,features,advance}
}
export const size=width*count+13
