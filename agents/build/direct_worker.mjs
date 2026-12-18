import {createInterface} from 'node:readline'
import {layout,flood} from './arena.mjs'
import {physics,local} from '../../little-worlds/physics.mjs'
import {search} from './search.mjs'
import {steering} from './steering.mjs'
import {scan} from './lidar.mjs'

// Benchmark a stationary pair behind a single slit. Only this benchmark
// gets a constructed fort. Training always starts on a fresh Quad.
function slit(w,n){
  delete w.fountain
  w.ramps=[];w.stones=[];w.pieces=[]
  const half=.12+.09*(n%4),offset=(Math.floor(n/4)%5-2)*.55
  const theta=Math.floor(n/20)*Math.PI/2,c=Math.cos(theta),s=Math.sin(theta)
  const pos=(x,z)=>({x:c*x+s*z,z:c*z-s*x})
  const add=(x,z,width,yaw=0)=>w.pieces.push({...pos(x,z),w:width,d:.95,angle:0,width,depth:.95,yaw:theta+yaw,lock:'blue',lightweight:true,held:null})
  add(0,-3,7)
  for(const sign of [-1,1]){
    add(3*sign,0,6,Math.PI/2)
    add((offset+sign*(3.5+half))/2,3,3.5-half-sign*offset)
    Object.assign(w.actors[sign<0?0:1],pos(1.24*sign,0))
  }
  Object.assign(w.actors[2],pos(n%2?6:-6,5),{heading:theta+Math.PI})
}

function game(seed,benchmark){
  const {w,center}=layout(seed,11)
  if(benchmark)slit(w,seed)
  const engine=physics(w),seek=w.actors[2]
  if(w.pieces.some(p=>!(p.width>0&&p.depth>0)))throw Error("Missing physics dimensions")
  const motor=(a,p,v)=>{
    const x=p.x-a.x,z=p.z-a.z,k=Math.min(9,v/(Math.hypot(x,z)||1))
    return {x:x*k,z:z*k}
  }
  const hunt=search(w,engine,motor,steering(w,center))
  let t=benchmark?150:0,previous=[[0,0,0,0],[0,0,0,0]]
  const objects=[...w.pieces,...w.stones,...w.ramps]
  function observe(i){
    const a=w.actors[i],b=w.actors[1-i],p=engine.nearest(a)
    const rel=q=>[(q.x-a.x)/10,(q.z-a.z)/10]
    const row=[a.x/10,a.z/10,...rel(b),...rel(seek),a.y/2,t/450,+(t>=150),
      +!!a.held,+!!b.held,+!!w.fountain,...previous[1-i],...engine.legal(a).map(Number)]
    for(const q of objects){
      row.push(...rel(q),Math.sin(q.yaw),Math.cos(q.yaw),q.width/5,
        q.fixed?1:q.wedge?-1:+!!q.lock,+(q===p),q.held===a?1:q.held?-1:0)
    }
    while(row.length<117)row.push(0)
    const rays=scan(w,a,center).row
    for(let j=0;j<512;j+=32)row.push(rays[j],rays[j+3])
    return row
  }
  function joins(){
    let value=0
    for(const p of w.pieces)if(p.lock)for(const sign of [-1,1]){
      const d=sign*p.width/2,tip={x:p.x+d*Math.cos(p.yaw),z:p.z-d*Math.sin(p.yaw)}
      let gap=1
      for(const q of objects)if(q!==p&&(q.fixed||q.lock))gap=Math.min(gap,local(q,tip).gap)
      value+=1-gap
    }
    return value
  }
  function run(actions,mode){
    let seen=0,grabs=0
    const before=joins(),inputs={}
    if(actions){
      for(let k=0;k<2;k++){
        const i=(t/5+k)%2,a=w.actors[i],[x,z,angular,op]=actions[i]
        if(engine.legal(a)[op]){
          if(op===1)grabs+=+(engine.action(a,'grab')==='Holding')
          if(op===2)engine.release(a,undefined,false)
          if(op===3||op===4)engine.action(a,'lock')
        }
        inputs[i]={x:4.6*x,z:4.6*z,angular}
      }
      previous=actions
    }
    if(mode!=null)hunt.choose(mode)
    for(let j=0;j<(benchmark?10:5);j++,t++){
      if(t>=150)inputs[2]=hunt.move(t,()=>flood(w))
      engine.step(.1,inputs)
      if(t>=150)seen+=+hunt.detect(true)
    }
    return [seen,grabs,joins()-before,+(t===150&&flood(w,.2).closed),...hunt.observe(),
      ...(!benchmark&&t<450?[...observe(0),...observe(1)]:[])]
  }
  return {run,initial:()=>[0,0,0,0,...hunt.observe(),...(!benchmark?[...observe(0),...observe(1)]:[])]}
}
let games
for await(const line of createInterface({input:process.stdin})){
  const {reset,benchmark,actions,modes}=JSON.parse(line)
  if(reset)games=reset.map(seed=>game(seed,benchmark))
  const data=new Float32Array(games.length*318)
  games.forEach((g,i)=>data.set(reset?g.initial():g.run(actions?.[i],modes?.[i]),i*318))
  process.stdout.write(Buffer.from(data.buffer))
}
