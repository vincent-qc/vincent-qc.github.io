import test from 'node:test'
import assert from 'node:assert/strict'
import {game,teamSight} from './direct_world.mjs'

test('the second seeker has an independent route, pose and action channel',()=>{
  const duo=game(8012000,false,true)
  const x=duo.initial()
  assert.equal(x.length,337)
  assert.equal(x[4],-.175)
  assert.equal(x[318],.175)
  assert.equal(game(8012000,false).initial().length,318)
  const row=duo.run([[0,0,0,0],[0,0,0,0]],[2,6])
  assert.deepEqual(row.slice(334,336),[2,6])
})

test('second seeker sightings count and overlapping views earn only one tick',()=>{
  for(const a of [false,true])for(const b of [false,true]){
    let updates=0
    const pair=[a,b].map(hit=>({detect(){updates++;return hit}}))
    assert.equal(teamSight(pair),a||b)
    assert.equal(updates,2)
  }
})

test('long setup hides distant seekers without hiding the partner channel',()=>{
  const g=game(8012000,false,true,true)
  assert.equal(g.sim.prep,250)
  assert.equal(g.sim.end,550)
  const x=g.initial()
  assert.equal(x.length,339)
  for(const offset of [20,169])assert.deepEqual(x.slice(offset+4,offset+6),[0,0])
  assert.deepEqual(x.slice(337),[0,0])
  assert.equal(x[318],.175)
  g.sim.w.stones.length=0
  g.sim.w.pieces.length=0
  const [a,b,c,d]=g.sim.w.actors
  Object.assign(a,{x:0,z:0})
  Object.assign(b,{x:0,z:9})
  Object.assign(c,{x:0,z:-4})
  Object.assign(d,{x:0,z:-5})
  assert.deepEqual(g.initial().slice(24,26),[0,-.4])
  assert.deepEqual(g.initial().slice(337),[1,0])
  g.sim.w.stones.push({x:0,z:-2,width:4,depth:1,yaw:0})
  assert.deepEqual(g.initial().slice(24,26),[0,0])
  assert.deepEqual(g.initial().slice(337),[0,0])
})

test('speed scaling applies to seekers alone, including capped commands',async()=>{
  const {physics}=await import('../../little-worlds/physics.mjs')
  function speeds(scale){
    const actors=['blue','orange'].map((team,id)=>({id,team,x:0,z:id?2:-2,y:0,vy:0,heading:0}))
    const sim=physics({actors,pieces:[],stones:[],ramps:[]},scale)
    sim.step(.2,{0:{x:6},1:{x:6}})
    return actors.map(a=>a.x)
  }
  const base=speeds(1),fast=speeds(1.15)
  assert.equal(fast[0],base[0])
  assert.ok(Math.abs(fast[1]/base[1]-1.15)<1e-6)
})
