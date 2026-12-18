import test from 'node:test'
import assert from 'node:assert/strict'
import {placements,yawError} from "./placement.mjs"
import {options,layout,flood,clearance,match} from './arena.mjs'
import {visible} from '../recurrent/env.mjs'
import {physics,local} from '../../little-worlds/physics.mjs'
import {north} from '../../little-worlds/fort.mjs'
import {readFileSync} from 'node:fs'
import {builderRound,policy} from './policy.mjs'
const weights=JSON.parse(readFileSync(new URL('./builder.json',import.meta.url)))

test('five random length hedges have identical thickness, clear starts and no stairs',()=>{
  const angles=new Set(),lengths=new Set()
  for(let seed=0;seed<500;seed++){
    const {w}=layout(seed,seed%10+1)
    assert.equal(w.actors.length,3)
    assert.equal(w.pieces.length,5)
    for(const p of w.pieces){
      assert.ok(!p.stair)
      if(seed%10+1>=5)assert.ok(p.width<=7.8*.85)
      assert.equal(p.depth,.8)
      assert.equal(p.d,.8)
      angles.add(p.yaw)
      lengths.add(p.width)
      for(const a of w.actors)assert.ok(local(p,a).gap>=1.24)
      for(const q of w.pieces)if(q!==p)assert.ok(clearance(p,q)>.0599)
      for(const q of north)assert.ok(clearance(p,{...q,width:q.w,depth:q.d,yaw:0})>0)
    }
  }
  assert.ok(angles.size>2300&&lengths.size>2300)
})
test('a loose gate gives a path and locking it encloses both hiders',()=>{
  const w={actors:[{x:-1.5,z:0},{x:1.5,z:0},{x:0,z:8}],pieces:[]}
  for(const sign of [-1,1]){
    w.pieces.push({x:4*sign,z:0,yaw:Math.PI/2,width:7,depth:.8,lock:'blue'})
    w.pieces.push({x:0,z:4*sign,yaw:0,width:7,depth:.8,lock:'blue'})
  }
  assert.equal(flood(w,.2).closed,true)
  w.pieces[3].lock=null
  assert.equal(flood(w,.2).closed,false)
  assert.equal(flood(w,.2,false).closed,true)
  w.pieces[3].lock='blue'
  w.pieces[3].z=8
  assert.equal(flood(w,.2).closed,false)
})
test('random stages are reproducible with every piece initially free',()=>{
  for(const level of [5,6,7,8,9,10]){
    const g=match(118,level)
    assert.ok(g.w.pieces.every(p=>!p.lock))
    assert.deepEqual(g.w,match(118,level).w)
    const a=builderRound(118,weights,level),b=builderRound(118,weights,level)
    for(let i=0;i<1200;i++)a.sample(i/60)
    assert.equal(a.sample(20),b.sample(20))
    assert.deepEqual(a.view,b.view)
  }
})
test('the demo policy builds from five loose hedges on seed 700009',()=>{
  const round=builderRound(700009,weights,5)
  assert.equal(round.view.pieces.filter(p=>p.lock).length,0)
  assert.equal(flood(round.view,.2,false).closed,false)
  round.sample(10)
  assert.equal(round.view.pieces.filter(p=>p.lock).length,5)
  assert.equal(flood(round.view,.2).closed,true)
})

test('mixed policy can close a hall approach but sightlines remain',()=>{
  const mixed=JSON.parse(readFileSync(new URL('./mixed.json',import.meta.url)))
  const g=match(880005,8),act=policy(mixed)
  assert.equal(flood(g.w,.2,false).closed,false)
  for(let t=0;t<100;t++){
    if(t%20===0)g.choose([0,1].map(i=>act(g.observe(i))))
    g.step()
  }
  const paths=flood(g.w,.2)
  assert.equal(paths.closed,true)
  const leak=g.exposure(paths)
  assert.ok(leak>0&&leak<.25)
})

test('a long carry translates sideways, turns through the short arc and locks',()=>{
  const g=match(1,6),p=g.w.pieces[0],start={...p}
  const [left,right]=g.w.actors
  const center={x:(left.x+right.x)/2,z:(left.z+right.z)/2}
  const goal=placements(center,left)(p,g.w.pieces,null,0)
  const wait=5*options
  g.choose([4,wait])
  for(let i=0;i<20;i++)g.step()
  assert.equal(left.held,p)
  assert.equal(p.lock,null)
  g.choose([wait,4])
  for(let i=0;i<20;i++)g.step()
  assert.equal(p.lock,'blue')
  assert.ok(!p.held&&!left.held&&!right.held)
  const dx=center.x-start.x,dz=center.z-start.z
  assert.ok(Math.abs((p.x-start.x)*dz-(p.z-start.z)*dx)/Math.hypot(dx,dz)>1)
  assert.ok(Math.hypot(p.x-goal.x,p.z-goal.z)<.55)
  assert.ok(Math.abs(yawError(start.yaw,goal.yaw))>.6)
  assert.ok(Math.abs(yawError(p.yaw,goal.yaw))<.12)
  assert.ok(Math.abs(yawError(Math.PI-.03,.02)+.05)<1e-8)
})

