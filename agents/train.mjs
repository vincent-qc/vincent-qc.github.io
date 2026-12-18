import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {writeFileSync} from 'node:fs'
import {rng,features,play} from './game.mjs'

if(!isMainThread){
  parentPort.on('message',jobs=>parentPort.postMessage(jobs.map(args=>play(...args))))
}else{
  const workers=Array.from({length:4},()=>new Worker(new URL(import.meta.url)))
  async function evaluate(jobs){
    const chunk=Math.ceil(jobs.length/workers.length)
    return (await Promise.all(workers.map((w,i)=>new Promise((resolve,reject)=>{
      w.once('message',resolve)
      w.postMessage(jobs.slice(i*chunk,(i+1)*chunk))
    })))).flat()
  }
  const rand=rng(9876)
  const gaussian=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand())
  const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length
  const scales=[3,1,.6,.35,.3,.9,.45,.5,.25,.5,.5,.2]
  const baseline=[1,-1].map(sign=>features.map((_,i)=>i===1?sign:0))
  const policies=baseline.map(v=>v.slice())
  const deviations=baseline.map(()=>scales.slice())
  const history=[baseline]
  // Cross-entropy policy search. Share the same opponents and layouts
  // across each population so differences reflect decisions, not seed luck.
  for(let gen=0;gen<16;gen++){
    const next=[]
    for(const side of [0,1]){
      const population=Array.from({length:16},(_,i)=>policies[side].map((m,j)=>i?m+deviations[side][j]*gaussian():m))
      const trials=Array.from({length:12},(_,i)=>[
        1000+gen*12+i,(i<3?baseline:i<6?history[Math.floor(rand()*history.length)]:policies)[1-side]
      ])
      const jobs=population.flatMap(v=>trials.map(([seed,other])=>side?[seed,other,v]:[seed,v,other]))
      const results=await evaluate(jobs)
      const scored=population.map((v,i)=>({v,score:mean(results.slice(i*12,i*12+12).map(([r])=>side?1-r:r))}))
      const elite=scored.sort((a,b)=>b.score-a.score).slice(0,4)
      next.push(features.map((_,j)=>{
        const m=mean(elite.map(e=>e.v[j]))
        const sd=Math.sqrt(mean(elite.map(e=>(e.v[j]-m)**2)))
        deviations[side][j]=Math.max(scales[j]*.12,.65*deviations[side][j]+.35*sd)
        return .2*policies[side][j]+.8*m
      }))
    }
    history.push(next)
    policies.splice(0,2,...next)
    console.log(gen+1,next.map(v=>v.map(x=>+x.toFixed(2)).join(' ')))
  }
  // Select each role against a fixed mixed pool on separate validation maps.
  const best=[]
  for(const side of [0,1]){
    const jobs=history.flatMap(pair=>Array.from({length:48},(_,i)=>{
      const opponent=history[[0,8,16][i%3]][1-side]
      return side?[3000+i,opponent,pair[side]]:[3000+i,pair[side],opponent]
    }))
    const results=await evaluate(jobs)
    const scores=history.map((_,i)=>mean(results.slice(i*48,i*48+48).map(([r])=>side?1-r:r)))
    best[side]=scores.indexOf(Math.max(...scores))
    console.log('validation',side,scores,'best',best[side])
  }
  const [blue,orange]=best.map((g,i)=>history[g][i])
  writeFileSync(new URL('./policy.json',import.meta.url),JSON.stringify({features,best,blue,orange},null,2)+'\n')
  for(const w of workers)await w.terminate()
}
