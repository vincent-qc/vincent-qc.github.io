import test from 'node:test'
import assert from 'node:assert/strict'
import {scan} from './lidar.mjs'
import {match} from './arena.mjs'
import {teamView} from './team.mjs'

const a={x:5.45,z:-5.05}
const hedge={x:8,z:a.z,width:2,depth:.1,yaw:Math.PI/2,lock:'blue'}

test('a loose hedge returns distance but only a locked hedge protects the hider',()=>{
  const w={stones:[],pieces:[{...hedge,lock:null}]}
  const loose=scan(w,a,a)
  assert.ok(Math.abs(loose.row[0]*24-2.5)<1e-6)
  assert.deepEqual([...loose.row.slice(1,4)],[0,0,1])
  w.pieces[0].lock='blue'
  const locked=scan(w,a,a)
  assert.deepEqual([...locked.row.slice(1,4)],[0,1,0])
  assert.ok(locked.exposed<loose.exposed)
})

test('edge refinement sees a slit between adjacent primary rays',()=>{
  const walls=delta=>[-1,1].map(s=>({...hedge,z:a.z+.06+s*(1+delta)}))
  const view=delta=>scan({stones:[],pieces:walls(delta)},a,a)
  const slit=view(.015)
  assert.ok(slit.row[3]>0&&slit.row[3]<1)
  assert.equal(view(-.015).row[3],0)
})

test('gap jobs reserve the hedge but leave locking to the policy',()=>{
  const g=match(1,11,'vision',1)
  const k=g.w.pieces.findIndex(p=>!p.lock),slot=g.tools.view(0).goals.findIndex(Boolean)
  assert.ok(slot>=0)
  const id=k*13+9+slot
  assert.ok(g.intent(0,id))
  const x=teamView(g,1,id)
  assert.equal(x.length,4*69+512)
  assert.deepEqual(x.slice(k*69+53,k*69+57),[0,0,0,0])
  g.build([id,91],0)
  assert.equal(g.w.pieces[k].lock,null)
  assert.equal(g.w.pieces[k].held,null)
})
