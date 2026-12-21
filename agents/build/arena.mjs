import {lessonLayout,maxGap} from './relative.mjs'
import {construction,setup,decisionEnd} from './construction.mjs'
import {search,shelter} from './search.mjs'
import {quadLayout} from './quad.mjs'
import {placements,yawError,gardenPlacements} from './placement.mjs'
import {candidate} from './layouts.mjs'
import {steering} from './steering.mjs'
import {create,north} from '../../little-worlds/fort.mjs'
import {physics,local,core} from '../../little-worlds/physics.mjs'
import {visible} from '../recurrent/env.mjs'
import {rng} from '../game.mjs'

export const prep=100,end=400,period=20
const buildings=north.map(p=>({...p,width:p.w,depth:p.d,yaw:0}))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const unit=(a,b)=>{
  const d=dist(a,b)||1
  return {x:(b.x-a.x)/d,z:(b.z-a.z)/d}
}
function axes(p){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return [[c,-s],[s,c]]
}
function extent(p,x,z){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return (Math.abs(c*x-s*z)*p.width+Math.abs(s*x+c*z)*p.depth)/2
}
export function clearance(a,b){
  let gap=-Infinity
  for(const [x,z] of [...axes(a),...axes(b)])
    gap=Math.max(gap,Math.abs(x*(a.x-b.x)+z*(a.z-b.z))-extent(a,x,z)-extent(b,x,z))
  return gap
}

// Independent stream keeps hedge draws stable when scenery changes.
function addStones(w,seed){
  const random=rng(Math.imul(seed,1597334677)^2447)
  const count=2+Math.floor(random()*3)
  w.stones=[]
  for(let n=0;n<400&&w.stones.length<count;n++){
    const yaw=random()<.5?0:Math.PI/2
    const p={fixed:true,yaw,width:3.2+random()*2.6,depth:.95}
    p.x=(2*random()-1)*(10.6-extent(p,1,0))
    p.z=(2*random()-1)*(10.6-extent(p,0,1))
    if(w.actors.some(a=>local(p,a).gap<1.45))continue
    if([...w.pieces,...buildings,...w.stones].some(q=>clearance(p,q)<.32))continue
    w.stones.push(p)
    // Neither dragon may start cut off by permanent obstacles alone.
    if(flood(w).length.some(d=>d===40||d===0))w.stones.pop()
  }
  return w.stones.length===count
}

export function layout(seed,stage,longer=false){
  const random=rng(Math.imul(seed,2654435761)^8017)
  const range=(l,h)=>l+(h-l)*random()
  for(let retry=0;retry<500;retry++){
    const w=create()
    w.actors.length=3
    w.pieces.length=0
    if(stage===11){
      const garden=quadLayout(w,random,longer)
      if(w.pieces.length<2||flood(w,.2,false).closed)continue
      return garden
    }
    const center={x:range(-1.35,1.35),z:range(-.55,1.55)}
    if(stage===8)center.z=range(-4.9,-3.65)
    const rot=range(-Math.PI,Math.PI)
    const theta=range(0,Math.PI*2)
    for(const [i,a] of w.actors.entries()){
      const r=i===2?9.35:i?1.42:-1.42
      a.x=i===2?range(-7,7):center.x+r*Math.cos(theta)
      a.z=i===2?r:center.z+r*Math.sin(theta)
    }
    let attempts=0
    const missing=[0,1,1,1,2,5,5][stage]
    const start=Math.floor(random()*5)
    for(let i=0;i<5;i++){
      const loose=(i+5-start)%5<missing
      const angle=rot+i*Math.PI*2/5+range(-.035,.035)
      const dr=loose?[0,0,1.45,3.1,3.05,2.4,0][stage]:0
      const r=4.05+dr+range(-.18,.18)+(stage===5?range(-1.6,1.4):0)
      let x=stage===6?range(-9,9):center.x+r*Math.sin(angle)
      let z=stage===6?range(-8.8,9):center.z+r*Math.cos(angle)
      const jitter=loose?[0,.05,.09,.2,.24,.48,Math.PI][stage]:.045
      let yaw=angle+range(-jitter,jitter)
      let width=stage>=5?range(3.9,7.4):range(4.25,4.95)
      if(stage>6)({x,z,yaw,width}=candidate(stage,i,range,center,rot))
      if(stage>=5)width*=.85
      const depth=.8
      const p={x,z,yaw,width,depth,w:width,d:depth,angle:0,lock:loose||stage>6?null:'blue',held:null,stair:false}
      if(Math.abs(x)+extent(p,1,0)>10.83||Math.abs(z)+extent(p,0,1)>10.83||
         w.actors.some(a=>local(p,a).gap<1.24)||[...w.pieces,...buildings].some(q=>clearance(p,q)<.06)){
        if(stage>6&&++attempts<120||stage===6&&random()<.97){i--;continue}
        break
      }
      w.pieces.push(p)
    }
    if(w.pieces.length!==5)continue
    for(let i=4;i>0;i--){
      const j=Math.floor(random()*(i+1))
      ;[w.pieces[i],w.pieces[j]]=[w.pieces[j],w.pieces[i]]
    }
    if(stage>=5&&!addStones(w,seed))continue
    return {w,center}
  }
  throw Error('Could not place hedges '+seed+' '+stage)
}

