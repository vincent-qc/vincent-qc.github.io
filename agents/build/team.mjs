import {scanCommands} from './lidar.mjs'
import {decisionEnd} from './construction.mjs'
import {period,dim,options} from './arena.mjs'

export const teamDim=30,wait=42
export const priority=g=>Math.floor(g.t/period)%2
export const busy=(g,i)=>g.t>=(g.tools?decisionEnd:80)||!!g.w.actors[i].held

// The eight wall bits encode both axes in each quadrant, home garden first.
export function teamView(g,i,peer=7*(g.tools?.count??options)){
  const {w,center}=g,a=w.actors[i],job=g.intent(1-i,peer),goal=job?.goal
  const walls=Array(8).fill(0)
  for(const p of w.stones)walls[(p.x*center.x<0?4:0)+(p.z>0?2:0)+Number(!!p.yaw)]=1
  const raw=g.observe(i),out=[]
  w.pieces.forEach((p,k)=>{
    const row=raw.slice(k*dim,(k+1)*dim)
    if(p.held||job?.p===p||busy(g,i))row[10]=1
    out.push(...row,...walls,Number(!!w.fountain),Number(job?.p===p),
      goal?(goal.x-a.x)/10:0,goal?(goal.z-a.z)/10:0,
      goal?Math.cos(2*(goal.yaw??job.p.yaw)):0,Math.sign(center.x))
    if(g.tools)out.push(...g.tools.features(p,i,job))
  })
  if(g.tools?.count===scanCommands)out.push(...g.tools.view(i).row)
  return out
}

export function teamActions(g,act,random){
  const count=g.tools?.count??options
  const ids=[7*count,7*count],first=priority(g)
  for(const i of [first,1-first]){
    if(busy(g,i))continue
    const id=act(teamView(g,i,ids[1-i]),random)
    if(id<g.w.pieces.length*count&&g.intent(i,id))ids[i]=id
  }
  return ids
}
