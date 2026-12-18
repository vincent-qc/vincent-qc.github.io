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
  for(const seeker of g.sim.w.actors.slice(2))seeker.z=9.3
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
  function speeds(scale,moveScale=1){
    const actors=['blue','orange'].map((team,id)=>({id,team,x:0,z:id?2:-2,y:0,vy:0,heading:0}))
    const sim=physics({actors,pieces:[],stones:[],ramps:[]},scale,moveScale)
    sim.step(.2,{0:{x:6},1:{x:6}})
    return actors.map(a=>a.x)
  }
  const base=speeds(1),fast=speeds(1.15)
  const boosted=speeds(1.15,1.25)
  for(const i of [0,1])assert.ok(Math.abs(boosted[i]/fast[i]-1.25)<1e-6)
  assert.equal(fast[0],base[0])
  assert.ok(Math.abs(fast[1]/base[1]-1.15)<1e-6)
})

test('three seekers have separate poses, observations and previous actions',()=>{
  const g=game(8012000,false,true,true,true)
  const x=g.initial()
  assert.equal(x.length,358)
  assert.equal(g.sim.w.actors.length,5)
  assert.deepEqual([x[4],x[318],x[339]].map(n=>Math.round(n*100)),[-28,28,0])
  assert.deepEqual(x.slice(356),[0,0])
  const y=g.run([[0,0,0,0],[0,0,0,0]],[1,3,6])
  assert.deepEqual([y[334],y[335],y[355]],[1,3,6])
  assert.ok(y[336]>=0&&y[336]<=1)
  assert.ok(teamSight([false,false,true].map(hit=>({detect:()=>hit}))))
})

test('all mixed team sizes mask hiders beyond six units',()=>{
  for(const n of [1,2,3]){
    const g=game(8012000,false,n>=2,true,n===3,true)
    const w=g.sim.w
    w.stones=[];w.pieces=[]
    Object.assign(w.actors[0],{x:0,z:0})
    for(const a of w.actors.slice(2))Object.assign(a,{x:0,z:6.01})
    const x=g.initial()
    assert.deepEqual(x.slice(24,26),[0,0])
    if(n>=2)assert.equal(x[337],0)
    if(n===3)assert.equal(x[356],0)
    for(const a of w.actors.slice(2))a.z=6
    const y=g.initial()
    assert.equal(y[25],.6)
    if(n>=2)assert.equal(y[337],1)
    if(n===3)assert.equal(y[356],1)
  }
})

test('long range seekers see through open space only up to 10.5',async()=>{
  const {search}=await import('./search.mjs')
  const w={actors:[{x:0,z:5,y:0},{x:9,z:9,y:0},{x:0,z:-5,y:0,heading:0}],stones:[],pieces:[]}
  const check=()=>search(w,{},null,null,10.5).detect(true)
  assert.equal(check(),true)
  w.stones.push({x:0,z:0,width:4,depth:1,yaw:0})
  assert.equal(check(),false)
  w.stones=[]
  w.actors[0].z=5.51
  assert.equal(check(),false)
})

test('full hiding credit requires both hiders in their starting quadrant',async()=>{
  const {hiddenAtHome}=await import('./direct_world.mjs')
  for(const sign of [-1,1]){
    const center={x:sign*5,z:-5},w={actors:[{...center},{...center}]}
    assert.equal(hiddenAtHome(w,center,false),true)
    assert.equal(hiddenAtHome(w,center,true),false)
    w.actors[0].x*=-1
    assert.equal(hiddenAtHome(w,center,false),false)
    w.actors[0].x=center.x
    w.actors[1].z=0
    assert.equal(hiddenAtHome(w,center,false),false)
  }
  const g=game(8012000,false,true,true,true)
  g.run([[0,0,0,0],[0,0,0,0]],null,true)
  assert.equal(g.sim.homeHidden,0)
})

test('curriculum progresses from loose sides to full centered Quads',()=>{
  for(let stage=1;stage<=7;stage++)for(let seed=1;seed<=20;seed++){
    const {w}=game(seed,false,true,true,true,true,stage).sim
    assert.equal(w.limit,12.5)
    assert.equal(w.fountain,undefined)
    assert.deepEqual(w.actors.slice(2).map(a=>[a.x,a.z]),[[-2.8,0],[2.8,0],[0,0]])
    if(stage<=4){
      assert.equal(w.stones.length,0)
      assert.equal(w.pieces.filter(p=>!p.lock).length,[0,1,1,2,4][stage])
    }
    if(stage<7)assert.equal(new Set(w.stones.map(p=>Math.sign(p.x)+','+Math.sign(p.z))).size,w.stones.length)
    assert.equal(w.ramps.length,stage>=6?1:0)
  }
})
