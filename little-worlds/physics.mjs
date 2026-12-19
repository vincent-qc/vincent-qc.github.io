import Matter from 'matter-js'
import {height,limit as defaultLimit,north,steps} from './fort.mjs'

const {Bodies,Body,Composite,Constraint,Engine,Vector}=Matter
const freeDrag=.065,carryDrag=.01
const scale=50, tick=1/120, size=1.15
const clamp=(x,r)=>Math.max(-r,Math.min(r,x))
const point=(x,z)=>({x:x*scale,y:z*scale})

// Three rotates about Y while the simulation rotates in the X/Z plane.
export function local(p,a){
  const dx=a.x-p.x,dz=a.z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  if(p.radius)return {gap:Math.max(0,Math.hypot(dx,dz)-p.radius)}
  const x=dx*c-dz*s,z=dx*s+dz*c
  const u=clamp(x,p.width/2),v=clamp(z,p.depth/2)
  return {x,z,u,v,gap:Math.hypot(x-u,z-v)}
}
function surface(p,q){
  if(p.wedge)return height*Math.max(0,Math.min(1,.5-q.z/p.depth))
  return p.stair?height*Math.max(1,Math.min(steps,Math.ceil((.5-q.z/p.depth)*steps)))/steps:height
}

// Only the tips of Quad hedges get extra give. Keep the side inset,
// visible foliage, ramp and stone dimensions unchanged.
export const quadTip=.18
export function core(p){
  if(p.stair)return [p.width,p.depth]
  const tip=p.lightweight?quadTip:.1
  return [p.width-2*(p.width>p.depth?tip:.04),p.depth-2*(p.depth>p.width?tip:.04)]
}

// Work in the neighbor's frame, including after an arbitrary rotation.
// Only join an end to an end or an end to a side, never two long faces.
function joins(p,pieces){
  const options=[],quarter=Math.PI/2
  for(const q of pieces){
    if(p===q||q.stair||q.held)continue
    const turns=Math.round((p.yaw-q.yaw)/quarter)
    const yaw=q.yaw+turns*quarter
    if(Math.abs(yaw-p.yaw)>Math.PI/(p.lightweight?9:24))continue
    const {x,z}=local(q,p)
    const w=turns%2?p.depth:p.width,d=turns%2?p.width:p.depth
    const c=Math.cos(q.yaw),s=Math.sin(q.yaw)
    function offer(u,v){
      const distance=Math.hypot(x-u,z-v)
      if(distance>(p.lightweight ? .94 : .36))return
      options.push({x:q.x+u*c+v*s,z:q.z-u*s+v*c,yaw,distance,anchored:!!(q.fixed||q.lock)})
    }
    for(const axis of [0,1]){
      const [along,across,span,thickness,other,breadth]=axis?
        [z,x,d,w,q.depth,q.width]:[x,z,w,d,q.width,q.depth]
      if(span<thickness&&other<breadth)continue
      const straight=span>thickness&&other>breadth
      const reach=(span+other)/2-(q.fixed ? .035 : straight ? .15 : .11)
      const offset=Math.abs(breadth-thickness)/2
      const edge=Math.sign(across)*offset
      const cross=straight?0:Math.abs(across-edge)<.25?edge:clamp(across,offset)
      const end=Math.sign(along||1)*reach
      if(p.lightweight&&!straight&&Math.abs(across-edge)<.8){
        if(axis)offer(edge,end)
        else offer(end,edge)
      }
      if(axis)offer(cross,end)
      else offer(end,cross)
    }
  }
  return options.sort((a,b)=>a.distance-b.distance)
}

