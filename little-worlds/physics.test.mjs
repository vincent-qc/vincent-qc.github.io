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
