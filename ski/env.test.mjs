import test from 'node:test'
import assert from 'node:assert/strict'
import {shortestLength,wallPenalty,wallContactRate,dt,minimumTurns,size,maxSpeed,treeRadius,treeEntryPenalty,treePenalty,stopPose,stopTime,pushAction,policy,canTilt,snowPath,opening,cellSize,reset,step,terrain,skate,waterLevel,bound} from './env.mjs'
import weights from './policy.json' with {type:'json'}
function sample(){
  return {...reset(1),heights:Array((size+1)**2).fill(0),y:0,heading:Math.PI/2,x:0,z:0,goal:{x:9.64,z:9.64},obstacles:[],vx:3}
}
test('trees and walls stop motion without ending the episode',()=>{
  const s=sample()
  s.obstacles=[{type:'tree',x:1,z:0,r:1}]
  assert.equal(step(s,0),-treePenalty)
  assert.ok(s.x<.01)
  assert.equal(s.done,null)
  s.x=bound
  step(s,0)
  assert.ok(s.x<=bound)
  assert.equal(s.done,null)
})
test('water ends the episode, only the goal pays once',()=>{
  const s=sample()
  s.obstacles=[{type:'hole',x:0,z:0,r:1.52}]
  assert.equal(step(s,0),0)
  assert.equal(s.done,null)
  assert.ok(s.y<0&&s.y>waterLevel)
  for(let i=0;i<20&&!s.done;i++)step(s,0)
  assert.equal(s.y,waterLevel)
  assert.equal(s.done,'hole')
  const g=sample()
  g.goal={x:.5,z:0}
  assert.equal(step(g,0),1)
  assert.equal(g.done,'goal')
  assert.equal(step(g,0),0)
})
test('saved policy on fresh maps',()=>{
  let wins=0
  for(let i=20000;i<20100;i++){
    const s=reset(i),path=s.path
    while(!s.done){const tilt=policy(s,path,weights);step(s,tilt,pushAction(s,tilt,weights))}
    wins+=Number(s.done==='goal')
  }
  assert.ok(wins>=90)
})
test('alternating pushes leave a sustained unpowered glide',()=>{
  const s=sample()
  s.vx=0
  for(let i=0;i<6;i++)step(s,0)
  const speed=Math.hypot(s.vx,s.vz),side=s.side
  assert.ok(speed>2)
  for(let i=0;i<18;i++){
    step(s,0)
    assert.ok(Math.abs(Math.hypot(s.vx,s.vz)-speed)<1e-8)
  }
  step(s,0)
  assert.equal(s.side,-side)
})
test('all nine start and finish pairs on an eight by eight mountain',()=>{
  const corners=new Set()
  for(let seed=0;seed<100;seed++){
    const s=reset(seed)
    assert.ok(s.x<0&&s.z<0)
    assert.ok([0,1,8].includes(s.startIndex))
    assert.ok([63,62,55].includes(s.goalIndex))
    corners.add([s.startIndex,s.goalIndex].join())
    assert.equal(s.cells.length,64)
    assert.equal(new Set(s.cells.map(c=>[c.x,c.z].join())).size,64)
    for(const [i,p] of [[s.startIndex,s.start],[s.goalIndex,s.goal]]){
      assert.equal(s.cells[i].x,p.x)
      assert.equal(s.cells[i].z,p.z)
      assert.ok(!s.cells[i].cuts)
    }
    for(const p of [s.start,s.goal]){
      assert.equal(s.cells.find(c=>c.x===p.x&&c.z===p.z).type,'empty')
    }
  }
  assert.equal(corners.size,9)
})
test('a supported binding prevents a drop',()=>{
  const s=sample()
  s.heading=s.vx=0
  s.obstacles=[{type:'hole',x:1.4,z:0,r:1.52}]
  step(s,0)
  assert.equal(s.y,0)
})
test('opposing tilt inputs give identical launches then symmetric carving',()=>{
  const a=sample(),b=sample()
  a.vx=b.vx=0
  for(let i=0;i<30;i++){
    assert.equal(canTilt(a),false)
    step(a,1);step(b,-1)
    assert.deepEqual([a.x,a.z,a.tilt],[b.x,b.z,0])
  }
  assert.ok(canTilt(a))
  assert.equal(a.kicks,2)
  step(a,1);step(b,-1)
  assert.ok(a.tilt>0&&a.tilt===-b.tilt)
  assert.ok(a.vz>b.vz)
  assert.equal(typeof policy(a,a.path,weights),'number')
})
test('mountains descend right and down, with trees on slopes',()=>{
  let trees=0
  for(let seed=0;seed<100;seed++){
    const s=reset(seed)
    assert.equal(new Set(s.heights).size,s.levels)
    assert.ok(s.levels>=4&&s.levels<=6)
    for(const p of s.cells){
      const {gx,gz}=terrain(s,p.x,p.z)
      if(p.type==='tree'&&(gx||gz))trees++
      for(const offset of [-1,1]){
        const t=terrain(s,p.x+offset,p.z+offset)
        assert.ok(t.gx<=0&&t.gz<=0)
      }
    }
  }
  assert.ok(trees>0)
})
test('gravity accelerates a resting skier downhill without a kick',()=>{
  const s=reset(12)
  s.obstacles=[]
  s.kicks=2
  const p=s.cells.find(c=>terrain(s,c.x,c.z).gx<0)
  s.x=p.x;s.z=p.z
  step(s,0)
  assert.ok(s.vx>0&&s.stroke===0)
})
test('two opposite pushes then parallel carving without propulsion',()=>{
  const s=sample()
  s.vx=0
  for(let i=0;i<48;i++){
    step(s,0)
    if(i===5)assert.ok(Math.abs(skate(s,-1).x)>Math.abs(skate(s,1).x))
    if(i===29)assert.ok(Math.abs(skate(s,1).x)>Math.abs(skate(s,-1).x))
  }
  const speed=Math.hypot(s.vx,s.vz)
  const angle=Math.atan2(s.vz,s.vx)
  for(let i=0;i<60;i++){
    const {vx,vz}=s
    step(s,1)
    assert.ok(vx*s.vz-vz*s.vx>0)
    assert.equal(s.kicks,2)
    assert.equal(skate(s,1).yaw-skate(s,-1).yaw,0)
    assert.ok(Math.abs(Math.hypot(s.vx,s.vz)-speed)<1e-8)
    if(i===5)assert.ok(Math.abs(Math.atan2(s.vz,s.vx)-angle)<.44)
  }
})
test('clear DFS route and forest placement across 1000 maps',()=>{
  let full=0,half=0
  for(let seed=0;seed<1000;seed++){
    const {cells,obstacles,startIndex,goalIndex}=reset(seed)
    const path=snowPath(cells,startIndex,goalIndex)
    assert.equal(path[0],startIndex)
    assert.equal(path.at(-1),goalIndex)
    for(const [j,i] of path.entries()){
      assert.equal(cells[i].type,'empty')
      if(j){
        const prev=path[j-1]
        assert.equal(Math.abs(i%size-prev%size)+Math.abs(Math.floor(i/size)-Math.floor(prev/size)),1)
      }
    }
    for(const cell of cells.filter(c=>c.type==='tree')){
      assert.ok(obstacles.includes(cell))
      if(cell.forest==='full'){full++;assert.equal(cell.trees.length,5)}
      else{half++;assert.equal(cell.trees.length,3)}
      for(const tree of cell.trees)for(const [x,z,d] of cell.planes)
        assert.ok((tree.x-cell.x)*x+(tree.z-cell.z)*z<d)
    }
  }
  assert.ok(full>half&&half>0)
})
test('no snow support or hidden wall at shared water edges',()=>{
  const s=sample()
  s.obstacles=[-1,1].map(x=>({x,z:0,r:1,type:'hole'}))
  assert.ok(opening(s,0,0))
  s.x=-.2
  for(let i=0;i<6;i++)step(s,0)
  assert.ok(s.y<0&&s.x>.3)
  assert.equal(s.falling,s.obstacles[1])
})
test('level counts, flat landings and smooth ski pitch at ramp seams',async()=>{
  const {runner,posture}=await import('./snow.mjs')
  const levels=new Set()
  for(let seed=0;seed<150;seed++){
    const s=reset(seed)
    levels.add(s.levels)
    for(const p of [s.start,s.goal]){
      const h=terrain(s,p.x,p.z).y
      for(const dx of [-1.5,1.5])for(const dz of [-1.5,1.5])
        assert.equal(terrain(s,p.x+dx,p.z+dz).y,h)
    }
    for(let i=1;i<size;i++){
      const x=(i-size/2)*cellSize
      const pitch=t=>runner(s,t,0,Math.PI/2).pitch
      assert.ok(Math.abs(pitch(x-.001)-pitch(x+.001))<.002)
      assert.ok(Math.abs(posture(s,x-.001,0).gx-posture(s,x+.001,0).gx)<.002)
    }
  }
  assert.deepEqual([...levels].sort(),[4,5,6])
})
test('rapidly reversing tilt requests cannot snap the skier across the skis',()=>{
  const s=sample()
  s.kicks=2
  for(let i=0;i<90;i++){
    const before=s.tilt,rate=s.rollRate
    step(s,Math.floor(i/15)%2?-1:1)
    assert.ok(Math.abs(s.tilt-before)<=2.6/30+1e-9)
    assert.ok(Math.abs(s.rollRate-rate)<=.56*5.2+1e-9)
  }
})
test('flat snow permits an extra push and slopes reject it',()=>{
  const s=sample()
  s.kicks=2
  step(s,0,true)
  assert.equal(s.kicks,3)
  assert.ok(s.vx>3)
  step(s,0,true)
  assert.equal(s.kicks,3)
  const slope=reset(71)
  slope.kicks=2
  slope.obstacles=[]
  const p=slope.cells.find(c=>terrain(slope,c.x,c.z).gx<0)
  slope.x=p.x;slope.z=p.z
  step(slope,0,true)
  assert.equal(slope.kicks,2)
})
test('the snow lip supports clipped corners and joined holes stay open',()=>{
  let corner=false,joined=false
  for(let seed=0;seed<50;seed++){
    const s=reset(seed)
    for(const o of s.obstacles.filter(o=>o.type==='hole')){
      if(o.corners[0]===1){
        assert.ok(!opening(s,o.x+o.r-.35,o.z-o.r+.35))
        assert.ok(opening(s,o.x+o.r-.75,o.z-o.r+.75))
        corner=true
      }
      if(!o.edges[1]){
        assert.ok(opening(s,o.x+o.r,o.z))
        joined=true
      }
    }
  }
  assert.ok(corner&&joined)
})
test('full forest blocks entry while half forest leaves the other triangle open',()=>{
  for(const kind of ['full','half']){
    const o=Array.from({length:12},(_,i)=>reset(i)).flatMap(s=>s.obstacles).find(o=>o.forest===kind)
    const s=sample()
    s.obstacles=[{...o,x:0,z:0}]
    s.kicks=2;s.vx=0
    if(kind==='half'){
      const [nx,nz]=o.planes[2]
      s.x=nx;s.z=nz
      assert.equal(step(s,0),-treeEntryPenalty)
      assert.deepEqual([s.x,s.z],[nx,nz])
      s.x=-nx*.1;s.z=-nz*.1
      step(s,0)
      assert.ok(Math.abs(s.x*nx+s.z*nz)<1e-8)
    }else{
      s.x=o.r-.1
      step(s,0)
      assert.equal(s.x,o.r)
    }
    assert.equal(s.done,null)
  }
})
test('diagonal water is open across its center and wide enough for both skis',()=>{
  let checked=0
  const models=new Set()
  for(let seed=0;seed<60;seed++){
    const s=reset(seed)
    for(const cell of s.cells)for(const tree of cell.trees??[])models.add(tree.model)
    for(const {x,z,sx,sz} of s.cuts){
      for(const offset of [-1.3,0,1.3]){
        assert.ok(opening(s,x+offset*sx,z+offset*sz))
      }
      assert.ok(!opening(s,x+sx*cellSize/2,z+sz*cellSize/2))
      checked++
    }
  }
  assert.ok(checked>0)
  assert.deepEqual([...models].sort(),[0,1,2])
})
test('finish glide holds heading and stays within the finish cell from every approach',()=>{
  for(let i=0;i<360;i++){
    const s=sample(),a=i*Math.PI/180
    s.goal={x:0,z:0}
    s.kicks=2
    s.heading=a
    s.vx=maxSpeed*Math.sin(a);s.vz=maxSpeed*Math.cos(a)
    s.x=-s.vx;s.z=-s.vz
    while(!s.done)step(s,0)
    assert.equal(s.done,'goal')
    for(let frame=0;frame<=60;frame++){
      const p=stopPose(s,frame/60)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<=cellSize/2)
    }
    assert.equal(stopPose(s,1).yaw,s.heading)
  }
})

