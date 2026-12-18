import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {match} from './arena.mjs'
import {motorCommand,motorDim} from './motor.mjs'
import {policy,planQuad,builderRound,pursuit} from './policy.mjs'
const weights=JSON.parse(readFileSync(new URL('./drive.json',import.meta.url)))

test('carry policy makes bounded continuous corrections exactly every quarter second',()=>{
  const act=policy(weights),calls=[]
  const g=match(1850061,11,act.learnLocks,5,(x,id,tick)=>{
    assert.equal(x.length,motorDim)
    assert.ok(x.every(Number.isFinite))
    const out=act.motor(x)
    assert.ok(out.every(v=>Number.isFinite(v)&&Math.abs(v)<=1))
    calls.push([id,tick])
    return out
  })
  g.build([63,29],0)
  assert.deepEqual(calls,[[1,26],[1,31],[1,36]])
  assert.equal(g.w.pieces[3].held,null)
  assert.equal(g.w.pieces[3].lock,null)
  assert.equal(motorCommand([0,0,.25]).angular,.25)
})

test('one second of real-time playback advances ten chase ticks',()=>{
  const seed=3400005,act=policy(weights),seek=pursuit(weights)
  const g=match(seed,11,act.learnLocks,5,act.motor)
  for(const [i,ids] of planQuad(seed,act).entries())g.build(ids,0,i%2)
  g.hunt.choose(seek(g.hunt.observe()))
  for(let j=0;j<10;j++)g.step()
  const replay=builderRound(seed,weights,11)
  replay.sample(16)
  const a=g.w.actors[2],b=replay.view.actors[2]
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-5)
  assert.equal(replay.duration,47)
})
