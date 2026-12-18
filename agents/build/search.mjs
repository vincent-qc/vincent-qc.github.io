import {local} from '../../little-worlds/physics.mjs'
import {visible} from '../recurrent/env.mjs'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export function search(w,engine,motor,steer,range=8.5){
  const a=w.actors[2],r=w.ramps?.[0]
  let mode=0,waypoint=null,goal=null,cross=null,heading=a.heading,look=null
  let memory=null,ttl=0,visit=0
  const rays=Array.from({length:64},(_,i)=>Math.PI/3*(2*i/63-1))
  // Intersect the fan with each target's torso, then test the sampled
  // point against the same height-aware wall geometry as the arena.
  function seen(b){
    const dx=b.x-a.x,dz=b.z-a.z,d=distance(a,b)
    if(d>range)return false
    const turn=Math.atan2(dx,dz)-a.heading
    const angle=Math.atan2(Math.sin(turn),Math.cos(turn))
    if(Math.abs(angle)>Math.PI/3)return false
    return rays.some(ray=>{
      if(Math.abs(angle-ray)>.5/d)return false
      const theta=a.heading+ray
      return visible(w,a,{x:a.x+d*Math.sin(theta),z:a.z+d*Math.cos(theta),y:b.y},range)
    })
  }
  function observe(){
    const obs=[a.x/10,a.z/10,a.y/2]
    for(const b of [memory,goal])obs.push(...(b?[(b.x-a.x)/20,(b.z-a.z)/20,distance(a,b)/20,1]:[0,0,0,0]))
    return [...obs,r?(r.x-a.x)/20:0,r?(r.z-a.z)/20:0,+!!a.held,Math.sin(a.heading),Math.cos(a.heading)]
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
  // Patrol public map landmarks and recently spotted cover. Never route
  // toward an unseen actor or call the flood map's hidden-target fallback.
  function move(t,paths){
    if(ttl>0&&!--ttl)memory=null
    const points=[{x:0,z:-5},{x:-7,z:-5},{x:7,z:-5},{x:7,z:5},{x:-7,z:5}]
    const cover=w.pieces.filter(p=>p.lock)
    // Inspect an exposed tip from the side without querying hider positions.
    let opening=null
    if(mode===6){
      const solids=[...cover,...w.stones]
      let best=-Infinity
      for(const p of cover)for(const sign of [-1,1]){
        const d=sign*p.width/2
        const tip={x:p.x+d*Math.cos(p.yaw),z:p.z-d*Math.sin(p.yaw)}
        const gap=Math.min(3,...solids.filter(q=>q!==p).map(q=>local(q,tip).gap))
        const score=Math.min(1,gap)-.08*distance(a,tip)
        if(score>best){best=score;opening=tip}
      }
    }
    const focus=opening??memory??(cover.length?cover[Math.floor(visit/2)%cover.length]:points[visit%points.length])
    if(cross&&cross.ticks-->0){
      if(cross.foot&&distance(a,cross.foot)<.36)cross.foot=null
      return motor(a,cross.foot??cross.end,4.6)
    }
    if(mode===5){
      const input=ramp(focus)
      if(input)return input
    }
    if(t%5===0||!waypoint){
      const f=paths()
      if(!goal||distance(a,goal)<1.6||t%35===0||!f.accessible(goal)){
        goal=null
        for(let k=0;k<16;k++){
          const angle=(visit*3+k+mode)*Math.PI/4
          const q={x:focus.x+4.3*Math.sin(angle),z:focus.z+4.3*Math.cos(angle)}
          if(Math.max(Math.abs(q.x),Math.abs(q.z))<(w.limit??11)-1.4&&distance(a,q)>2&&f.accessible(q)){goal=q;break}
        }
        visit++
      }
      waypoint=goal?f.waypoint(goal):null
    }
    const cmd=waypoint?steer(waypoint,true):{}
    const gaze=distance(a,focus)<7?focus:waypoint??focus
    const aim=Math.atan2(gaze.x-a.x,gaze.z-a.z)+(mode===1?-.85:mode===2 ? .85:.55*Math.sin(t*.18))
    look=heading+Math.max(-.28,Math.min(.28,Math.atan2(Math.sin(aim-heading),Math.cos(aim-heading))))
    return cmd
  }
  function detect(continuous=false){
    if(look!==null){a.heading=look;look=null}
    heading=a.heading
    const hits=w.actors.slice(0,2).filter(b=>!b.found&&seen(b)).sort((b,c)=>distance(a,b)-distance(a,c))
    if(!hits.length)return false
    const b=hits[0]
    memory={x:b.x,z:b.z}
    ttl=40
    if(continuous)return true
    engine.freeze(b)
    choose(0)
    goal=cross=null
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
    if(travel>5||Math.max(Math.abs(q.x),Math.abs(q.z))>(w.limit??11)-1.3)continue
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
