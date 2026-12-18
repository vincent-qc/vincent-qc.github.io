import test from 'node:test'
import assert from 'node:assert/strict'
import {layout,flood,clearance,match} from './arena.mjs'
import {local} from '../../little-worlds/physics.mjs'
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
test('the demo policy builds from five loose hedges on seed 700000',()=>{
  const round=builderRound(700000,weights,5)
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