// One isolated simulation per arena. Inputs are velocities in world units/s,
// plus a signed turn command. A grab persists across calls until released.
export function physics(world,seekerScale=1,moveScale=1){
  const limit=world.limit??defaultLimit,span=2*limit+4
  const engine=Engine.create({gravity:{x:0,y:0,scale:0},positionIterations:10,velocityIterations:8})
  const bodies=new Map(),grips=new Map(),staticWalls=new Map()
  const ramps=world.ramps??[]
  const pieces=[...world.pieces,...ramps]
  const surfaces=ramps.length?[...pieces,...(world.stones??[])]:pieces
  const add=b=>Composite.add(engine.world,b)
  const box=(x,z,w,d,opts)=>Bodies.rectangle(x*scale,z*scale,w*scale,d*scale,{slop:.01,...opts})
  // The island perimeter must also contain the foliage, even at a diagonal.
  const hedgeBit=1<<8, rimBit=1<<9
  const rimOffset=pieces.some(p=>p.lightweight)?1-Math.hypot(quadTip,.04):.89
  for(const sign of [-1,1]){
    const rim={isStatic:true,collisionFilter:{category:rimBit,mask:hedgeBit,group:0}}
    add(box(sign*(limit+rimOffset),0,2,span,rim))
    add(box(0,sign*(limit+rimOffset),span,2,rim))
    add(box(sign*(limit+1),0,2,span,{isStatic:true}))
    add(box(0,sign*(limit+1),span,2,{isStatic:true}))
  }
  if(world.fountain){
    const {x,z,radius}=world.fountain
    add(Bodies.circle(x*scale,z*scale,radius*scale,{isStatic:true}))
  }
  for(const p of world.stones??[]){
    const b=box(p.x,p.z,p.width,p.depth,{angle:-p.yaw,isStatic:true})
    staticWalls.set(p,b)
    add(b)
  }
  for(const p of north)add(box(p.x,p.z,p.w,p.d,{isStatic:true}))
  for(const p of pieces){
    p.width=p.angle%2?p.d:p.w
    p.depth=p.angle%2?p.w:p.d
    p.yaw=p.yaw??p.angle*Math.PI/2
    const b=box(p.x,p.z,...core(p),{angle:-p.yaw,friction:p.lightweight ? .055 : .42,frictionAir:freeDrag,restitution:.035})
    if(!p.stair)b.collisionFilter.category=hedgeBit
    const density=p.lightweight ? .85 : 1.35
    Body.setMass(b,p.stair?6:density*p.width*p.depth)
    if(p.fixed||p.lock)Body.setStatic(b,true)
    bodies.set(p,b);add(b)
  }
  for(const a of world.actors){
    const b=Bodies.circle(a.x*scale,a.z*scale,size*scale,{friction:0,frictionAir:.02,slop:.01,
      collisionFilter:{category:2<<a.id,mask:0xffffffff,group:0}})
    Body.setMass(b,4);Body.setInertia(b,Infinity)
    bodies.set(a,b);add(b)
  }
  function align(p,goal){
    if(p.stair||p.fixed||p.lock)return false
    const b=bodies.get(p)
    const poses=joins(p,p.lightweight?[...world.pieces,...(world.stones??[])]:world.pieces)
    if(goal?.slot!==undefined&&Math.hypot(p.x-goal.x,p.z-goal.z)<.75){
      const yaw=goal.yaw+Math.round((p.yaw-goal.yaw)/Math.PI)*Math.PI
      if(Math.abs(yaw-p.yaw)<.26)poses.unshift({...goal,yaw})
    }
    if(p.lightweight)poses.sort((a,b)=>Number(!!b.anchored)-Number(!!a.anchored))
    for(const pose of poses){
      const probe=box(pose.x,pose.z,...core(p),{angle:-pose.yaw})
      if(probe.vertices.some(v=>Math.max(Math.abs(v.x),Math.abs(v.y))>(limit-.11)*scale))continue
      // Reject a join that would displace a dragon or any other solid.
      if(Matter.Query.collides(probe,engine.world.bodies.filter(o=>o!==b&&o.collisionFilter.category!==rimBit)).length)continue
      Body.setPosition(b,probe.position)
      Body.setAngle(b,probe.angle)
      Body.setVelocity(b,{x:0,y:0})
      Body.setAngularVelocity(b,0)
      Object.assign(p,{x:pose.x,z:pose.z,yaw:pose.yaw})
      return true
    }
    return false
  }
  function release(a,goal,alignOnRelease=true){
    if(!a.held)return
    Composite.remove(engine.world,grips.get(a))
    grips.delete(a)
    const p=a.held
    bodies.get(p).frictionAir=freeDrag
    p.held=null;a.held=null
    return alignOnRelease&&align(p,goal)
  }
  function nearest(a){
    return a.held??pieces.filter(p=>!p.fixed&&local(p,a).gap<=1.45)
      .sort((p,q)=>local(p,a).gap-local(q,a).gap)[0]
  }
  function legal(a){
    const p=nearest(a),free=p&&!p.lock&&!p.held
    return [true,!!(free&&a.y<=.05&&!world.actors.some(o=>local(p,o).gap===0)),
      !!a.held,!!(free||a.held)&&!p.wedge,!!p&&p.lock===a.team]
  }
  function action(a,key,goal,target){
    if(key==='grab'&&a.held)return release(a)?'Aligned':'Released'
    const p=target??nearest(a)
    if(target&&(!pieces.includes(p)||p.fixed||local(p,a).gap>1.45||a.held&&a.held!==p))return 'Out of reach'
    if(!p)return 'Move closer to a hedge or stairs'
    if(p.lock&&p.lock!==a.team)return 'Locked by the other team'
    if(p.held&&p.held!==a)return 'Already held'
    const b=bodies.get(p)
    if(key==='lock'||key==='place'){
      if(p.wedge)return 'Ramps cannot lock'
      // Lock only changes mobility. Legacy policies have an assisted
      // placement command that also lines up the hedge before locking.
      if(a.held)release(a,goal,key==='place')
      else if(!p.lock&&key==='place')align(p,goal)
      p.lock=p.lock?null:a.team
      Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0)
      Body.setStatic(b,!!p.lock)
      return p.lock?'Locked':'Unlocked'
    }
    if(key!=='grab')return 'Unknown action'
    if(p.lock)return 'Unlock first'
    if(a.y>.05||world.actors.some(o=>local(p,o).gap===0))return 'Piece is occupied'
    const q=local(p,a)
    const arm=Vector.rotate(point(q.u,q.v),b.angle)
    const actor=bodies.get(a)
    const joint=Constraint.create({
      bodyA:actor,pointA:Vector.sub(Vector.add(b.position,arm),actor.position),
      bodyB:b,pointB:arm,length:0,stiffness:.32,damping:.18
    })
    joint.gripAngle=b.angle
    add(joint);grips.set(a,joint)
    // Reduce resistance during a carry and restore braking on release.
    if(p.lightweight)b.frictionAir=carryDrag
    a.held=p;p.held=a
    return 'Holding'
  }
  // The cooperative construction option can lift loose foliage. Its ground
  // collider is suspended only while overhead. Never land on another body.
  function lift(a,p){
    if(!p.lightweight||p.lock||p.held||a.cargo||local(p,a).gap>1.45)return false
    const b=bodies.get(p)
    Composite.remove(engine.world,b)
    p.origin={x:p.x,z:p.z,yaw:p.yaw}
    p.lifted=true;p.held=a;a.cargo=p
    return true
  }
  function land(a,p,q,lock){
    if(!p.lifted||p.held!==a)return false
    const probe=box(q.x,q.z,...core(p),{angle:-q.yaw})
    if(probe.vertices.some(v=>Math.max(Math.abs(v.x),Math.abs(v.y))>limit*scale))return false
    if(Matter.Query.collides(probe,engine.world.bodies.filter(o=>o.collisionFilter.category!==rimBit)).length)return false
    const b=bodies.get(p)
    Body.setPosition(b,probe.position);Body.setAngle(b,probe.angle)
    Body.setVelocity(b,{x:0,y:0});Body.setAngularVelocity(b,0)
    if(lock)Body.setStatic(b,true)
    add(b)
    Object.assign(p,{x:q.x,z:q.z,yaw:q.yaw,lifted:false,held:null,altitude:0,lock:lock?a.team:null})
    a.cargo=null
    return true
  }
  function plant(a,p,q){return Math.hypot(a.x-q.x,a.z-q.z)<4.4&&land(a,p,q,true)}
  function dropLoose(a,p,goal){
    for(let radius=1.8;radius<25;radius+=.6)for(let i=0;i<16;i++){
      const theta=i*Math.PI/8
      if(land(a,p,{x:a.x+radius*Math.sin(theta),z:a.z+radius*Math.cos(theta),yaw:theta},false))return
    }
    throw Error('No free landing for hedge')
  }
  function freeze(a){
    if(a.found)return
    if(a.held)release(a)
    const body=bodies.get(a)
    Body.setVelocity(body,{x:0,y:0})
    Body.setAngularVelocity(body,0)
    Body.setStatic(body,true)
    a.found=true
    a.speed=0
  }
  function advance(inputs){
    for(const a of world.actors){
      if(a.found)continue
      const cmd=inputs[a.id]??{}, b=bodies.get(a)
      const x=cmd.x||0,z=cmd.z||0
      const k=moveScale*scale/60/Math.max(1,Math.hypot(x,z)/5.4)*(a.team==='orange'?seekerScale:1)
      const velocity=Body.getVelocity(b)
      Body.setVelocity(b,{x:velocity.x*.83+x*k*.17,y:velocity.y*.83+z*k*.17})
      if(a.held){
        // Let the grip swivel with the face, so the joint cannot wind up
        // and pull the dragon through the wall when it turns against a corner.
        const joint=grips.get(a),angle=bodies.get(a.held).angle
        joint.pointA=Vector.rotate(joint.pointA,angle-joint.gripAngle)
        joint.gripAngle=angle
      }
      if(a.held&&(cmd.turn||cmd.angular!==undefined)){
        const prop=bodies.get(a.held)
        const goal=-(cmd.angular??Math.sign(cmd.turn))*1.7/60
        Body.setAngularVelocity(prop,Body.getAngularVelocity(prop)*.91+goal*.09)
      }
      // Allow entry at the low edge, or from an equal-height surface.
      // The body radius reaches the wall before the dragon's feet reach
      // the crest. Allow only the wall directly touching the high edge.
      const ramp=ramps.find(r=>!r.held&&local(r,a).gap===0)
      const crest=ramp&&{x:ramp.x-Math.sin(ramp.yaw)*ramp.depth/2,
        z:ramp.z-Math.cos(ramp.yaw)*ramp.depth/2}
      for(const p of surfaces){
        if(p.lifted)continue
        const filter=(bodies.get(p)??staticWalls.get(p)).collisionFilter,bit=b.collisionFilter.category
        const q=local(p,a)
        // Keep contact disabled while clearing the lip of a drop. Re-enabling
        // it mid-fall would shove the stairs sideways as the dragon lands.
        const leaving=!(filter.mask&bit)&&q.gap<size&&a.y>0&&
          local(p,{x:a.x+x*tick,z:a.z+z*tick}).gap>q.gap
        const landing=crest&&!p.stair&&local(p,crest).gap<.06
        if(!a.held&&(landing||leaving||q.gap===0||surface(p,q)<=a.y+height/steps+.001))filter.mask&=~bit
        else filter.mask|=bit
      }
    }
    Engine.update(engine,1000*tick)
    for(const [o,b] of bodies){
      if(o.found||o.lifted)continue
      const x=b.position.x/scale,z=b.position.y/scale
      if(o.team){
        o.speed=Math.hypot(x-o.x,z-o.z)/tick
        if(o.speed>.06)o.heading=Math.atan2(x-o.x,z-o.z)
      }else o.yaw=-b.angle
      o.x=x;o.z=z
    }
    for(const a of world.actors){
      if(a.found)continue
      if(a.held){
        const arm=grips.get(a).pointA
        a.heading=Math.atan2(arm.x,arm.y)
      }
      let floor=0
      for(const p of surfaces){
        if(p.lifted)continue
        const q=local(p,a)
        if(!q.gap)floor=Math.max(floor,surface(p,q))
      }
      a.vy-=15*tick;a.y+=a.vy*tick
      if(a.y<=floor){a.y=floor;a.vy=0}
    }
  }
  let remaining=0
  function step(dt,inputs={}){
    remaining+=dt
    while(remaining>=tick-1e-10){advance(inputs);remaining-=tick}
  }
  function motion(p){
    const b=bodies.get(p),v=Body.getVelocity(b)
    return {x:v.x*60/scale,z:v.y*60/scale,turn:-Body.getAngularVelocity(b)*60}
  }
  return {action,step,release,nearest,legal,freeze,motion,lift,plant,dropLoose}
}
