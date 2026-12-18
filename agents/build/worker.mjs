import {match} from './arena.mjs'
import {createInterface} from 'node:readline'
let games
for await(const line of createInterface({input:process.stdin})){
  const {reset,actions,weight}=JSON.parse(line)
  if(reset)games=reset.map(([seed,level])=>match(seed,level))
  const data=new Float32Array(games.length*164)
  games.forEach((g,i)=>{
    const offset=i*164
    if(actions)data[offset]=g.advance(actions[i],weight)
    data[offset+1]=+g.closed
    data[offset+2]=g.hidden/300
    data[offset+3]=g.moved
    if(g.t<100){
      data.set(g.observe(0),offset+4)
      data.set(g.observe(1),offset+84)
    }
  })
  process.stdout.write(Buffer.from(data.buffer))
}