// Flood only rigid barriers. Unlocked walls can be shoved by the seeker.
export function flood(w,cell=.5,lockedOnly=true){
  const half=(w.limit??11)-1
  const n=Math.round(2*half/cell)+1, map=new Int16Array(n*n),queue=new Int32Array(n*n)
  for(const p of [...buildings,...(w.stones??[]),...w.pieces]){
    if(lockedOnly&&p.lock===null)continue
    const fixed=p.lock===undefined
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
    const dx=extent(p,1,0)+1.15,dz=extent(p,0,1)+1.15
    const [width,depth]=fixed?[p.width,p.depth]:core(p)
    const u=width/2,v=depth/2
    const right=Math.min(n-1,(p.x+half+dx)/cell),bottom=Math.min(n-1,(p.z+half+dz)/cell)
    for(let j=Math.max(0,Math.ceil((p.z+half-dz)/cell));j<=bottom;j++){
      for(let i=Math.max(0,Math.ceil((p.x+half-dx)/cell));i<=right;i++){
        const x=i*cell-half-p.x,z=j*cell-half-p.z
        const ax=Math.max(0,Math.abs(c*x-s*z)-u),az=Math.max(0,Math.abs(s*x+c*z)-v)
        if(ax*ax+az*az<1.12**2)map[j*n+i]=-1
      }
    }
  }
  function blockDisc(a,radius){
    const i=Math.round((a.x+half)/cell),j=Math.round((a.z+half)/cell),r=Math.ceil(radius/cell)
    for(let z=Math.max(0,j-r);z<=Math.min(n-1,j+r);z++)
      for(let x=Math.max(0,i-r);x<=Math.min(n-1,i+r);x++)
        if((x*cell-half-a.x)**2+(z*cell-half-a.z)**2<radius**2)map[z*n+x]=-1
  }
  if(w.fountain)blockDisc(w.fountain,w.fountain.radius+1.15)
  for(const a of w.actors)if(a.found)blockDisc(a,2.3)
  function index(a){
    const i=Math.round((a.x+half)/cell),j=Math.round((a.z+half)/cell),at=j*n+i
    if(map[at]!==-1)return at
    let nearest=-1,d=Infinity
    for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++){
      if(x<0||z<0||x>=n||z>=n||map[z*n+x]===-1)continue
      const delta=(a.x+half-x*cell)**2+(a.z+half-z*cell)**2
      if(delta<d){nearest=z*n+x;d=delta}
    }
    return nearest
  }
  const origin=index(w.actors[2])
  let head=0,tail=0
  if(origin>=0){map[origin]=1;queue[tail++]=origin}
  function visit(j,value){if(map[j]===0){map[j]=value;queue[tail++]=j}}
  while(head<tail){
    const at=queue[head++],value=map[at]+1
    if(at%n)visit(at-1,value)
    if(at%n<n-1)visit(at+1,value)
    visit(at-n,value);visit(at+n,value)
  }
  const targets=w.actors.slice(0,2).map(index)
  const closed=origin>=0&&targets.every(i=>i>=0&&map[i]===0)
  const length=targets.map(i=>i<0?0:map[i]?(map[i]-1)*cell:40)
  // Keep the flood for reachability, but skip grid turns when the whole
  // corridor is clear. Check both neighboring cells at diagonal crossings.
  function clearSegment(from,to){
    const dx=to.x-from.x,dz=to.z-from.z
    const steps=Math.ceil(Math.hypot(dx,dz)*4/cell)
    let prev
    for(let k=0;k<=steps;k++){
      const t=k/(steps||1)
      const x=Math.round((from.x+dx*t+half)/cell)
      const z=Math.round((from.z+dz*t+half)/cell)
      if(x<0||z<0||x>=n||z>=n||map[z*n+x]<=0)return false
      if(prev&&(map[prev.z*n+x]<=0||map[z*n+prev.x]<=0))return false
      prev={x,z}
    }
    return true
  }
  const waypoint=(goal,freeAngle=false)=>{
    let at=goal?index(goal):targets[+(length[1]<length[0])]
    if(!goal&&w.actors[0].found)at=targets[1]
    if(!goal&&w.actors[1].found)at=targets[0]
    if(at<0||!map[at])return null
    if(freeAngle&&goal&&clearSegment(w.actors[2],goal))return goal
    while(map[at]>4){
      if(freeAngle){
        const point={x:(at%n)*cell-half,z:Math.floor(at/n)*cell-half}
        if(clearSegment(w.actors[2],point))return point
      }
      const d=map[at]-1
      if(at%n&&map[at-1]===d)at--
      else if(at%n<n-1&&map[at+1]===d)at++
      else if(map[at-n]===d)at-=n
      else at+=n
    }
    return {x:(at%n)*cell-half,z:Math.floor(at/n)*cell-half}
  }
  return {closed,length,waypoint,cost:p=>(map[index(p)]-1)*cell,accessible:p=>{
    const i=index(p)
    return i>=0&&map[i]>0
  }}
}

