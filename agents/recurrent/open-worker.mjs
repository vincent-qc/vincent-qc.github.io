import {arena,size} from './open.mjs'
import {createInterface} from 'node:readline'
let worlds
for await(const line of createInterface({input:process.stdin})){
  const req=JSON.parse(line)
  if(req.reset)worlds=req.reset.map(seed=>arena(seed,!!req.antiCamp))
  const buf=Buffer.alloc(worlds.length*4*(size+1)*4)
  const arr=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4)
  worlds.forEach((env,i)=>{
    const res=req.reset?null:env.advance(req.a[i],req.fade)
    for(const a of env.game.w.actors){
      const offset=(i*4+a.id)*(size+1)
      arr[offset]=res?.rewards[a.id]??0
      env.features(a,arr,offset+1)
    }
  })
  process.stdout.write(buf)
}