test('simultaneous carries reserve different destinations',()=>{
  const {w,center}=layout(3,6)
  const place=placements(center,w.actors[0])
  const side=place(w.pieces[0],w.pieces,null,0)
  assert.notEqual(place(w.pieces[0],w.pieces,side,0),side)
})

test('shipped placement actor uses the expanded action set and releases every grip',()=>{
  const weights=JSON.parse(readFileSync(new URL('./placement.json',import.meta.url)))
  assert.equal(weights['head.bias'].length,options)
  const act=policy(weights)
  let placementsUsed=0
  for(let stage=5;stage<=10;stage++){
    const g=match(1234,stage)
    for(let t=0;t<100;t++){
      if(t%20===0){
        const moves=[0,1].map(i=>act(g.observe(i)))
        placementsUsed+=moves.filter(id=>id%options>=4).length
        g.choose(moves)
      }
      g.step()
    }
    assert.ok(g.w.actors.every(a=>!a.held))
    assert.ok(g.w.pieces.every(p=>!p.held))
  }
  assert.ok(placementsUsed>0)
})

test('fixed walls are axis aligned and leave both hiders reachable at spawn',()=>{
  const counts=new Set(),angles=new Set()
  for(let i=0;i<300;i++){
    const {w}=layout(i,5+i%6)
    counts.add(w.stones.length)
    assert.ok(flood(w).length.every(d=>d>0&&d<40))
    for(const p of w.stones){
      angles.add(p.yaw)
      assert.ok(p.fixed)
      for(const a of w.actors)assert.ok(local(p,a).gap>=1.45)
      for(const q of [...w.pieces,...w.stones])if(p!==q)assert.ok(clearance(p,q)>=.32)
    }
  }
  assert.deepEqual(counts,new Set([2,3,4]))
  assert.deepEqual(angles,new Set([0,Math.PI/2]))
})

test('stone blocks sight and movement and is never a grab or lock target',()=>{
  const a={id:0,x:0,y:0,z:3,vy:0,team:'blue'}
  const wall={x:0,z:0,yaw:0,width:5,depth:.95,fixed:true}
  const w={actors:[a],pieces:[],stones:[wall]}
  const target={x:0,y:0,z:-3}
  assert.ok(visible({pieces:[]},a,target))
  assert.ok(!visible(w,a,target))
  const sim=physics(w)
  for(let i=0;i<30;i++)sim.step(.1,{0:{x:0,z:-5}})
  assert.ok(a.z>1.55&&a.z<1.7)
  assert.ok(!sim.nearest(a))
  sim.action(a,'grab')
  sim.action(a,'lock')
  assert.ok(!a.held&&!wall.lock)
})

test('Quad preserves its courtyard and starts with an open approach',()=>{
  const fixed=layout(1225,11).w.stones
  assert.equal(fixed.length,9)
  const beds=new Set()
  for(let seed=0;seed<100;seed++){
    const {w}=layout(seed,11)
    assert.deepEqual(w.stones,fixed)
    assert.equal(w.actors.length,3)
    assert.equal(w.pieces.length,5)
    assert.ok(!flood(w,.2,false).closed)
    beds.add(w.pieces.map(p=>[p.x,p.z].join(',')).sort().join(';'))
    for(const p of w.pieces){
      assert.equal(p.depth,.8)
      assert.ok(!p.lock)
      for(const a of w.actors)assert.ok(local(p,a).gap>=1.24)
      for(const q of [...w.stones,...w.pieces])if(q!==p)assert.ok(clearance(p,q)>0)
    }
  }
  assert.ok(beds.size>2)
})

test('fountain blocks travel but stays below eye level',()=>{
  const {w}=layout(1225,11)
  const a=w.actors[2]
  Object.assign(a,{x:0,z:3})
  assert.ok(visible(w,a,{x:0,z:-3,y:0}))
  const sim=physics(w)
  for(let i=0;i<15;i++){
    sim.step(.1,{2:{z:-5}})
    // The dragon can slide along the curved rim.
    assert.ok(Math.hypot(a.x,a.z)>2.65)
  }
  assert.ok(Math.hypot(a.x,a.z)<2.8)
  assert.ok(!flood(w,.2).accessible({x:0,z:0}))
})
