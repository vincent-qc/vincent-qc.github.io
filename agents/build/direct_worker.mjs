import {createInterface} from 'node:readline'
import {game} from './direct_world.mjs'
let games
for await(const line of createInterface({input:process.stdin})){
  const {reset,benchmark,actions,modes}=JSON.parse(line)
  if(reset)games=reset.map(seed=>game(seed,benchmark))
  const data=new Float32Array(games.length*318)
  games.forEach((g,i)=>data.set(reset?g.initial():g.run(actions?.[i],modes?.[i]),i*318))
  process.stdout.write(Buffer.from(data.buffer))
}
