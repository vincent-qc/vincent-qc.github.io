import Matter from 'matter-js'
import {height,limit,north,steps} from './fort.mjs'

const {Bodies,Body,Composite,Constraint,Engine,Vector}=Matter
const scale=50, tick=1/120, size=1.15
const clamp=(x,r)=>Math.max(-r,Math.min(r,x))
const point=(x,z)=>({x:x*scale,y:z*scale})

// Three rotates about Y while the simulation rotates in the X/Z plane.
export function local(p,a){
  const dx=a.x-p.x,dz=a.z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  const x=dx*c-dz*s,z=dx*s+dz*c
  const u=clamp(x,p.width/2),v=clamp(z,p.depth/2)
  return {x,z,u,v,gap:Math.hypot(x-u,z-v)}
}
function surface(p,q){
  return p.stair?height*Math.max(1,Math.min(steps,Math.ceil((.5-q.z/p.depth)*steps)))/steps:height
}

// One isolated simulation per arena. Inputs are velocities in world units/s,
// plus a signed turn command. A grab persists across calls until released.
export function physics(world){
  const engine=Engine.create({gravity:{x:0,y:0,scale:0},positionIterations:10,velocityIterations:8})
  const bodies=new Map(),grips=new Map()
  const add=b=>Composite.add(engine.world,b)
  const box=(x,z,w,d,opts)=>Bodies.rectangle(x*scale,z*scale,w*scale,d*scale,{slop:.01,...opts})
  for(const sign of [-1,1]){
    add(box(sign*(limit+1),0,2,26,{isStatic:true}))
    add(box(0,sign*(limit+1),26,2,{isStatic:true}))
  }
  for(const p of north)add(box(p.x,p.z,p.w,p.d,{isStatic:true}))
  for(const p of world.pieces){
    p.width=p.angle%2?p.d:p.w
    p.depth=p.angle%2?p.w:p.d
    p.yaw=p.angle*Math.PI/2
    const b=box(p.x,p.z,p.width,p.depth,{angle:-p.yaw,friction:.42,frictionAir:.065,restitution:.035})
    Body.setMass(b,p.stair?6:1.35*p.width*p.depth)
    if(p.fixed||p.lock)Body.setStatic(b,true)
    bodies.set(p,b);add(b)
  }
  for(const a of world.actors){
    const b=Bodies.circle(a.x*scale,a.z*scale,size*scale,{friction:0,frictionAir:.02,slop:.01,
      collisionFilter:{category:2<<a.id,mask:0xffffffff,group:0}})
    Body.setMass(b,4);Body.setInertia(b,Infinity)
    bodies.set(a,b);add(b)
  }
  function release(a){
    if(!a.held)return
    Composite.remove(engine.world,grips.get(a))
    grips.delete(a)
    a.held.held=null;a.held=null
  }
  function action(a,key){
    if(key==='grab'&&a.held){release(a);return 'Released'}
    const p=a.held??world.pieces.filter(p=>!p.fixed&&local(p,a).gap<=1.45)
      .sort((p,q)=>local(p,a).gap-local(q,a).gap)[0]
    if(!p)return 'Move closer to a hedge or stairs'
    if(p.lock&&p.lock!==a.team)return 'Locked by the other team'
    if(p.held&&p.held!==a)return 'Already held'
    const b=bodies.get(p)
    if(key==='lock'){
      release(a)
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
    a.held=p;p.held=a
    return 'Holding'
  }
  function advance(inputs){
    for(const a of world.actors){
      const cmd=inputs[a.id]??{}, b=bodies.get(a)
      const x=cmd.x||0,z=cmd.z||0
      const k=scale/60/Math.max(1,Math.hypot(x,z)/5.4)
      const velocity=Body.getVelocity(b)
      Body.setVelocity(b,{x:velocity.x*.83+x*k*.17,y:velocity.y*.83+z*k*.17})
      if(a.held){
        // Let the grip swivel with the face, so the joint cannot wind up
        // and pull the dragon through the wall when it turns against a corner.
        const joint=grips.get(a),angle=bodies.get(a.held).angle
        joint.pointA=Vector.rotate(joint.pointA,angle-joint.gripAngle)
        joint.gripAngle=angle
      }
      if(a.held&&cmd.turn){
        const prop=bodies.get(a.held)
        const goal=-Math.sign(cmd.turn)*1.7/60
        Body.setAngularVelocity(prop,Body.getAngularVelocity(prop)*.91+goal*.09)
      }
      // Allow entry at the low edge, or from an equal-height surface.
      for(const p of world.pieces){
        const filter=bodies.get(p).collisionFilter,bit=b.collisionFilter.category
        const q=local(p,a)
        // Keep contact disabled while clearing the lip of a drop. Re-enabling
        // it mid-fall would shove the stairs sideways as the dragon lands.
        const leaving=!(filter.mask&bit)&&q.gap<size&&a.y>0&&
          local(p,{x:a.x+x*tick,z:a.z+z*tick}).gap>q.gap
        if(!a.held&&(leaving||q.gap===0||surface(p,q)<=a.y+height/steps+.001))filter.mask&=~bit
        else filter.mask|=bit
      }
    }
    Engine.update(engine,1000*tick)
    for(const [o,b] of bodies){
      const x=b.position.x/scale,z=b.position.y/scale
      if(o.team){
        o.speed=Math.hypot(x-o.x,z-o.z)/tick
        if(o.speed>.06)o.heading=Math.atan2(x-o.x,z-o.z)
      }else o.yaw=-b.angle
      o.x=x;o.z=z
    }
    for(const a of world.actors){
      if(a.held){
        const arm=grips.get(a).pointA
        a.heading=Math.atan2(arm.x,arm.y)
      }
      let floor=0
      for(const p of world.pieces){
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
  return {action,step,release}
}
