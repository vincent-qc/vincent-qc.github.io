import {search} from './search.mjs'
import {steering} from './steering.mjs'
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

test('Quad pairs one hedge with the ramp and keeps all gardens off the paths',()=>{
  const counts=new Set()
  for(let seed=0;seed<500;seed++){
    const {w}=layout(seed,11)
    counts.add(w.pieces.length)
    assert.equal(w.actors.length,3)
    assert.ok(w.pieces.length>=2&&w.pieces.length<=7)
    assert.equal(w.ramps.length,1)
    assert.ok(!flood(w,.2,false).closed)
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const inside=p=>sx*p.x>0&&sz*p.z>0
      const walls=w.stones.filter(inside),hedges=w.pieces.filter(inside)
      assert.ok(hedges.every(p=>p.depth===.95))
      if(inside(w.ramps[0])){
        assert.equal(walls.length,0)
        assert.equal(hedges.length,1)
        assert.equal(hedges[0].width,4.1)
        assert.equal(hedges[0].lock,null)
        assert.ok(clearance(hedges[0],w.ramps[0])>1)
        continue
      }
      assert.equal(walls.length+hedges.length,2)
      if(walls.length===2)assert.notEqual(walls[0].yaw,walls[1].yaw)
      if(hedges.length===1)assert.ok(hedges[0].width>=2.55&&hedges[0].width<=3.1)
      if(hedges.length===2)assert.ok(hedges.every(p=>p.width===4.1))
    }
    for(const p of [...w.stones,...w.pieces,...w.ramps]){
      assert.ok(Math.abs(p.x)-(p.yaw?p.depth:p.width)/2>2.5)
      assert.ok(Math.abs(p.z)-(p.yaw?p.width:p.depth)/2>2.5)
      for(const a of w.actors)assert.ok(local(p,a).gap>=1.24)
      for(const q of w.pieces)if(q!==p)assert.ok(clearance(p,q)>0)
    }
  }
  assert.deepEqual(counts,new Set([2,3,4,5,6,7]))
})

test('Quad policy and replay handle every hedge count',()=>{
  const params=JSON.parse(readFileSync(new URL('./fountain.json',import.meta.url)))
  const seen=new Set()
  for(let seed=0;seed<500&&seen.size<6;seed++){
    const round=builderRound(seed,params,11)
    const n=round.view.pieces.length
    if(seen.has(n))continue
    seen.add(n)
    assert.equal(round.sample(0),'Building · 0/'+n+' locked')
    round.sample(20)
    for(const p of round.view.pieces)assert.ok(Number.isFinite(p.x+p.z+p.yaw))
  }
  assert.equal(seen.size,6)
})

test('the Quad wedge carries the seeker smoothly onto either wall type',()=>{
  for(const fixed of [true,false]){
    const {w}=layout(1202,11),r=w.ramps[0],a=w.actors[2]
    delete w.fountain
    Object.assign(a,{x:0,z:3})
    Object.assign(r,{x:0,z:0,yaw:0})
    const landing={fixed,width:3.8,depth:.95,w:3.8,d:.95,x:0,z:-1.375,yaw:0,angle:0}
    w.stones=fixed?[landing]:[]
    w.pieces=fixed?[]:[landing]
    const sim=physics(w)
    let slope=0,onWall=false
    for(let t=0;t<18;t++){
      sim.step(.1,{2:{z:-4.4}})
      const q=local(r,a)
      if(!q.gap&&a.y>.1){
        assert.ok(Math.abs(a.y-(r.depth/2-q.z))<.01)
        slope++
      }
      if(!local(landing,a).gap&&a.y===1.8)onWall=true
    }
    assert.ok(slope>=3&&onWall)
    assert.equal(a.y,0)
    assert.ok(a.z<landing.z)
  }
})

