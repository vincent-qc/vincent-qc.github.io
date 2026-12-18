import {readFileSync} from 'node:fs'
import {match,flood} from './arena.mjs'
import {rng} from '../game.mjs'
import {policy} from './policy.mjs'
const [name='builder',n='32',base='600000',stages='456']=process.argv.slice(2)
const net=['random','idle'].includes(name)?null:policy(JSON.parse(readFileSync(new URL(name+'.json',import.meta.url))))
for(const stage of stages.includes(",")||stages==="10"?stages.split(","):stages){
  const stats=[]
  for(let i=0;i<Number(n);i++){
    const g=match(Number(base)+i,+stage)
    const rand=rng(1234567+Number(base)+i)
    const initial=flood(g.w,.2,false).closed
    for(let j=0;j<5;j++){
      const actions=[0,1].map(id=>{
        if(net)return net(g.observe(id))
        if(name==='idle')return 20
        const options=g.w.pieces.flatMap((p,k)=>p.lock?[]:[4*k,4*k+1,4*k+2,4*k+3])
        return options[Math.floor(rand()*options.length)]??20
      })
      g.choose(actions)
      for(let k=0;k<20;k++)g.step()
    }
    const closed=flood(g.w,.2).closed,locks=g.locks,moved=g.moved
    const leak=g.exposure(flood(g.w,.2))
    while(g.t<400)g.step()
    stats.push({seed:Number(base)+i,initial,closed,leak,locks,moved,hidden:g.hidden/300})
  }
  const sum=k=>stats.reduce((s,r)=>s+Number(r[k]),0)
  console.log(JSON.stringify({name,n,stage,initial:sum('initial'),closed:sum('closed'),new:stats.filter(r=>!r.initial&&r.closed).length,locks:sum('locks')/n,moved:sum('moved')/n,leak:sum('leak')/n,hidden:sum('hidden')/n,examples:stats.filter(r=>r.closed&&!r.initial&&r.moved>=3).slice(0,3)}))
}
