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
  const w={legacy:false,pieces:[{x:0,z:0,w:3,d:.8}]}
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

import {round} from './live.mjs'
import {spacing} from './tactics.mjs'
test('match result and final positions are independent of render speed',()=>{
  const watch=fps=>{
    const game=round(721)
    for(let i=0;i<12*fps;i++)game.sample(i/fps)
    return [game.sample(12),game.view]
  }
  assert.deepEqual(watch(20),watch(120))
})
test('dragons keep clearance throughout interpolated movement',()=>{
  for(let seed=50;seed<70;seed++){
    const game=round(seed)
    for(let frame=0;frame<=720;frame++){
      game.sample(frame/60)
      for(const a of game.view.actors)for(const b of game.view.actors){
        if(a.id>=b.id)continue
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=spacing-1e-8)
      }
    }
  }
})
test('sight alone determines the score, without contact',()=>{
  const w=layout(19)
  w.pieces=[]
  w.actors.forEach((a,i)=>{
    a.x=i%2?4:-4;a.z=i<2?-4:4
    a.speed=1
  })
  const stay=features.map(name=>Number(name==='stay'))
  w.tick=prep
  step(w,stay,stay)
  assert.equal(w.visible,2)
  assert.equal(w.hidden,0)
  w.pieces.push({x:0,z:0,w:18,d:.8,fixed:true})
  step(w,stay,stay)
  assert.equal(w.visible,0)
  assert.equal(w.hidden,2)
})
test('live sight has a range limit even without obstacles',()=>{
  const a={x:0,y:0,z:0}
  assert.equal(sees({pieces:[]},a,{...a,x:8.5}),true)
  assert.equal(sees({pieces:[]},a,{...a,x:8.51}),false)
})