export const dim=16,options=6
export function match(seed,stage=6,learnLocks=false,level=5,controller=null,continuous=false){
  const prep=learnLocks?setup:100,end=prep+300
  const {w,center}=layout(seed,stage)
  const vision=learnLocks==='vision',relative=vision||learnLocks==='relative'
  if(relative&&level<5){
    for(let retry=0;;retry++){
      lessonLayout(w,center,seed+retry,level)
      const rects=w.pieces.map(p=>{
        const [width,depth]=core(p)
        return {...p,width,depth}
      })
      if(rects.every(p=>w.actors.every(a=>local(p,a).gap>=1.15)&&
        [...rects,...buildings].every(q=>p===q||clearance(p,q)>=0)&&
        Math.abs(p.x)+extent(p,1,0)<10.81&&Math.abs(p.z)+extent(p,0,1)<10.81))break
      if(retry===100)throw Error('No clear construction exercise')
    }
  }
  const engine=physics(w),[left,right,seeker]=w.actors
  const tools=learnLocks?construction(w,center,engine,relative,controller,vision):null
  const blue=[left,right],task=[null,null]
  const state={w,tools,prep,end,unlocks:0,found:0,dir:0,t:0,hidden:0,closed:false,locks:0,moved:0}
  // Sample plausible viewing positions reachable from outside. Only locked
  // pieces count for this shaping term so a loose wall cannot earn credit.
  function exposure(f){
    const barriers={stones:w.stones,pieces:w.pieces.filter(p=>p.lock)}
    let rays=0,leaks=0
    for(let i=0;i<48;i++){
      const angle=i*Math.PI/24
      const eye={x:center.x+6.6*Math.cos(angle),z:center.z+6.6*Math.sin(angle),y:0}
      if(Math.max(Math.abs(eye.x),Math.abs(eye.z))>9.85||!f.accessible(eye))continue
      for(const a of blue)if(dist(eye,a)<=8.5){
        rays++
        if(visible(barriers,eye,a))leaks++
      }
    }
    return rays?leaks/rays:1
  }
  // Track exact joins separately from the gradual training reward.
  // Restrict partial credit to locked hedges near the home garden.
  function joins(gradual=false){
    const fixed=[...(w.stones??[]),...w.pieces.filter(p=>p.lock)]
    let connected=0
    for(const p of fixed)if(p.lock&&(!gradual||dist(p,center)<4.5)){
      for(const sign of [-1,1]){
        const end={x:p.x+sign*Math.cos(p.yaw)*p.width/2,z:p.z-sign*Math.sin(p.yaw)*p.width/2}
        let gap=1.25
        for(const q of fixed)if(q!==p)gap=Math.min(gap,local(q,end).gap)
        connected+=gradual?(1-gap/1.25)**2:Number(gap<.045)
      }
    }
    return connected
  }
  function topology(){
    const parts=[...w.stones,...w.pieces.filter(p=>p.lock)]
    const groups=parts.map((_,i)=>i)
    let links=0
    parts.forEach((p,i)=>{
      for(let j=0;j<i;j++)if(groups[i]!==groups[j]&&clearance(p,parts[j])<=.015){
        const old=groups[j]
        for(let k=0;k<groups.length;k++)if(groups[k]===old)groups[k]=groups[i]
        links++
      }
    })
    return links
  }
  const potential=()=>{
    if(continuous)return .025*joins(true)
    const f=flood(w)
    const angular=vision?(tools.view(0).exposed+tools.view(1).exposed)/2:0
    return (controller?.precision ? .75*topology()+.55*joins(true)+(f.closed?3:0):0)-2.5*angular+(relative ? -.19*maxGap(w,center) : 0)+(f.closed?(tools?3:1):0)-2*exposure(f)+.38*joins()+(tools ? .36*joins(true) : 0)+f.length.reduce((s,d)=>s+Math.min(d,24)/96,0)
  }
  const place=stage===11?gardenPlacements(center):placements(center,left,w.stones)
  const steer=steering(w,center)
  let prior=potential()
  function observe(i){
    const a=blue[i],mate=blue[1-i],out=[]
    for(const p of w.pieces){
      const dir=unit(center,p),r=dist(center,p),side=Math.cos(p.yaw)*dir.x-Math.sin(p.yaw)*dir.z
      const near=w.pieces.filter(q=>p!==q&&q.lock).map(q=>clearance(p,q)).sort((a,b)=>a-b)
      out.push((p.x-a.x)/10,(p.z-a.z)/10,dist(p,a)/10,dist(p,mate)/10,p.width/7,p.depth,r/8,
        Math.abs(side),Math.sin(2*p.yaw),Math.cos(2*p.yaw),+(p.lock!==null),
        (near[0]??10)/10,(near[1]??10)/10,+!!p.held,dist(p,seeker)/20,state.t/prep)
    }
    return out
  }
  function proposal(i,id){
    if(tools)return state.t<decisionEnd?tools.proposal(i,id):null
    if(blue[i].held)return task[i]
    if(stage===11&&state.t>=80)return null
    const p=w.pieces[Math.floor(id/options)]
    if(!p||p.lock||p.held)return null
    const d=unit(p,center),amount=Math.min(3,id%options)*1.5
    return {p,goal:{x:p.x+d.x*amount,z:p.z+d.z*amount},start:{x:p.x,z:p.z},amount,since:state.t}
  }
  function resolve(job,id,reserved){
    if(tools||!job||job.p.held||id%options<4)return job
    const goal=place(job.p,w.pieces,reserved,id%options-4)
    if(goal)job.goal=goal
    else if(stage===11)return null
    return job
  }
  function intent(i,id){
    return resolve(proposal(i,id),id,blue[1-i].held?task[1-i]?.goal:null)
  }
  function choose(actions,first=0){
    for(let i=0;i<2;i++)task[i]=proposal(i,actions[i])
    if(task[0]&&task[0].p===task[1]?.p){
      const p=task[0].p
      task[dist(left,p)>dist(right,p)?0:1]=null
    }
    if(tools){
      const slot=task[first]?.goal.slot
      if(slot!==undefined&&task[1-first]?.goal.slot===slot)task[1-first]=null
      return
    }
    let reserved=task.find(job=>job?.p.held)?.goal
    for(const i of [first,1-first]){
      task[i]=resolve(task[i],actions[i],reserved)
      if(task[i]?.goal.slot!==undefined||task[i]?.goal.yaw!==undefined)reserved=task[i].goal
    }
  }
  function motor(a,target,speed){
    if(!target)return {}
    const d=unit(a,target),v=Math.min(speed,dist(a,target)*9)
    return {x:d.x*v,z:d.z*v}
  }
  function builder(a,i){
    const job=task[i]
    if(tools){
      if(!job&&level<5)return motor(a,{x:center.x+(i ? .93:-.93),z:center.z+(i ? .74:-.74)},4.2)
      if(!job)return state.t>=decisionEnd?hide(a):motor(a,{x:center.x+(i?1.26:-1.26),z:center.z},4.2)
      const result=tools.move(a,job,motor,state.t%period===period-1,state.t*2)
      if(typeof result!=='string')return result
      if(result==='Locked')state.locks++
      if(result==='Unlocked')state.unlocks++
      task[i]=null
      return {}
    }
    if(!job&&stage===11&&state.t>=80)return hide(a)
    if(!job)return motor(a,{x:center.x+(i?1.4:-1.4),z:center.z},3.7)
    const {p,goal,start,amount}=job
    const error=goal.yaw===undefined?0:yawError(goal.yaw,p.yaw)
    if(stage===11&&!a.held&&state.t>prep-18&&dist(a,p)>3.5){
      task[i]=null
      return motor(a,{x:center.x+(i?1.26:-1.26),z:center.z},4.5)
    }
    const ready=engine.nearest(a)===p
    if(ready&&!a.held&&amount)engine.action(a,'grab')
    // Give a long carry one extra decision period before committing the lock.
    const arrived=dist(p,goal)<.28&&Math.abs(error)<.11
    const extend=goal.yaw!==undefined&&a.held&&state.t-job.since<period&&
      state.t<prep-1&&(dist(p,goal)>.85||Math.abs(error)>.32)
    if(ready&&(!amount||arrived||(state.t%period===period-1&&!extend))){
      if(engine.action(a,'place',goal)==='Locked'){
        state.locks++
        if(dist(p,start)>.65)state.moved++
      }
      task[i]=null
      return {}
    }
    if(!a.held)return motor(a,p,5.3)
    const cmd=motor(a,{x:a.x+goal.x-p.x,z:a.z+goal.z-p.z},4.35)
    if(Math.abs(error)>.08)cmd.turn=Math.sign(error)
    return cmd
  }
  const cover=[]
  function hide(a){
    if(!cover[a.id]||state.t%6===0)cover[a.id]=shelter(w,center,a)
    return motor(a,cover[a.id],3.9)
  }
  const hunt=search(w,engine,motor,steer)
  function step(){
    const inputs={}
    if(state.t<prep){
      for(let i=0;i<2;i++)inputs[i]=builder(blue[i],i)
    }else if(state.found<2){
      if(stage===11)for(const a of blue)if(!a.found)inputs[a.id]=hide(a)
      inputs[2]=hunt.move(state.t,()=>flood(w))
    }
    const half=state.t*2+1
    if(controller&&state.t<prep&&task.some(job=>job?.next===half)){
      engine.step(.05,inputs)
      for(let i=0;i<2;i++)if(task[i]?.next===half)inputs[i]=tools.drive(blue[i],task[i],half)
      engine.step(.05,inputs)
    }else if(state.found<2)engine.step(.1,inputs)
    if(relative)tools.refresh()
    state.t++
    if(state.t===prep)state.closed=flood(w).closed
    if(state.t>prep){
      if(continuous)state.visible=+hunt.detect(true)
      else if(state.found<2&&hunt.detect())state.found++
      state.hidden+=(2-state.found)/2
    }
  }
  function build(actions,weight,first=0){
    choose(actions,first)
    for(let j=0;j<period&&state.t<prep;j++)step()
    const next=potential()
    const reward=weight*(next-prior)
    prior=next
    return reward
  }
  function advance(actions,weight){
    let reward=build(actions,weight)
    if(state.t===prep){
      while(state.t<end)step()
      reward+=state.hidden/(end-prep)
    }
    return reward
  }
  return Object.assign(state,{step,advance,center,intent,observe,choose,exposure,hunt,joins,topology,build})
}