test('the wedge can be carried but never locked',()=>{
  const {w}=layout(1202,11),p=w.ramps[0],a=w.actors[2]
  Object.assign(a,{x:p.x-Math.sign(p.x)*2.2,z:p.z})
  const sim=physics(w),x=p.x
  assert.equal(sim.action(a,'grab'),'Holding')
  assert.equal(a.held,p)
  sim.step(.75,{2:{x:-Math.sign(p.x)*4}})
  assert.ok(Math.abs(p.x-x)>1)
  assert.equal(sim.legal(a)[3],false)
  assert.equal(sim.action(a,'lock'),'Ramps cannot lock')
  assert.equal(a.held,p)
  sim.release(a)
  assert.equal(p.lock,null)
})

test('a found hider stays fixed and solid when pushed from either side',()=>{
  const {w}=layout(1200,11)
  w.stones=[];w.pieces=[];w.ramps=[];delete w.fountain
  const [first,other,seeker]=w.actors
  Object.assign(first,{x:0,z:0})
  Object.assign(other,{x:0,z:-4})
  Object.assign(seeker,{x:0,z:4})
  const sim=physics(w)
  sim.freeze(first)
  for(let t=0;t<30;t++){
    sim.step(.1,{0:{x:5},1:{z:4},2:{z:-4}})
    assert.equal(first.x,0)
    assert.equal(first.z,0)
    for(const a of [seeker,other])assert.ok(Math.hypot(a.x,a.z)>2.27)
  }
})

test('after a first sighting the seeker routes around the frozen hider to the next',()=>{
  const {w}=layout(1200,11)
  w.stones=[];w.pieces=[];w.ramps=[];delete w.fountain
  const [first,other,seeker]=w.actors
  Object.assign(first,{x:0,z:0})
  Object.assign(other,{x:0,z:-6})
  Object.assign(seeker,{x:0,z:4})
  const sim=physics(w)
  const hunt=search(w,sim,()=>({}),steering(w,{x:0,z:0}))
  assert.ok(hunt.detect())
  assert.ok(first.found&&!other.found)
  assert.equal(hunt.observe()[6],1)
  assert.equal(hunt.observe()[10],0)
  assert.ok(flood(w).waypoint())
  for(let t=0;t<100&&!other.found;t++){
    sim.step(.1,{2:hunt.move(t,()=>flood(w))})
    hunt.detect()
  }
  assert.ok(other.found)
  assert.equal(first.x,0)
  assert.equal(first.z,0)
  assert.equal(hunt.detect(),false)
})

test('Quad end joins cap a small sight gap against stone without moving the wall',()=>{
  const {w}=layout(1200,11)
  const p={x:-2.48,z:0,width:3.8,w:3.8,depth:.95,d:.95,yaw:0,angle:0,lightweight:true,lock:null}
  w.pieces=[p]
  delete w.fountain
  w.ramps=[]
  w.stones=[{fixed:true,x:1.9,z:0,width:3.8,depth:.95,yaw:0}]
  const a=w.actors[0]
  Object.assign(a,{x:-2,z:-1.7})
  const sim=physics(w)
  const eye={x:-.25,y:0,z:-3},target={x:-.25,y:0,z:3}
  assert.ok(visible(w,eye,target))
  assert.equal(sim.action(a,'place'),'Locked')
  assert.equal(w.stones[0].x,1.9)
  assert.ok(!visible(w,eye,target))
})

test('the replay preserves individual captures through the end of a round',()=>{
  const weights=JSON.parse(readFileSync(new URL('./fountain.json',import.meta.url)))
  for(let seed=0;seed<40;seed++){
    const round=builderRound(seed,weights,11)
    for(let t=10;t<20;t+=.1){
      const status=round.sample(t)
      if(!status.includes('1/2 found'))continue
      const body=round.view.actors.find(a=>a.found)
      const {x,z}=body
      round.sample(20)
      assert.ok(body.found)
      assert.ok(Math.hypot(body.x-x,body.z-z)<.45)
      assert.ok(round.view.actors[2].found===false)
      return
    }
  }
  assert.fail('No single-capture frame')
})

