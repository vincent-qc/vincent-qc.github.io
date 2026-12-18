import {scan} from './lidar.mjs'
import {maxGap} from './relative.mjs'
import {priority,teamActions} from './team.mjs'
import {policy,pursuit,planQuad} from './policy.mjs'
import {match,flood} from './arena.mjs'
import {readFileSync} from 'node:fs'
const [builder='fountain',hunter=builder,base=1300000,n=96,mode]=process.argv.slice(2)
const load=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url)))
const build=policy(load(builder)),seek=pursuit(load(hunter))
const stats=[]
for(let i=0;i<+n;i++){
  const seed=+base+i,g=match(seed,11,build.learnLocks,5,build.motor)
  const start=performance.now()
  const plan=mode==='plan'?planQuad(seed,build):null
  const latency=performance.now()-start
  for(let t=0;t<g.prep;t++){
    if(t%20===0)g.choose(plan?.[t/20]??(build.team?teamActions(g,build):[0,1].map(id=>build(g.observe(id)))),build.team?priority(g):0)
    g.step()
  }
  const gap=maxGap(g.w,g.center),f=flood(g.w,.2),leak=g.exposure(f),joins=g.joins()
  const angular=(scan(g.w,g.w.actors[0],g.center).exposed+scan(g.w,g.w.actors[1],g.center).exposed)/2
  const closes=plan?.flat().filter(id=>id%build.count>=9).length??0
  let first=g.end
  while(g.t<g.end&&g.found<2){
    if((g.t-g.prep)%30===0)g.hunt.choose(seek(g.hunt.observe()))
    g.step()
    if(g.found)first=Math.min(first,g.t)
  }
  stats.push({seed,gap,angular,closes,locks:g.locks,unlocks:g.unlocks,fountain:!!g.w.fountain,latency,leak,joins,closed:+f.closed,found:g.found,survival:g.hidden/300,first,last:g.t})
}
const avg=k=>stats.reduce((s,r)=>s+r[k],0)/stats.length
function captures(rows){
  const first=rows.filter(r=>r.found>0),both=first.filter(r=>r.found===2)
  return {rounds:rows.length,first:first.length,both:both.length,
    delay:both.reduce((s,r)=>s+r.last-r.first,0)/(10*both.length)}
}
console.log(JSON.stringify({builder,hunter,captures:captures(stats),wet:captures(stats.filter(r=>r.fountain)),dry:captures(stats.filter(r=>!r.fountain)),...Object.fromEntries(['angular','closes','gap','locks','unlocks','latency','leak','joins','closed','found','survival'].map(k=>[k,avg(k)])),
  used:stats.filter(r=>r.closes).length,
  gapExamples:stats.filter(r=>r.closes&&r.closed).sort((a,b)=>a.gap-b.gap).slice(0,6),
  smallest:stats.filter(r=>r.closed).sort((a,b)=>a.gap-b.gap).slice(0,5),
  wins:stats.filter(r=>r.found<2).length,examples:stats.filter(r=>r.last-r.first>=50&&r.found===2).sort((a,b)=>(b.last-b.first)-(a.last-a.first)).slice(0,4),best:stats.sort((a,b)=>a.leak-b.leak)[0]}))