test('a sustained scrape costs once, separation and reentry cost again',()=>{
  const s=sample()
  s.kicks=2
  s.obstacles=[{type:'tree',x:1,z:0,r:1}]
  assert.equal(step(s,0),-treePenalty)
  s.vx=1
  assert.equal(step(s,0),0)
  s.vx=-2
  assert.equal(step(s,0),0)
  s.vx=3
  assert.equal(step(s,0),-treePenalty)
  assert.equal(s.treeHits,2)
  assert.equal(s.done,null)
  s.goal={x:.5,z:0}
  assert.equal(step(s,0),1)
  assert.equal(s.done,'goal')
})
test('goal entry starts a straight glide with quadratic speed decay',()=>{
  const s=sample()
  s.goal={x:0,z:0}
  s.x=-cellSize/2-.01
  s.z=.8
  s.kicks=2
  step(s,0)
  assert.equal(s.done,'goal')
  for(const t of [0,.25,.5,.75,1]){
    const p=stopPose(s,t*stopTime)
    assert.equal(p.z,s.z)
    const next=stopPose(s,t*stopTime+1e-6)
    assert.ok(Math.abs((next.x-p.x)/1e-6-s.vx*(1-t)**2)<1e-5)
  }
  assert.deepEqual(stopPose(s,stopTime),stopPose(s,2))
})
test('coasting over flat snow preserves speed without pushes',()=>{
  const s=sample()
  s.x=-9;s.kicks=2
  for(let i=0;i<150;i++)step(s,0)
  assert.equal(s.vx,3)
  assert.ok(Math.abs(s.x-6)<1e-8)
})
test('snow slopes into a hole from the neighboring cell',async()=>{
  const {snowHeight,bankWidth,bankDepth}=await import('./snow.mjs')
  const s=sample()
  s.cuts=[]
  s.obstacles=[{type:'hole',x:0,z:0,r:1}]
  assert.equal(snowHeight(s,1,0),-bankDepth)
  for(const t of [.25,.5,.75]){
    assert.ok(Math.abs(snowHeight(s,1+bankWidth*t,0)+bankDepth*(1-t))<1e-9)
  }
  assert.equal(snowHeight(s,1+bankWidth+.01,0),0)
})

