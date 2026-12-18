import {local} from '../../little-worlds/physics.mjs'
import {visible} from '../recurrent/env.mjs'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function search(w,engine,motor,steer){
  const a=w.actors[2],r=w.ramps?.[0]
  const active=()=>w.actors.slice(0,2).filter(b=>!b.found).sort((b,c)=>distance(a,b)-distance(a,c))
  let mode=0,waypoint=null,goal=null,cross=null
  function observe(){
    const [first,second]=active()
    const obs=[a.x/10,a.z/10,a.y/2]
    for(const b of [first,second])obs.push(...(b?[(b.x-a.x)/20,(b.z-a.z)/20,distance(a,b)/20,1]:[0,0,0,0]))
    return [...obs,r?(r.x-a.x)/20:0,r?(r.z-a.z)/20:0,+!!a.held,
      ...[-1,1].map(sign=>+w.pieces.some(p=>p.lock&&local(p,{x:a.x+sign*2,z:a.z-1}).gap<1.25))]
  }
  function choose(id){
    mode=id
    waypoint=null
    if(mode!==5&&a.held)engine.release(a)
  }
  function ramp(target){
    if(!r||r.held&&r.held!==a)return
    if(!a.held){
      if(engine.nearest(a)!==r||engine.action(a,'grab')!=='Holding')return motor(a,r,5)
    }
    const walls=[...w.stones,...w.pieces.filter(p=>p.lock)]
    const p=walls.sort((b,c)=>distance(b,target)+distance(b,r)-distance(c,target)-distance(c,r))[0]
    if(!p){engine.release(a);return}
    const s=Math.sin(p.yaw),c=Math.cos(p.yaw),sign=local(p,target).z>0?-1:1
    const yaw=p.yaw+(sign<0?Math.PI:0)
    const dest={x:p.x+s*sign*(p.depth+r.depth)/2,z:p.z+c*sign*(p.depth+r.depth)/2}
    const error=Math.atan2(Math.sin(yaw-r.yaw),Math.cos(yaw-r.yaw))
    if(distance(dest,r)<.24&&Math.abs(error)<.12){
      engine.release(a)
      cross={foot:{x:r.x+s*sign*1.35,z:r.z+c*sign*1.35},end:{x:p.x-s*sign*2,z:p.z-c*sign*2},ticks:32}
      return {}
    }
    const cmd=motor(a,{x:a.x+dest.x-r.x,z:a.z+dest.z-r.z},4.8)
    if(Math.abs(error)>.08)cmd.turn=Math.sign(error)
    return cmd
  }
  // Once a dragon is down, try reachable viewpoints around its teammate.
  // A failed approach is temporarily excluded to break repeated dead ends.
  let last=null,avoid=null,until=0
  function viewpoint(f,target,t){
    if(!last||t-last.t>=20){
      if(last&&distance(last,a)<1.3&&goal){
        avoid=goal
        until=t+45
      }
      last={x:a.x,z:a.z,t}
    }
    let best=Infinity,point=null
    for(let i=0;i<16;i++){
      const theta=i*Math.PI/8
      for(const r of [3.6,6.4]){
        const q={x:target.x+r*Math.sin(theta),z:target.z+r*Math.cos(theta),y:0}
        if(Math.max(Math.abs(q.x),Math.abs(q.z))>9.7||!f.accessible(q))continue
        if(avoid&&t<until&&distance(q,avoid)<3)continue
        const cost=f.cost(q)+(mode?1-Math.cos(theta-mode*Math.PI/2):0)
        if(cost<best&&visible(w,q,target)){point=q;best=cost}
      }
    }
    return point
  }
  function move(t,paths){
    const [target,second]=active()
    if(!target)return {}
    if(cross&&cross.ticks-->0){
      if(cross.foot&&distance(a,cross.foot)<.36)cross.foot=null
      return motor(a,cross.foot??cross.end,4.6)
    }
    if(mode===5){
      const input=ramp(target)
      if(input)return input
    }
    if(t%5===0||!waypoint){
      const f=paths()
      goal=second?null:viewpoint(f,target,t)
      if(!goal&&mode>=1&&mode<=4){
        const angle=mode*Math.PI/2
        goal={x:target.x+Math.cos(angle)*4.8,z:target.z+Math.sin(angle)*4.8}
        if(Math.max(Math.abs(goal.x),Math.abs(goal.z))>9.8||!f.accessible(goal)||distance(a,goal)<1)goal=null
      }
      waypoint=f.waypoint(goal)??f.waypoint()
    }
    return steer(waypoint)
  }
  function detect(){
    const b=active().find(b=>visible(w,a,b))
    if(!b)return false
    engine.freeze(b)
    choose(0)
    cross=null
    return true
  }
  return {move,detect,observe,choose}
}

// Take short steps behind cover. Never cross a barrier to reach a candidate.
// Body collisions and the final position are still resolved by Matter.
export function shelter(w,center,actor){
  const seeker=w.actors[2]
  const solids=[...w.stones,...w.pieces,...w.ramps]
  if(w.fountain)solids.push(w.fountain)
  const d=distance(actor,seeker)||1
  const dx=(seeker.x-actor.x)/d,dz=(seeker.z-actor.z)/d
  const eyes=[-1,0,1].map(i=>({x:actor.x+dx*6+i*dz*2,z:actor.z+dz*6-i*dx*2,y:0}))
  let best=Infinity,goal=actor
  const candidates=[actor]
  for(const p of solids){
    if(p.radius||p.stair||distance(actor,p)>6.5)continue
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),side=local(p,seeker).z>0?-1:1
    for(const u of [-.28,0,.28]){
      const x=u*p.width,z=side*(p.depth/2+1.21)
      candidates.push({x:p.x+x*c+z*s,z:p.z-x*s+z*c,y:0})
    }
  }
  for(const q of candidates){
    const travel=distance(actor,q)
    if(travel>5||Math.max(Math.abs(q.x),Math.abs(q.z))>9.7)continue
    if(q!==actor){
      if(w.actors.some(a=>a!==actor&&distance(q,a)<2.33))continue
      if(solids.some(p=>local(p,q).gap<1.14))continue
      if(!visible(w,actor,q))continue
    }
    const score=travel*.15+distance(q,center)*.09+
      eyes.reduce((v,e,i)=>v+(visible(w,e,q)?(i===1?2:1):0),0)
    if(score<best){goal=q;best=score}
  }
  return goal
}
