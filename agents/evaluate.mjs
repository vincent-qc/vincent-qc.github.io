import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import first from './first.json' with {type:'json'}
import trained from './policy.json' with {type:'json'}
import {layout,step,ticks,prep,dt} from './game.mjs'

const count=Number(process.argv[2])||128
// Replay both checkpoints under the same speed, collision and visibility rules.
if(isMainThread){
  const games=[
    ['first demo',first.blue,first.orange,true],
    ['original weights',first.blue,first.orange],
    ['new hiders',trained.blue,first.orange],
    ['new seekers',first.blue,trained.orange],
    ['both new',trained.blue,trained.orange]
  ]
  const rows=await Promise.all(games.map(workerData=>new Promise((resolve,reject)=>{
    const w=new Worker(new URL(import.meta.url),{workerData,argv:process.argv.slice(2)})
    w.on('message',resolve)
    w.on('error',reject)
  })))
  console.table(rows)
}else{
  const [name,blue,orange,legacy=false]=workerData
  let hidden=0,reversals=0,wins=0,path=0,stalled=0
  for(let i=0;i<count;i++){
    const w=layout((Number(process.argv[3])||8000)+i,legacy)
    for(let t=0;t<ticks;t++){
      const prev=w.actors.map(a=>[a.mx||0,a.mz||0])
      step(w,blue,orange)
      if(t<prep)continue
      for(const a of w.actors){
        const [x,z]=prev[a.id]
        if((x*a.mx+z*a.mz)*dt< -1)reversals++
        path+=a.speed
        if(a.speed<.1)stalled++
      }
    }
    hidden+=w.hidden
    if(w.hidden>ticks-prep)wins++
  }
  const n=count*(ticks-prep)
  parentPort.postMessage({name,hiddenPct:+(50*hidden/n).toFixed(2),hiderWins:wins,
    averageSpeed:+(path/(4*n)).toFixed(2),stoppedPct:+(25*stalled/n).toFixed(2),
    reversalsPerDragon:+(reversals/(4*count)).toFixed(2)})
}
