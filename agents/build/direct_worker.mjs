import {createInterface} from 'node:readline'
import {game} from './direct_world.mjs'
let games,stride,territory
for await(const line of createInterface({input:process.stdin})){
  const {reset,benchmark,actions,modes,duos,pressure,trios,home,stage}=JSON.parse(line)
  if(reset){
    territory=!!home
    stride=territory?359:trios?358:pressure?339:duos?337:318
    games=reset.map((seed,i)=>game(seed,benchmark,duos?.[i],pressure,trios?.[i],!!trios,stage))
  }
  const data=new Float32Array(games.length*stride)
  games.forEach((g,i)=>{
    data.set(reset?g.initial():g.run(actions?.[i],modes?.[i],territory),i*stride)
    if(territory&&!reset)data[i*stride+358]=g.sim.homeHidden
  })
  process.stdout.write(Buffer.from(data.buffer))
}
