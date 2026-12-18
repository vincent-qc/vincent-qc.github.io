import {visible} from '../recurrent/env.mjs'
import {local} from '../../little-worlds/physics.mjs'
import {north} from '../../little-worlds/fort.mjs'

const buildings=north.map(p=>({...p,width:p.w,depth:p.d,yaw:0}))
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const headings=Array.from({length:24},(_,j)=>[Math.sin(j*Math.PI/12),Math.cos(j*Math.PI/12)])

// Score candidate velocities every 100 ms. Sight is valuable even when the
// opening is too narrow to walk through. Keep the current target on close ties.
export function steering(w,center){
  const [left,right,a]=w.actors
  const obstacles=[...buildings,...(w.stones??[]),...w.pieces]
  if(w.fountain)obstacles.push(w.fountain)
  let vx=0,vz=0,target=null,angle=null,patrol=null
  return function steer(waypoint,blind=false){
    const candidates=blind?[]:[left,right].filter(b=>!b.found&&visible(w,a,b))
    if(!candidates.includes(target))target=candidates.sort((b,c)=>distance(a,b)-distance(a,c))[0]
    if(!waypoint&&!target){
      if(angle===null)angle=Math.atan2(a.x-center.x,a.z-center.z)
      if(!patrol||distance(a,patrol)<1.6||a.speed<.2){
        angle+=.57
        patrol={x:center.x+6.6*Math.sin(angle),z:center.z+6.6*Math.cos(angle)}
      }
    }else{angle=null;patrol=null}
    const goal=target||waypoint||patrol
    const d=distance(a,goal),speed=Math.hypot(vx,vz)
    const stop=target?3.2:.35
    const desired=Math.min(5.2,Math.max(0,(d-stop)*3))
    let best=-Infinity,dx=0,dz=0
    for(const [x,z] of headings){
      const q={x:a.x+x*1.1,z:a.z+z*1.1,y:0}
      let room=(w.limit??11)-Math.max(Math.abs(q.x),Math.abs(q.z))
      for(const p of obstacles)if(p.lock||p.lock===undefined)room=Math.min(room,local(p,q).gap)
      for(const b of [left,right])if(!blind||b.found)room=Math.min(room,distance(b,q)-1.15)
      const dot=speed>.15?(x*vx+z*vz)/speed:1
      const turn=(1-dot)*Math.min(1,speed/3)
      const progress=d-distance(q,goal)
      const score=progress-.48*turn-.75*Math.max(0,-dot)-3*Math.max(0,1.2-room)
        -(target&&!visible(w,q,target)?1.6:0)
      if(score>best){best=score;dx=x;dz=z}
    }
    const drive=target&&best<.05?0:desired
    vx=.56*vx+.44*drive*dx
    vz=.56*vz+.44*drive*dz
    if(Math.hypot(vx,vz)<.12)vx=vz=0
    return {x:vx,z:vz}
  }
}
