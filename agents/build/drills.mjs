import {create} from '../../little-worlds/fort.mjs'
import {physics,local,core} from '../../little-worlds/physics.mjs'
import {clearance} from './arena.mjs'
import {rng} from '../game.mjs'
import {motorCommand,motorView,loadMotor} from './motor.mjs'
import {yawError} from './placement.mjs'
import {createInterface} from 'node:readline'

function drill(seed,stage){
  const r=rng(Math.imul(seed,72979)),noise=()=>r()*2-1
  const w=create(),a=w.actors[0]
  w.actors=[a];w.stones=[]
  const width=stage===4?2.6+r()*1.5:4.1
  const angle=stage===4?noise()*Math.PI:Math.floor(r()*4)*Math.PI/2
  const c=Math.cos(angle),s=Math.sin(angle),side=noise()<0?-1:1
  const point=(x,z)=>({x:x*c+z*s,z:-x*s+z*c})
  const goal={x:0,z:0,yaw:angle}
  function wall(u,v,yaw=0,length=3){
    w.stones.push({...point(u,v),width:length,depth:.95,yaw:angle+yaw,fixed:true})
  }
  const kind=stage===4?1+Math.floor(r()*3):stage
  if(kind===1)wall(width/2+1.43,0)
  if(kind===2)wall(width/2-.475,-side*(1.5+.40),Math.PI/2)
  if(kind===3)for(const sign of [-1,1])wall(sign*(width/2+.41),0,Math.PI/2)
  if(stage===4)wall(noise()*2,-side*4,noise(),2)
  const yaw=angle+noise()*(stage===4?1.45:.6)
  const p={...point(kind===1?-r()*3:noise()*.65,side*(1.75+r()*2.5)),yaw,w:width,d:.95,width,depth:.95,lightweight:true,angle:0,held:null,lock:null}
  const u=noise()*.3*width
  a.x=p.x+side*1.7*Math.sin(yaw)+u*Math.cos(yaw)
  a.z=p.z+side*1.7*Math.cos(yaw)-u*Math.sin(yaw)
  const [cw,cd]=core(p)
  if(w.stones.some(q=>local(q,a).gap<1.15||clearance({...p,width:cw,depth:cd},q)<0))return drill(seed+1000003,stage)
  w.pieces=[p]
  const sim=physics(w)
  if(sim.action(a,'grab',undefined,p)!=='Holding')throw Error('Invalid exercise grip')
  const error=()=>Math.hypot(p.x,p.z)+1.4*Math.abs(yawError(angle,p.yaw))
  return {w,a,p,goal,sim,error}
}
function expert(x){
  const dx=x[0]*2,dz=x[1]*2,d=Math.hypot(dx,dz)||1
  const speed=Math.min(.98,d*.91)
  return [speed*dx/d-.1*x[3],speed*dz/d-.1*x[4],Math.max(-1,Math.min(1,2.5*x[2]-.19*x[5]))]
}
for await(const line of createInterface({input:process.stdin})){
  const {start,n,stage,weights,std=0}=JSON.parse(line),motor=loadMotor(weights)
  const episodes=[]
  for(let i=0;i<n;i++){
    const seed=start+i,{w,a,p,goal,sim,error}=drill(seed,stage),rows=[]
    const r=rng(seed^529812)
    for(let t=0;t<8;t++){
      const x=motorView(w,sim,a,p,goal),mean=motor?motor(x):expert(x)
      const y=Array.from(mean,m=>m+std*Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r()))
      const before=error()
      sim.step(.25,{0:motorCommand(y)})
      if(t===7){sim.release(a,undefined,false);sim.step(.25)}
      const e=error()
      rows.push([x,motor?y:mean,before-e+(t===7?2*Math.exp(-3*e)-.5*e:0)])
    }
    episodes.push([rows,error()])
  }
  console.log(JSON.stringify(episodes))
}
