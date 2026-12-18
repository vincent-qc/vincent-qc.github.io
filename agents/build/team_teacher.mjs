import {match,layout,flood} from './arena.mjs'
import {policy} from './policy.mjs'
import {rng} from '../game.mjs'
import {teamView,teamDim,busy,priority,wait} from './team.mjs'
import {readFileSync} from 'node:fs'

function key({w,center}){
  let id=String(+!!w.fountain)+Math.sign(center.x)
  for(const x of [-1,1])for(const z of [-1,1]){
    const inside=p=>p.x*x>0&&p.z*z>0
    const walls=w.stones.filter(inside)
    id+=inside(w.ramps[0])?'R':walls.length===2?'C':!walls.length?'H':walls[0].yaw?'V':'B'
  }
  return id
}
if(process.argv[2]==='seeds'){
  const sets=[new Map(),new Map()]
  for(let seed=2200000;seed<2300000&&sets[1].size<756;seed++){
    const k=key(layout(seed,11))
    sets.find(m=>!m.has(k))?.set(k,seed)
  }
  if(sets[1].size!==756)throw Error('incomplete coverage')
  console.log(JSON.stringify(sets.flatMap(m=>[...m.values()])))
}else{
  const act=policy(JSON.parse(readFileSync(new URL('./fountain.json',import.meta.url))))
  for(const seed of JSON.parse(process.argv[2])){
    const random=rng(seed^13571)
    let best
    for(let trial=0;trial<10;trial++){
      const g=match(seed,11),rows=[]
      while(g.t<100){
        const first=priority(g),ids=[wait,wait]
        for(const i of [first,1-first]){
          if(busy(g,i))continue
          const x=teamView(g,i,ids[1-i]),raw=g.observe(i),choices=[]
          for(let j=0;j<g.w.pieces.length;j++){
            raw[j*16+10]=x[j*teamDim+10]
            if(!raw[j*16+10])choices.push(j)
          }
          if(!choices.length)continue
          let id=act(raw,trial?random:null)
          const peer=g.intent(1-i,ids[1-i])
          if(trial>=4){
            const rank=trial%2
            let cost=Infinity
            for(const j of choices){
              const p=g.w.pieces[j],goal=g.intent(i,j*6+4+rank)?.goal
              if(!goal||goal.slot===peer?.goal.slot)continue
              const d=raw[j*16+2]*10+Math.hypot(goal.x-p.x,goal.z-p.z)+Math.abs(goal.yaw-p.yaw)+random()*(trial-4)
              if(d<cost){cost=d;id=j*6+4+rank}
            }
          }
          ids[i]=id>=g.w.pieces.length*6||!g.intent(i,id)?wait:id
          rows.push([x,ids[i]])
        }
        g.choose(ids,first)
        for(let j=0;j<20;j++)g.step()
      }
      const paths=flood(g.w,.2),joins=g.joins(),closed=+paths.closed
      const score=3*closed+.42*joins-2*g.exposure(paths)
      if(!best||score>best.score)best={score,joins,closed,rows}
    }
    console.log(JSON.stringify(best))
  }
}
