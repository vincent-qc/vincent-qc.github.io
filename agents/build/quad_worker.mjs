import {readFileSync} from 'node:fs'
import {policy,planQuad} from './policy.mjs'
import {match} from './arena.mjs'
import {createInterface} from 'node:readline'
let games,teacher
for await(const line of createInterface({input:process.stdin})){
  const {reset,actions,weight,demos}=JSON.parse(line)
  if(demos){
    teacher??=policy(JSON.parse(readFileSync(new URL('./quad.json',import.meta.url))))
    const examples=[]
    for(const seed of demos){
      const g=match(seed,11),plan=planQuad(seed,teacher)
      for(const ids of plan){
        if(g.t<80)for(const id of [0,1]){
          if(g.w.actors[id].held)continue
          const obs=g.observe(id)
          const action=ids[id]===g.w.pieces.length*6?42:ids[id]
          while(obs.length<112)obs.push(...Array.from({length:16},(_,i)=>i===10?2:0))
          examples.push([obs,action])
        }
        g.build(ids,0)
      }
    }
    process.stdout.write(JSON.stringify(examples)+'\n')
    continue
  }
  if(reset)games=reset.map(seed=>match(seed,11))
  const data=new Float32Array(games.length*244)
  games.forEach((g,i)=>{
    const k=i*244
    if(actions){
      if(g.t<100){
        const ids=actions[i].map(id=>id===42?6*g.w.pieces.length:id)
        data[k]=g.build(ids,weight)
      }else{
        const prev=g.found
        g.hunt.choose(actions[i])
        for(let j=0;j<30;j++)g.step()
        data[k]=g.found-prev+Number(prev<2&&g.found===2)+.02*g.found
        data[k+3]=+(prev<2)
      }
    }
    data[k+1]=g.hidden/300
    data[k+2]=g.found
    if(g.t<100)for(const id of [0,1]){
      const start=k+4+id*112
      data.set(g.observe(id),start)
      for(let j=g.w.pieces.length;j<7;j++)data[start+16*j+10]=2
    }
    else data.set(g.hunt.observe(),k+228)
  })
  process.stdout.write(Buffer.from(data.buffer))
}