test('most lake cells share an edge with water but isolated holes still occur',()=>{
  let isolated=0,water=0
  for(let seed=0;seed<200;seed++){
    const {cells}=reset(seed)
    const wet=i=>cells[i]?.type==='hole'
    for(let i=0;i<cells.length;i++){
      if(!wet(i))continue
      water++
      if(wet(i-size)||wet(i+size)||(i%size&&wet(i-1))||(i%size<size-1&&wet(i+1)))continue
      isolated++
    }
  }
  assert.ok(isolated>0&&isolated<water*.1)
})

test('flat gliding holds the speed cap',()=>{
  const s=sample()
  s.kicks=2
  s.vx=maxSpeed+1
  for(let i=0;i<20;i++){
    step(s,0)
    assert.ok(Math.abs(s.vx-maxSpeed)<1e-10)
  }
})

test('straight to diagonal counts once and blocked corners prevent shortcuts',()=>{
  const cells=Array.from({length:size*size},()=>({type:'empty'}))
  assert.equal(minimumTurns(cells,0,2*size+2),0)
  assert.equal(minimumTurns(cells,0,2*size+3),1)
  cells[1].type='tree'
  assert.equal(minimumTurns(cells,0,2*size+2),1)
})

test('every map requires two turns and half require three or more',()=>{
  let winding=0,short=0,long=0
  for(let seed=0;seed<1000;seed++){
    const s=reset(seed)
    const {cells,startIndex,goalIndex}=s
    const ratio=shortestLength(s)/Math.hypot(s.goal.x-s.start.x,s.goal.z-s.start.z)
    assert.ok(Number.isFinite(ratio)&&ratio>=1-1e-9)
    if(ratio<1.1)short++
    if(ratio>=1.35)long++
    const turns=minimumTurns(cells,startIndex,goalIndex)
    assert.ok(Number.isFinite(turns)&&turns>=2)
    if(turns>=3)winding++
  }
  assert.equal(winding,500)
  assert.ok(short>0&&short<100)
  assert.ok(long>0&&long<100)
})

