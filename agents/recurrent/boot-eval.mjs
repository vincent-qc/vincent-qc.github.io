// Paired open maps. Use the same stochastic action sampler for both generations.
import {readFileSync} from 'node:fs'
import {arena} from './open.mjs'
import {fromState,controller,unpack} from './open-policy.mjs'
import {visible} from './env.mjs'

const [blue,orange=blue,n='48',first='450000']=process.argv.slice(2)
const load=name=>name.endsWith('.bin')?
  unpack(Uint8Array.from(readFileSync(new URL(name,import.meta.url))).buffer):
  JSON.parse(readFileSync(new URL(name+'.json',import.meta.url))).map(fromState)
const nets=[load(blue)[0],load(orange)[1]]
const stats=[0,1].map(()=>({still:0,confined:0,corner:0,path:0,cells:0,switches:0,moved:0}))
let wins=0,hidden=0
for(let seed=+first;seed<+first+ +n;seed++){
  const env=arena(seed),g=env.game,act=controller(env,nets,1)
  const traces=g.w.actors.map(()=>({points:[],cells:new Set(),held:null}))
  for(let t=0;t<60;t++){
    env.advance(g.w.actors.map(act),0,3,null,()=>{
      for(const a of g.w.actors){
        const i=a.id,side=+(i>=2),s=stats[side],track=traces[i]
        const p=track.points.at(-1)
        const seen=g.w.actors.some(b=>(b.id>=2)!==!!side&&visible(g.w,a,b))
        if(a.held!==track.held){
          track.held=a.held
          if(a.held)track.start={x:a.held.x,z:a.held.z}
        }
        if(a.held&&track.start&&Math.hypot(a.held.x-track.start.x,a.held.z-track.start.z)>1){
          s.moved++;track.start=null
        }
        if(g.t>60){
          const delta=Math.hypot(a.x-p.x,a.z-p.z)
          s.path+=delta
          if(delta<.01)s.still++
          if(Math.min(Math.abs(a.x),Math.abs(a.z))>7.5)s.corner++
          if(seen!==p.seen)s.switches++
          track.cells.add(Math.floor(a.x/2)+Math.floor(a.z/2)*20)
          if(g.t>=80&&track.points.every(o=>Math.hypot(o.x-a.x,o.z-a.z)<2))s.confined++
        }
        track.points.push({x:a.x,z:a.z,seen})
        if(track.points.length>20)track.points.shift()
      }
    })
  }
  for(const [i,track] of traces.entries())stats[+(i>=2)].cells+=track.cells.size
  wins+=+(g.hidden>60);hidden+=g.hidden/120
}
const f=x=>+(x/(2*n)).toFixed(2)
console.log(blue,orange,n,'wins',wins,'hidden%',f(200*hidden),'[still%, confined%, corner%, path, cells, sight changes, carries]',stats.map(s=>[s.still/1.2,s.confined/1.01,s.corner/1.2,s.path,s.cells,s.switches,s.moved].map(f)))