test('Quad fountain is seed-stable, blocks travel and leaves sight open',()=>{
  const {w}=layout(1,11)
  assert.deepEqual(w.fountain,layout(1,11).w.fountain)
  assert.equal(w.fountain.radius,1.57)
  assert.equal(layout(2,11).w.fountain,undefined)
  const a=w.actors[2]
  a.z=3
  assert.ok(visible(w,a,{x:0,z:-3,y:0}))
  assert.ok(!flood(w,.2).accessible({x:0,z:0}))
  const sim=physics(w)
  for(let i=0;i<15;i++){
    sim.step(.1,{2:{z:-5}})
    assert.ok(Math.hypot(a.x,a.z)>2.65)
  }
  assert.ok(flood(layout(2,11).w,.2).accessible({x:0,z:0}))
})

test('the seeker finds a new sightline past a fountain and a captured teammate',()=>{
  const {w}=layout(1,11)
  w.pieces=[];w.ramps=[]
  w.stones=[{x:0,z:-3.5,width:5,depth:.95,yaw:0,fixed:true}]
  const [first,other,seeker]=w.actors
  Object.assign(first,{x:0,z:3})
  Object.assign(other,{x:0,z:-6})
  Object.assign(seeker,{x:0,z:7})
  const sim=physics(w)
  const hunt=search(w,sim,()=>({}),steering(w,{x:0,z:-5}))
  assert.ok(hunt.detect()&&first.found&&!other.found)
  let detour=0
  for(let t=0;t<300&&!other.found;t++){
    sim.step(.1,{2:hunt.move(t,()=>flood(w))})
    detour=Math.max(detour,Math.abs(seeker.x))
    assert.ok(Math.hypot(seeker.x,seeker.z)>2.65)
    assert.ok(Math.hypot(seeker.x-first.x,seeker.z-first.z)>2.27)
    hunt.detect()
  }
  assert.ok(detour>2.5)
  assert.ok(other.found)
  assert.equal(first.z,3)
})

test('a first capture keeps playback running until the second capture or timeout',()=>{
  const params=JSON.parse(readFileSync(new URL('./fountain.json',import.meta.url)))
  for(let seed=1;seed<=24;seed++){
    const round=builderRound(seed,params,11)
    let first=null
    for(let tick=0;tick<=300;tick++){
      const t=10+tick/10
      const status=round.sample(t)
      if(status.includes('1/2 found')){
        first??=t
        assert.equal(round.duration,42)
        assert.equal(round.view.actors.filter(a=>a.found).length,1)
      }
      if(status.startsWith('Seeker wins')){
        assert.equal(round.view.actors.filter(a=>a.found).length,2)
        if(first!==null&&t-first>1)return
        break
      }
    }
  }
  assert.fail('No sustained two-target pursuit observed')
})

test('Quad teammate sees the proposed hedge and placement before either dragon moves',async()=>{
  const {teamView,teamDim,priority}=await import('./team.mjs')
  const g=match(6,11)
  const before=structuredClone(g.w)
  const x=teamView(g,1,4),goal=g.intent(0,4).goal
  assert.equal(x.length,teamDim*g.w.pieces.length)
  assert.equal(x[10],1)
  assert.equal(x[25],1)
  assert.equal(x[26],(goal.x-g.w.actors[1].x)/10)
  assert.equal(x[27],(goal.z-g.w.actors[1].z)/10)
  assert.equal(x[28],Math.cos(2*goal.yaw))
  assert.equal(x[teamDim+10],0)
  assert.deepEqual(g.w,before)
  assert.equal(priority(g),0)
  g.build([42,42],0)
  assert.equal(priority(g),1)
})

test('coordinated Quad plans never assign two hiders the same piece',async()=>{
  const {planQuad}=await import('./policy.mjs')
  const act=policy(JSON.parse(readFileSync(new URL('./team.json',import.meta.url))))
  assert.ok(act.team)
  for(let seed=1;seed<=12;seed++){
    const plan=planQuad(seed,act)
    for(const [a,b] of plan)if(a!==42&&b!==42)assert.notEqual(Math.floor(a/6),Math.floor(b/6))
    assert.deepEqual(plan.at(-1),[42,42])
  }
})