test('skier radius costs once per tree cell entry, separate from solid impacts',()=>{
  const s=sample()
  const tree=reset(0).obstacles.find(o=>o.forest==='full')
  s.obstacles=[{...tree,x:0,z:0}]
  s.kicks=2
  s.vx=0
  s.x=s.z=tree.r+treeRadius*.8
  assert.equal(step(s,0),0) // outside the rounded corner
  s.z=0
  assert.equal(step(s,0),-treeEntryPenalty)
  assert.equal(step(s,0),0)
  assert.equal(s.treeHits,0)
  s.x=tree.r-.02
  assert.equal(step(s,0),-treePenalty)
  s.x=tree.r+treeRadius+.1
  assert.equal(step(s,0),0)
  s.x=tree.r+.2
  assert.equal(step(s,0),-treeEntryPenalty)
  assert.equal(s.treeEntries,2)
  assert.equal(s.done,null)
})

test('only exact wall contact costs reward, including continued sliding',()=>{
  for(const axis of ['x','z'])for(const sign of [-1,1]){
    const s=sample()
    s.kicks=2
    s.vx=axis==='z'?2:0
    s.vz=axis==='x'?2:0
    s[axis]=sign*(bound-.0001)
    assert.equal(step(s,0),0)
    s[axis]=sign*bound
    assert.equal(step(s,0),-wallPenalty-wallContactRate*dt)
    for(let i=0;i<10;i++)assert.equal(step(s,0),-wallContactRate*dt)
    assert.equal(s.wallHits,1)
    s[axis]=sign*(bound-.1)
    assert.equal(step(s,0),0)
    s['v'+axis]=sign*5
    assert.equal(step(s,0),-wallPenalty-wallContactRate*dt)
    assert.equal(s.wallHits,2)
    assert.equal(s.done,null)
  }
})

