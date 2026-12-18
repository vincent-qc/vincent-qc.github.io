import {lockDim as teamDim,decisionEnd} from './construction.mjs'
import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {match} from './arena.mjs'
import {pursuit} from './policy.mjs'
import {priority,teamView,wait} from './team.mjs'
const seek=pursuit(JSON.parse(readFileSync(new URL('./fountain.json',import.meta.url))))
let games
const stride=7*teamDim+1
for await(const line of createInterface({input:process.stdin})){
  const {reset,first,second}=JSON.parse(line)
  if(reset)games=reset.map(seed=>match(seed,11,true))
  const data=new Float32Array(games.length*stride)
  games.forEach((g,i)=>{
    const k=i*stride
    if(second){
      const lead=priority(g)
      const ids=lead?[second[i],first[i]]:[first[i],second[i]]
      data[k]=g.build(ids,1.35,lead)
      if(g.t===decisionEnd){
        data[k]+=g.build([wait,wait],1.35)
        while(g.t<g.end&&g.found<2){
          g.hunt.choose(seek(g.hunt.observe()))
          for(let j=0;j<30;j++)g.step()
        }
        data[k]+=g.hidden/300-.55*g.found
        return
      }
    }
    const follower=first&&!second
    data.set(teamView(g,follower?1-priority(g):priority(g),follower?first[i]:wait),k+1)
    for(let j=g.w.pieces.length;j<7;j++)data[k+1+j*teamDim+10]=2
  })
  process.stdout.write(Buffer.from(data.buffer))
}
