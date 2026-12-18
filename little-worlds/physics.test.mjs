import test from 'node:test'
import assert from 'node:assert/strict'
import {create,height,limit} from './fort.mjs'
import {physics,local} from './physics.mjs'

function scene(z=-.35){
  const w=create(),a=w.actors[0],p=w.pieces[1]
  Object.assign(a,{x:-5.4,z})
  const sim=physics(w)
  assert.equal(sim.action(a,'grab'),'Holding')
  return {w,a,p,sim}
}
test('off-center grips generate torque, center grips translate',()=>{
  const center=scene(-2.5),edge=scene()
  for(const s of [center,edge])s.sim.step(.8,{0:{x:4}})
  assert.ok(Math.abs(center.p.yaw)<.001)
  assert.ok(Math.abs(edge.p.yaw)>.08)
  assert.ok(center.p.x>-6)
  assert.equal(edge.a.held,edge.p)
})
test('release coasts and dampens while a lock immediately stops motion',()=>{
  const {sim,p,a}=scene()
  sim.step(.7,{0:{x:4}})
  const start=p.x
  sim.release(a)
  sim.step(.5)
  assert.ok(p.x>start+.08)
  sim.step(2)
  const end=p.x
  sim.step(1)
  assert.ok(Math.abs(end-p.x)<.001)
  assert.equal(sim.action(a,'lock'),'Locked')
  const x=p.x
  sim.step(1,{0:{x:-5}})
  assert.ok(Math.abs(p.x-x)<1e-9)
  assert.equal(sim.action(a,'lock'),'Unlocked')
  sim.step(.5,{0:{x:-5}})
  assert.ok(p.x<x-.2)
})
test('both teams can grab and turn, only owners can unlock',()=>{
  const {sim,p,a,w}=scene()
  const other=w.actors[2]
  sim.step(.4,{0:{turn:1}})
  assert.ok(p.yaw>.1&&p.yaw<1)
  assert.equal(sim.action(a,'lock'),'Locked')
  assert.equal(a.held,null)
  Object.assign(other,{x:a.x,z:a.z})
  assert.equal(sim.action(other,'lock'),'Locked by the other team')
  assert.equal(sim.action(a,'lock'),'Unlocked')
  assert.equal(sim.action(other,'grab'),'Holding')
})
test('stairs climb without shifting under the dragon',()=>{
  const w=create(),a=w.actors[2],p=w.pieces[5]
  a.z=9.8
  const sim=physics(w)
  sim.step(1.16,{2:{z:-4}})
  assert.equal(a.y,height)
  sim.step(.7,{2:{z:-4}})
  assert.equal(a.y,0)
  assert.ok(Math.abs(p.z-7)<.001)
})
test('rotated wall stays within the perimeter and fixed steps match at 30 and 120 fps',()=>{
  function run(fps){
    const {p,sim,a}=scene()
    for(let i=0;i<fps*4;i++)sim.step(1/fps,{0:{x:-4,turn:i<fps?1:0}})
    const span=Math.abs(Math.cos(p.yaw))*p.width+Math.abs(Math.sin(p.yaw))*p.depth
    assert.ok(Math.abs(p.x)+span/2<=limit+.01)
    assert.ok(local(p,a).gap>1)
    return [p.x,p.z,p.yaw]
  }
  assert.deepEqual(run(30),run(120))
})

test('a stair can turn freely, lock at an angle and be climbed in its local direction',()=>{
  const w=create(),p=w.pieces[5],a=w.actors[2]
  w.pieces=[p];w.actors=[a]
  Object.assign(p,{x:0,z:0})
  Object.assign(a,{x:0,z:3.05})
  const sim=physics(w)
  assert.equal(sim.action(a,'grab'),'Holding')
  sim.step(.62,{2:{turn:-1}})
  assert.equal(sim.action(a,'lock'),'Locked')
  assert.ok(p.yaw<-.2&&p.yaw>-1.5)
  let peak=0
  for(let i=0;i<100;i++){
    sim.step(1/60,{2:{x:-4*Math.sin(p.yaw),z:-4*Math.cos(p.yaw)}})
    peak=Math.max(peak,a.y)
  }
  assert.equal(peak,height)
})

