import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {arena} from './open.mjs'
import {openRound} from './open-replay.mjs'

const weights=Uint8Array.from(readFileSync(new URL('./open.bin',import.meta.url))).buffer
const idle=Array.from({length:4},()=>[0,0,0])
test('idle cost excludes seekers during preparation and novelty pays once',()=>{
  const env=arena(118)
  const {rewards}=env.advance(idle,1)
  assert.equal(rewards[2],0)
  assert.equal(rewards[3],0)
  assert.equal(rewards[0],.16-.012)
  assert.equal(env.advance(idle,1).rewards[0],-.012)
  assert.equal(arena(118).advance(idle,0).rewards[0],-.012)
})
test('running into a wall repeatedly costs more than waiting',()=>{
  const env=arena(118)
  const costs=Array.from({length:20},()=>env.advance([[1,0,0],...idle.slice(1)]).rewards[0])
  assert.ok(costs.includes(-.09))
})
test('live policy moves both teams in the second half and replays deterministically',()=>{
  function run(fps){
    const match=openRound(118,weights)
    const paths=[0,0,0,0]
    const prev=match.view.actors.map(a=>({...a}))
    let result
    for(let i=1;i<=fps*18;i++){
      result=match.sample(i/fps)
      for(const a of match.view.actors){
        const p=prev[a.id]
        if(i>12*fps)paths[a.id]+=Math.hypot(a.x-p.x,a.z-p.z)
        Object.assign(p,a)
      }
    }
    assert.ok(paths.every(d=>d>1))
    return [result,match.view]
  }
  assert.deepEqual(run(30),run(90))
})

test('confinement cost begins after six decisions and excludes waiting seekers',()=>{
  const env=arena(118,true)
  for(let i=0;i<5;i++)assert.equal(env.advance(idle).rewards[0],-.012)
  const r=env.advance(idle).rewards
  assert.ok(Math.abs(r[0]+.132)<1e-8)
  assert.equal(r[2],0)
})
test('bootstrapped replay leaves the old corner trap and reproduces the result',()=>{
  const model=Uint8Array.from(readFileSync(new URL('./bootstrap.bin',import.meta.url))).buffer
  const run=fps=>{
    const match=openRound(118,model)
    let corner=0,status
    for(let i=1;i<=18*fps;i++){
      status=match.sample(i/fps)
      if(i>6*fps)for(const a of match.view.actors.slice(0,2)){
        if(Math.min(Math.abs(a.x),Math.abs(a.z))>7.5)corner++
      }
    }
    assert.ok(corner/(24*fps)<.2)
    return [status,match.view]
  }
  assert.deepEqual(run(30),run(90))
})
