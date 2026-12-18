// Reproduce the same deterministic construction and search on both layouts.
import {readFileSync} from 'node:fs'
import {match,prep,end,period,flood} from './arena.mjs'
import {policy} from './policy.mjs'
import {visible} from '../recurrent/env.mjs'
const act=policy(JSON.parse(readFileSync(new URL('./builder.json',import.meta.url))))
export function measure(seed,stage){
  const g=match(seed,stage),s=g.w.actors[2]
  let turns=0,reversals=0,stopped=0,travel=0,heading=null,seen=0,closest=Infinity,closed
  for(let t=0;t<end;t++){
    if(t<prep&&t%period===0)g.choose([0,1].map(i=>act(g.observe(i))))
    if(t===prep)closed=flood(g.w,.2).closed
    const x=s.x,z=s.z
    g.step()
    if(t<prep)continue
    const d=Math.hypot(x-s.x,z-s.z)
    travel+=d
    if(d<.01)stopped++
    if(d>.025){
      const angle=Math.atan2(s.x-x,s.z-z)
      if(heading!==null){
        const change=Math.acos(Math.cos(angle-heading))*180/Math.PI
        if(change>60)turns++
        if(change>120)reversals++
      }
      heading=angle
    }
    for(const a of g.w.actors.slice(0,2)){
      if(visible(g.w,a,s))seen++
      closest=Math.min(closest,Math.hypot(s.x-a.x,s.z-a.z))
    }
  }
  return {turns,reversals,stopped,travel,seen,closest,closed:+closed}
}
const n=Number(process.argv[2]||32)
for(const stage of [5,6]){
  const results=Array.from({length:n},(_,i)=>measure(700000+i,stage))
  console.log(stage,results[0],Object.fromEntries(Object.keys(results[0]).map(k=>[k,results.reduce((s,r)=>s+r[k],0)/n])))
}
