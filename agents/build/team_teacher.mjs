import {match,layout,flood} from './arena.mjs'
import {lockDim} from './construction.mjs'
import {rng} from '../game.mjs'
import {teamView,busy,priority,wait} from './team.mjs'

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
  for(const seed of JSON.parse(process.argv[2])){
    const random=rng(seed^13571)
    let best
    for(let trial=0;trial<6;trial++){
      const g=match(seed,11,true),rows=[]
      while(g.t<g.prep){
        const first=priority(g),ids=[wait,wait]
        for(const i of [first,1-first]){
          if(busy(g,i))continue
          const x=teamView(g,i,ids[1-i])
          let score=0
          for(let j=0;j<g.w.pieces.length;j++){
            const row=x.slice(j*lockDim,(j+1)*lockDim)
            const gap=row[30]*10,err=row[31]*10
            for(let a=0;a<6;a++){
              if(!row[38+a])continue
              let value
              if(a===0)value=err<.85?18-gap:err<1.65&&g.t>=60?10-gap:0
              else if(a===1)value=err>1.1&&g.t<120?12-gap:0
              else{
                if(err<.85)continue
                const d=row[30+a]*10
                value=23-gap-.65*d+(a<4?2:0)+random()*trial
              }
              if(value>score){score=value;ids[i]=j*6+a}
            }
          }
          rows.push([x,ids[i]])
        }
        g.choose(ids,first)
        for(let j=0;j<20&&g.t<g.prep;j++)g.step()
      }
      const paths=flood(g.w,.2),joins=g.joins(),closed=+paths.closed
      const score=3*closed+.42*joins-2*g.exposure(paths)
      if(!best||score>best.score)best={score,joins,closed,rows}
    }
    console.log(JSON.stringify(best))
  }
}
