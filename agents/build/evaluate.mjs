import {readFileSync} from 'node:fs'
import {match,flood,options as count} from './arena.mjs'
import {rng} from '../game.mjs'
import {policy} from './policy.mjs'
const [name='builder',n='32',base='600000',stages='456']=process.argv.slice(2)
const net=['random','idle'].includes(name)?null:policy(JSON.parse(readFileSync(new URL(name+'.json',import.meta.url))))
for(const stage of stages.includes(",")||["10","11"].includes(stages)?stages.split(","):stages){
  const stats=[]
  for(let i=0;i<Number(n);i++){
    const g=match(Number(base)+i,+stage)
    const rand=rng(1234567+Number(base)+i)
    let fits=0
    const initial=flood(g.w,.2,false).closed
    for(let j=0;j<5;j++){
      const actions=[0,1].map(id=>{
        if(net)return net(g.observe(id))
        if(name==='idle')return g.w.pieces.length*count
        const options=g.w.pieces.flatMap((p,k)=>p.lock?[]:Array.from({length:count},(_,i)=>count*k+i))
        return options[Math.floor(rand()*options.length)]??(g.w.pieces.length*count)
      })
      fits+=actions.filter(id=>id%count>=4).length
      g.choose(actions)
      for(let k=0;k<20;k++)g.step()
    }
    const closed=flood(g.w,.2).closed,locks=g.locks,moved=g.moved
    const leak=g.exposure(flood(g.w,.2))
    while(g.t<400)g.step()
    stats.push({seed:Number(base)+i,initial,closed,fits,leak,locks,moved,hidden:g.hidden/300})
  }
  const sum=k=>stats.reduce((s,r)=>s+Number(r[k]),0)
  console.log(JSON.stringify({name,n,stage,initial:sum('initial'),closed:sum('closed'),new:stats.filter(r=>!r.initial&&r.closed).length,fits:sum('fits')/n,locks:sum('locks')/n,moved:sum('moved')/n,leak:sum('leak')/n,hidden:sum('hidden')/n,examples:stats.filter(r=>r.closed&&!r.initial&&r.moved>=3).sort((a,b)=>b.hidden-a.hidden).slice(0,3)}))
}
