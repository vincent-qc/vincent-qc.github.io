import {createInterface} from 'node:readline'
import {episode,prep,horizon} from './env.mjs'
let games=[]
const actors=4, size=129, stride=size+5+3+1
function send(rewards){
  const buffer=Buffer.alloc(games.length*(actors*stride+1)*4)
  const arr=new Float32Array(buffer.buffer,buffer.byteOffset,buffer.length/4)
  games.forEach((g,i)=>{
    const start=i*(actors*stride+1)
    for(const a of g.w.actors){
      const {obs,mask}=g.observe(a)
      if(obs.length!==size)throw Error(obs.length)
      const j=start+a.id*stride
      arr.set(obs,j);arr.set(mask,j+size)
      arr.set(g.teacher(a),j+size+5)
      arr[j+stride-1]=Number(a.id<2||g.t>=prep)
    }
    arr[start+actors*stride]=rewards?.[i]??0
  })
  process.stdout.write(buffer)
}
for await(const line of createInterface({input:process.stdin})){
  const req=JSON.parse(line)
  if(req.reset){
    games=req.reset.map(args=>episode(...args))
    send()
  }else if(req.stats){
    process.stdout.write(JSON.stringify(games.map(g=>[g.hidden/(horizon-prep),g.closed>=20,g.breach,g.grabs,g.locks,(g.first-prep)/10]))+'\n')
  }else send(games.map((g,i)=>g.step(req.actions[i])))
}
