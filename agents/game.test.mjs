import test from 'node:test'
import assert from 'node:assert/strict'
import {layout,features,step,sees,ticks,prep,play} from './game.mjs'
import {limit,north} from '../little-worlds/fort.mjs'
test('random layouts respect bounds and obstacles',()=>{
  for(let seed=0;seed<500;seed++){
    const w=layout(seed)
    const boxes=[...north]
    for(const p of [...w.pieces,...w.actors.map(a=>({...a,w:.92,d:.92}))]){
      assert.ok(Math.abs(p.x)+p.w/2<=limit&&Math.abs(p.z)+p.d/2<=limit)
      for(const q of boxes)assert.ok(Math.abs(q.x-p.x)>(q.w+p.w)/2||Math.abs(q.z-p.z)>(q.d+p.d)/2)
      boxes.push(p)
    }
  }
})
test('hedges block vision at ground level',()=>{
  const w={pieces:[{x:0,z:0,w:3,d:.8}]}
  const a={x:0,z:3,y:0}, b={x:0,z:-3,y:0}
  assert.equal(sees(w,a,b),false)
  a.y=1.8
  assert.equal(sees(w,a,b),true)
})
test('fixed props stay put, seekers wait and simulations repeat',()=>{
  const params=features.map(()=>1)
  const w=layout(42),initial=layout(42)
  for(let i=0;i<ticks;i++){
    step(w,params,params)
    if(i<prep)assert.deepEqual(w.actors.slice(2),initial.actors.slice(2))
    assert.deepEqual(w.pieces.slice(0,2),initial.pieces.slice(0,2))
    assert.ok(w.pieces.every(p=>!p.held))
  }
  assert.deepEqual(play(83,params,params),play(83,params,params))
})
