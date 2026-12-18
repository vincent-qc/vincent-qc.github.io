import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {neuralRound} from './replay.mjs'
import {episode,visible} from './env.mjs'

const weights=Uint8Array.from(readFileSync(new URL('./actors.bin',import.meta.url))).buffer
test('rotated hedges block sight at ground level but not above the canopy',()=>{
  const w={pieces:[{x:0,z:0,width:6,depth:.8,yaw:Math.PI/2}]}
  const a={x:-2,z:2,y:0},b={x:2,z:2,y:0}
  assert.equal(visible(w,a,b),false)
  assert.equal(visible(w,{...a,y:1.8},{...b,y:1.8}),true)
})
test('the actor cannot observe opponent movement behind a hedge',()=>{
  const g=episode(779,4)
  const [a,,b]=g.w.actors
  const before=g.observe(a).obs
  b.x+=.5
  assert.deepEqual(g.observe(a).obs,before)
})
test('the exported policies close the entrance, place stairs and breach at different frame rates',()=>{
  const watch=fps=>{
    const replay=neuralRound(779,weights)
    let peak=0,entered=false,result
    for(let i=0;i<12*fps;i++){
      result=replay.sample(i/fps)
      peak=Math.max(peak,replay.view.actors[2].y)
      if(result.includes('Inside the fort'))entered=true
    }
    assert.deepEqual(replay.view.pieces.slice(3).map(p=>p.lock),['blue','blue','orange','orange'])
    assert.ok(peak>1.6&&entered)
    return [result,replay.view]
  }
  assert.deepEqual(watch(30),watch(90))
})
test('free play stays finite and respects dragon spacing',()=>{
  const replay=neuralRound(115,weights,true)
  for(let i=0;i<540;i++){
    replay.sample(i/30)
    for(const a of replay.view.actors)for(const b of replay.view.actors){
      if(a.id<b.id)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2.2)
    }
  }
})