test('wall anticipation leaves parallel travel unchanged',()=>{
  const s=sample()
  s.kicks=2
  s.x=bound-.1
  s.vx=0
  s.vz=3
  const path=[{x:s.x,z:5}]
  const w=weights.slice(0,8)
  assert.equal(policy(s,path,[...w,.2,2]),policy(s,path,[...w,.2,0]))
  s.vx=1
  assert.ok(policy(s,path,[...w,.2,2])>policy(s,path,[...w,.2,0]))
})

test('route length measures visible diagonals and detours around water',()=>{
  const start={x:0,z:0},goal={x:4,z:4}
  const s={start,goal,cells:[{x:0,z:4,type:'empty'}],obstacles:[],cuts:[]}
  assert.equal(shortestLength(s),Math.hypot(4,4))
  s.obstacles.push({x:2,z:2,r:1,type:'hole'})
  assert.equal(shortestLength(s),8)
})

test('half-cell channels meet the four surrounding banks without extra rim segments',()=>{
  let checked=0
  for(let seed=0;seed<100;seed++){
    const s=reset(seed)
    for(const cell of s.cells.filter(c=>c.cuts)){
      const [{x,z,sx,sz}]=cell.cuts
      for(const tree of cell.trees??[])assert.ok(!opening(s,tree.x,tree.z))
      for(const [u,v] of [[x+sx*cellSize,z],[x,z+sz*cellSize]]){
        const banks=s.obstacles.filter(o=>o.type==='hole'&&Math.abs(o.x-u)<o.r+.001&&Math.abs(o.z-v)<o.r+.001)
        assert.ok(banks.length)
        for(const o of banks){
          const corner=v<o.z?(u>o.x?0:3):(u>o.x?1:2)
          assert.equal(o.corners[corner],3)
        }
        checked++
      }
    }
  }
  assert.ok(checked>0)
})
