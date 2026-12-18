import test from 'node:test'
import assert from 'node:assert/strict'
import {match,clearance} from './arena.mjs'
import {targets,maxGap,relativeDim} from './relative.mjs'
import {teamView} from './team.mjs'
import {local,core} from '../../little-worlds/physics.mjs'

test('a relative extension follows its anchor and does not teleport the hedge',()=>{
  const p={x:6,z:-3,width:2,depth:.95,yaw:0}
  const anchor={x:3,z:-3,width:2,depth:.95,yaw:0,lock:'blue'}
  const w={stones:[],pieces:[p,anchor]},center={x:5,z:-5}
  const slots=[{x:5,z:-3,yaw:0,slot:0}]
  const before=targets(w,center,p,slots)[0]
  anchor.x+=.3
  const after=targets(w,center,p,slots)[0]
  assert.ok(Math.abs(after.x-before.x-.3)<1e-6)
  assert.equal(p.x,6)
  assert.equal(targets(w,center,p,slots)[2],null)
  w.pieces.push({...anchor,x:7})
  assert.ok(targets(w,center,p,slots)[2])
})

test('curriculum cases start clear and the full stage restores Quad geometry',()=>{
  for(let level=1;level<=4;level++)for(let seed=0;seed<48;seed++){
    const g=match(seed,11,'relative',level)
    const pieces=g.w.pieces.map(p=>{
      const [width,depth]=core(p)
      return {...p,width,depth}
    })
    assert.equal(pieces.filter(p=>!p.lock).length,[0,1,1,2,4][level])
    for(const p of pieces){
      for(const q of pieces)if(p!==q)assert.ok(clearance(p,q)>=0)
      for(const a of g.w.actors)assert.ok(local(p,a).gap>=1.15)
    }
  }
  assert.deepEqual(match(6,11,'relative',5).w,match(6,11,true).w)
})

test('uncovered perimeter includes gaps across corners and ignores unlocked walls',()=>{
  const center={x:5.45,z:-5.05}
  const w={stones:[],pieces:[]}
  assert.ok(Math.abs(maxGap(w,center)-19.6)<1e-6)
  const wall={x:5.45,z:-2.7,width:2,depth:.95,yaw:0,lock:null}
  w.pieces.push(wall)
  assert.ok(Math.abs(maxGap(w,center)-19.6)<1e-6)
  wall.lock='blue'
  assert.ok(Math.abs(maxGap(w,center)-17.6)<1e-6)
  w.pieces.push({...wall,z:-7.4})
  assert.ok(Math.abs(maxGap(w,center)-7.8)<1e-6)
})

test('teammate reservations mask relative commands and a carry still needs a lock',()=>{
  const g=match(1,11,'relative',1)
  const index=g.w.pieces.findIndex(p=>!p.lock),id=index*9+7
  const x=teamView(g,1,id)
  assert.equal(x.length,4*relativeDim)
  assert.deepEqual(x.slice(index*relativeDim+38,index*relativeDim+47),Array(9).fill(0))
  assert.ok(g.intent(0,id))
  g.build([id,63],0)
  assert.equal(g.w.pieces[index].lock,null)
  assert.equal(g.w.pieces[index].held,null)
})

test('the deployed replay follows the selected plan through seeker release',async()=>{
  const {policy,builderRound,planQuad}=await import('./policy.mjs')
  const {readFileSync}=await import('node:fs')
  const weights=JSON.parse(readFileSync(new URL('./vision.json',import.meta.url)))
  const act=policy(weights)
  for(const seed of [3400005,3400016]){
    const g=match(seed,11,act.learnLocks,5,act.motor),plan=planQuad(seed,act)
    const round=builderRound(seed,weights,11)
    for(const [t,ids] of plan.entries())g.build(ids,0,t%2)
    round.sample(15.000001)
    for(const [i,p] of g.w.pieces.entries()){
      const view=round.view.pieces[i]
      assert.equal(p.lock,view.lock)
      assert.ok(Math.hypot(view.x-p.x,view.z-p.z,view.yaw-p.yaw)<.0001)
    }
  }
})
