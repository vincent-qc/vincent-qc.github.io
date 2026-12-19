import {reset,step,policy as propose,pushAction,dt,random} from './env.mjs'
import {writeFileSync} from 'node:fs'
const rand=random(948)
function courses(start,n){
  return Array.from({length:n},(_,i)=>[start+i,reset(start+i)])
}
function evaluate(w,maps,times){
  let walls=0,wallSeconds=0,entries=0,hits=0,hitRuns=0,wins=0,score=0,pushes=0,seconds=0
  for(const [seed,initial] of maps){
    // Geometry is immutable during a rollout. Reset the push noise for each policy.
    const s={...initial,rand:random(seed^12345)}
    const path=s.path
    while(!s.done){
      const a=propose(s,path,w)
      const tilt=s.tilt,rate=s.rollRate
      const reward=step(s,a,pushAction(s,a,w))
      score-=.035*dt
      // Small costs for unnecessary roll travel and abrupt changes of direction.
      score-=.004*Math.abs(s.tilt-tilt)+.00065*Math.abs(s.rollRate-rate)
      score+=reward
      if(s.done==='goal'){wins++;seconds+=s.steps*dt;times?.set(seed,s.steps*dt)}
    }
    walls+=s.wallHits
    wallSeconds+=s.wallSeconds
    entries+=s.treeEntries
    hits+=s.treeHits
    hitRuns+=Number(s.treeHits>0)
    pushes+=Math.max(0,s.kicks-2)
    if(s.done!=='goal')score-=1
  }
  return {wins,walls,wallSeconds,entries,hits,hitRuns,score:score/maps.length,seconds:seconds/wins,pushes:pushes/maps.length}
}
// Jointly train steering, waypoint clearance and push decisions.
import current from './policy.json' with {type:'json'}
const base=current.slice(0,8)
let mean=[...base,current[8]??.08,current[9]??1.3,current[10]??1.8],sd=[.55,.2,.08,.25,.08,.5,.7,.3,.08,.8,1]
const validation=courses(5000,400)
let best=evaluate(current,validation).score,policy=current
for(let g=0;g<14;g++){
  const maps=courses(g*64,64)
  const elite=Array.from({length:22},()=>{
    const w=mean.map((m,i)=>Math.max(0,Math.min([5,2,.65,3,.6,4.6,6,6,1.1,5,6][i],m+sd[i]*Math.sqrt(-2*Math.log(1-rand()))*Math.cos(6.283185*rand()))))
    return {w,...evaluate(w,maps)}
  }).sort((a,b)=>b.score-a.score).slice(0,5)
  const avg=f=>elite.reduce((sum,p)=>sum+f(p.w)/elite.length,0)
  mean=mean.map((_,i)=>avg(w=>w[i]))
  sd=sd.map((_,i)=>Math.sqrt(avg(w=>(w[i]-mean[i])**2)+.002))
  const {score}=evaluate(mean,validation)
  if(score>best){best=score;policy=mean}
}
writeFileSync(new URL('policy.json',import.meta.url),JSON.stringify(policy))
const test=courses(10000,1000)
const before=new Map(),after=new Map()
const previous=evaluate(current,test,before),trained=evaluate(policy,test,after)
const paired=[...before.keys()].filter(seed=>after.has(seed))
const avgTime=m=>paired.reduce((sum,key)=>sum+m.get(key),0)/paired.length
console.log({policy,previous,trained,paired:paired.length,before:avgTime(before),after:avgTime(after)})