function jointScene(x,z,yaw=0){
  const w=create(),a=w.actors[0],[p,q]=w.pieces.slice(3,5)
  w.pieces=[p,q];w.actors=[a]
  Object.assign(q,{x:0,z:0,lock:'orange'})
  Object.assign(p,{x,z,yaw})
  Object.assign(a,{x:x+1.72*Math.sin(yaw),z:z+1.72*Math.cos(yaw)})
  return {w,p,q,a}
}
test('release aligns nearly straight hedges with overlapping leaves',()=>{
  const {w,p,q,a}=jointScene(4.52,.13,.07)
  const sim=physics(w)
  assert.equal(sim.action(a,'grab'),'Holding')
  assert.equal(sim.action(a,'grab'),'Aligned')
  sim.step(.5)
  assert.ok(Math.abs(p.x-4.25)<1e-6)
  assert.equal(p.z,0)
  assert.equal(Math.abs(p.yaw),0)
  assert.equal(q.x,0)
  assert.equal(q.lock,'orange')
})
test('locking in reach or in hand freezes the exact pose beside another wall',()=>{
  for(const grab of [true,false]){
    const {w,p,a}=jointScene(1.92,2.65,Math.PI/2+.09)
    const sim=physics(w)
    const pose=[p.x,p.z,p.yaw]
    if(grab)assert.equal(sim.action(a,'grab'),'Holding')
    assert.equal(sim.action(a,'lock'),'Locked')
    sim.step(.5,{[a.id]:{x:-3,z:-3}})
    assert.deepEqual([p.x,p.z,p.yaw],pose)
    assert.equal(a.held,null)
  }
})
test('assisted placement at a corner aligns the outside edges and leaves no gap',()=>{
  const {w,p,a}=jointScene(1.92,2.65,Math.PI/2+.09)
  const sim=physics(w)
  assert.equal(sim.action(a,'place'),'Locked')
  assert.equal(p.yaw,Math.PI/2)
  assert.ok(Math.abs(p.x-1.8)<1e-8)
  assert.ok(Math.abs(p.z-2.49)<1e-8)
})
test('alignment respects rotated neighbors and works mid-face',()=>{
  const {w,p,q,a}=jointScene(0,2.63,Math.PI/2)
  q.yaw=.4
  for(const o of [p,a]){
    const {x,z}=o
    o.x=x*Math.cos(.4)+z*Math.sin(.4)
    o.z=z*Math.cos(.4)-x*Math.sin(.4)
  }
  p.yaw+=.4
  const sim=physics(w)
  assert.equal(sim.action(a,'place'),'Locked')
  const pose=local(q,p)
  assert.ok(Math.abs(pose.x)<1e-6&&Math.abs(pose.z-2.49)<1e-6)
})
test('a solid obstacle blocks alignment and larger angles stay free',()=>{
  for(const blocked of [true,false]){
    const {w,p,a}=jointScene(4.45,.24,blocked?0:.3)
    if(blocked)w.pieces.push({x:5,z:-2.06,w:2.6,d:3.6,angle:0,stair:true,fixed:true})
    const sim=physics(w)
    assert.equal(sim.action(a,'grab'),'Holding')
    assert.equal(sim.action(a,'grab'),'Released')
    assert.equal(p.x,4.45)
  }
})

test('lighter Quad hedges carry farther but still settle after release',()=>{
  function carry(lightweight){
    const w=create(),a=w.actors[0],p=w.pieces[1]
    Object.assign(a,{x:-5.4,z:-2.5})
    p.lightweight=lightweight
    const sim=physics(w),start=p.x
    assert.equal(sim.action(a,'grab'),'Holding')
    sim.step(.8,{0:{x:4}})
    const travel=p.x-start
    sim.release(a)
    sim.step(2)
    const rest=p.x
    sim.step(1)
    assert.ok(Math.abs(p.x-rest)<.001)
    return travel
  }
  assert.ok(carry(true)>1.1*carry(false))
})

test('Quad hedge tips overlap slightly while the long sides stay solid',()=>{
  function pair(x,z,yaw=0){
    const {w,p,q}=jointScene(x,z,yaw)
    w.actors=[]
    for(const hedge of [p,q])Object.assign(hedge,{w:4.1,d:.95,angle:0,lightweight:true})
    const sim=physics(w)
    sim.step(.2)
    return p
  }
  // An end-to-end overlap of .32 is legal, but .50 must separate.
  assert.ok(Math.abs(pair(3.78,0).x-3.78)<1e-6)
  assert.ok(pair(3.6,0).x>=3.73)
  assert.ok(pair(0,.76).z>=.86)
  // One end can overlap the long face by .20 at a corner.
  assert.ok(Math.abs(pair(0,2.325,Math.PI/2).z-2.325)<1e-6)
})

test('a locked Quad hedge still blocks a dragon approaching the tip',()=>{
  const {w,q,a}=jointScene(5,0)
  w.pieces=[q]
  Object.assign(q,{w:4.1,d:.95,angle:0,lightweight:true})
  Object.assign(a,{x:5,z:0})
  const sim=physics(w)
  sim.step(2,{[a.id]:{x:-5}})
  assert.ok(a.x>2.97&&a.x<3.1)
  assert.equal(q.x,0)
})
