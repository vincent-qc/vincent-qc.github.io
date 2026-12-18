import test from 'node:test'
import assert from 'node:assert/strict'
import {search} from './search.mjs'
import {steering} from './steering.mjs'
import {endpointGoal} from './relative.mjs'
import {match,flood} from './arena.mjs'

function scene(x,z){
  const w={actors:[{x,z,y:0},{x:9,z:9,y:0},{x:0,z:0,y:0,heading:0}],stones:[],pieces:[]}
  const hunt=search(w,{freeze:b=>{b.found=true}},()=>({}),steering(w,{x:0,z:0}))
  return {w,hunt}
}

test('only forward, unoccluded sightings within range count',()=>{
  for(const deg of [0,59,61,90,180,-61,-59]){
    const r=deg*Math.PI/180
    assert.equal(scene(5*Math.sin(r),5*Math.cos(r)).hunt.detect(),Math.abs(deg)<60)
  }
  assert.equal(scene(0,8.6).hunt.detect(),false)
  const {hunt,w}=scene(0,6)
  w.stones.push({x:0,z:3,width:4,depth:1,yaw:0})
  assert.equal(hunt.detect(),false)
  w.stones=[]
  assert.equal(hunt.detect(),true)
  for(let i=0;i<40;i++)hunt.move(i,()=>flood(w))
  assert.equal(hunt.observe()[6],0)
})

test('changing a hidden position cannot affect seeker observations or patrol',()=>{
  const trace=(x,z)=>{
    const {hunt,w}=scene(x,z)
    return Array.from({length:12},(_,t)=>[hunt.observe(),hunt.move(t,()=>flood(w)),hunt.detect()])
  }
  assert.deepEqual(trace(-7,-7),trace(7,-7))
})

test('endpoint fitting moves the goal without changing either object',()=>{
  const p={x:0,z:4,width:4,depth:.95,yaw:0}
  const w={pieces:[p],stones:[{x:2.475,z:1.5,width:3,depth:.95,yaw:Math.PI/2}]}
  const before=structuredClone(w),goal={x:0,z:-.85,yaw:0,slot:0}
  const fit=endpointGoal(w,p,goal)
  assert.ok(Math.abs(fit.z-.475)<.01)
  assert.deepEqual(w,before)
})

test('only newly joined components earn connectivity credit',()=>{
  const g=match(1,11,'vision')
  g.w.stones=[]
  g.w.pieces=[0,4,8].map(x=>({x,z:0,width:3,depth:.95,yaw:0,lock:'blue'}))
  assert.equal(g.topology(),0)
  g.w.pieces[1].x=3
  assert.equal(g.topology(),1)
  g.w.pieces[2].x=6
  assert.equal(g.topology(),2)
})
