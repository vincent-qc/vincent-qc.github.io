import test from 'node:test'
import assert from 'node:assert/strict'
import {act,create,height,level,limit,move,radius,script} from './fort.mjs'

test('both teams can carry, lock and unlock either kind of piece',()=>{
  for(const team of ['orange','blue'])for(const stair of [false,true]){
    const w=create(),a=w.actors.find(b=>b.team===team),enemy=w.actors.find(b=>b.team!==team)
    const p=w.pieces.find(b=>b.stair===stair)
    const sign=stair?-1:1
    a.x=p.x;a.z=p.z+sign*(p.d/2+.75)
    enemy.x=p.x+1;enemy.z=a.z
    assert.equal(act(w,a,'grab',p),'Holding')
    const old=p.x
    move(w,a,-.31,0,1/60)
    assert.ok(Math.abs(p.x-old+.31)<1e-6)
    assert.equal(act(w,a,'lock',p),'Locked')
    assert.equal(p.lock,team)
    assert.equal(a.held,null)
    for(const key of ['lock','rotate','grab'])assert.equal(act(w,enemy,key,p),'Locked by the other team')
    assert.equal(act(w,a,'lock',p),'Unlocked')
    assert.equal(act(w,enemy,'grab',p),'Holding')
  }
})
test('outer edges and north entrance block travel',()=>{
  for(const [dx,dz] of [[-30,0],[30,0],[0,30],[0,-30]]){
    const w=create(),a=w.actors[0]
    w.pieces=[]
    a.x=0;a.z=0
    move(w,a,dx,dz,.05)
    assert.ok(Math.max(Math.abs(a.x),Math.abs(a.z))<=limit-radius)
    if(dz<0)assert.ok(a.z>=-7.5+radius)
  }
})
test('a dragon cannot scale a hedge from level ground',()=>{
  const w=create(),a=w.actors[0]
  move(w,a,0,-9,.05)
  assert.ok(a.z>=-5.6+radius)
  assert.equal(a.y,0)
})
for(const fps of [20,23,30,60,90,120,144]){
  test('locked fort, stair ascent and landing at '+fps+' fps',()=>{
    const w=create(),peak=[0,0]
    const p=w.pieces[5]
    assert.equal(level(p,p.x,p.z-1.79),height)
    for(let i=1;i<=24*fps;i++){
      script(w,i/fps,1/fps)
      if(i===12*fps)assert.ok(w.pieces.slice(0,5).every(b=>b.lock==='blue'))
      for(const j of [0,1])peak[j]=Math.max(peak[j],w.actors[2+j].y)
    }
    for(const j of [0,1]){
      const a=w.actors[2+j]
      assert.equal(peak[j],height)
      assert.equal(w.pieces[5+j].lock,'orange')
      assert.equal(a.y,0)
      assert.ok(a.z<-3&&a.z>-5.6&&Math.abs(a.x)<3.6)
    }
  })
}
