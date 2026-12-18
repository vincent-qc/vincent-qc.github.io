import {match} from './arena.mjs'
import {createInterface} from 'node:readline'
let games
for await(const line of createInterface({input:process.stdin})){
  const {reset,actions,weight}=JSON.parse(line)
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
        data[k]=g.found-prev+.02*g.found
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