test('learned construction releases an unfinished carry without locking',()=>{
  const g=match(1850061,11,true)
  const p=g.w.pieces[3]
  g.choose([42,20])
  for(let i=0;i<16;i++)g.step()
  assert.equal(p.held,g.w.actors[1])
  assert.ok(Math.abs(local(p,p.held).x)<=.32*p.width)
  for(let i=0;i<4;i++)g.step()
  assert.equal(p.held,null)
  assert.equal(p.lock,null)
  assert.equal(g.locks,0)
  assert.ok(Math.abs(p.z-g.tools.slots[0].z)>1)
})

test('lock, unlock and carry are separate legal commands',async()=>{
  const {teamView}=await import('./team.mjs')
  const g=match(6,11,true),p=g.w.pieces[0]
  assert.deepEqual(teamView(g,0).slice(38,40),[1,0])
  assert.deepEqual(teamView(g,1,0).slice(38,44),[0,0,0,0,0,0])
  g.build([0,42],0)
  assert.equal(p.lock,'blue')
  assert.deepEqual(teamView(g,0).slice(38,44),[0,1,0,0,0,0])
  assert.equal(g.intent(0,2),null)
  g.build([1,42],0)
  assert.equal(p.lock,null)
  assert.equal(g.unlocks,1)
  assert.ok(g.intent(0,2))
  g.build([2,42],0)
  assert.equal(p.lock,null)
  assert.equal(g.locks,1)
})

test('the new setup lasts fifteen seconds and preserves thirty seconds of search',()=>{
  const g=match(6,11,true)
  for(let j=0;j<8;j++)g.build([42,42],0)
  assert.equal(g.t,150)
  assert.equal(g.t,g.prep)
  assert.equal(g.end-g.t,300)
  assert.equal(g.locks,0)
  assert.equal(g.found,0)
})

test('deployed construction policy uses seven decisions and a cover interval',async()=>{
  const {planQuad}=await import('./policy.mjs')
  const params=JSON.parse(readFileSync(new URL('./vision.json',import.meta.url)))
  const act=policy(params)
  assert.equal(act.learnLocks,'vision')
  for(const seed of [6,1850061,1950000]){
    const g=match(seed,11,act.learnLocks,5,act.motor),plan=planQuad(seed,act)
    assert.equal(plan.length,8)
    assert.deepEqual(plan.at(-1),[91,91])
    for(const [t,ids] of plan.entries()){
      const [a,b]=ids
      if(a<91&&b<91)assert.notEqual(Math.floor(a/13),Math.floor(b/13))
      const before=g.w.pieces.map(p=>p.lock)
      g.build(ids,0,t%2)
      g.w.pieces.forEach((p,j)=>{
        if(p.lock!==before[j])assert.ok(ids.includes(j*13+(p.lock?0:1)))
        assert.equal(p.held,null)
      })
    }
    const round=builderRound(seed,params,11)
    assert.equal(round.duration,47)
    assert.match(round.sample(14.9),/^Building/)
    assert.doesNotMatch(round.sample(15.1),/^Building/)
  }
})

test('partial join reward increases as a locked hedge closes a home gap',()=>{
  const g=match(6,11,true),{x,z}=g.center
  const p={x:x-1,z,width:2,depth:.95,yaw:0,lock:'blue'}
  const q={...p,x:x+1.9,lock:null}
  g.w.stones=[]
  g.w.pieces=[p,q]
  assert.equal(g.joins(true),0)
  q.lock='blue'
  const far=g.joins(true)
  q.x=x+1.2
  assert.ok(far>0&&g.joins(true)>far)
  assert.equal(g.joins(),0)
  q.x=x+1
  assert.equal(g.joins(),2)
  assert.equal(g.joins(true),2)
})
