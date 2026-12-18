import chase from './chase.json' with {type:'json'}
import first from './first.json' with {type:'json'}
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
  const scales=[1.6,.55,.4,.22,.14,.5,.32,.35,.25,.4,.4,.35,1.4,1,.5,.45,.45]
  const baseline=[first.blue,first.orange].map(v=>[...v,0,0,0,0,0])
  const policies=[chase.blue,chase.orange]
  const deviations=baseline.map(()=>scales.map(s=>s*.58))
  const history=[baseline,policies.slice()]
  // Cross-entropy policy search. Share the same opponents and layouts
  // across each population so differences reflect decisions, not seed luck.
  for(let gen=0;gen<4;gen++){
    const next=[]
    for(const side of [0,1]){
      const population=Array.from({length:10},(_,i)=>policies[side].map((m,j)=>i?m+deviations[side][j]*gaussian():m))
      const trials=Array.from({length:8},(_,i)=>[
        2000+gen*8+i,(i<2?baseline:i<4?history[Math.floor(rand()*history.length)]:policies)[1-side]
      ])
      const jobs=population.flatMap(v=>trials.map(([seed,other])=>side?[seed,other,v]:[seed,v,other]))
      const results=await evaluate(jobs)
      const scored=population.map((v,i)=>({v,score:mean(results.slice(i*8,i*8+8).map(([r])=>side?1-r:r))}))
      const elite=scored.sort((a,b)=>b.score-a.score).slice(0,3)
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
    const jobs=history.flatMap(pair=>Array.from({length:18},(_,i)=>{
      const opponent=history[[0,1,5][i%3]][1-side]
      return side?[3100+i,opponent,pair[side]]:[3100+i,pair[side],opponent]
    }))
    const results=await evaluate(jobs)
    const scores=history.map((_,i)=>mean(results.slice(i*18,i*18+18).map(([r])=>side?1-r:r)))
    best[side]=scores.indexOf(Math.max(...scores))
    console.log('validation',side,scores,'best',best[side])
  }
  const [blue,orange]=best.map((g,i)=>history[g][i])
  writeFileSync(new URL('./policy.json',import.meta.url),JSON.stringify({features,best,blue,orange},null,2)+'\n')
  for(const w of workers)await w.terminate()
}
