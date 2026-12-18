import first from './first.json' with {type:'json'}
import trained from './policy.json' with {type:'json'}
import {layout,dt,prep,step,ticks} from './game.mjs'

// Render one simulation tick behind so physics stays identical at any frame rate.
export function round(seed,legacy=false){
  const policy=legacy?first:trained
  const sim=layout(seed,legacy), view=layout(seed,legacy)
  const source=[...sim.actors,...sim.pieces], target=[...view.actors,...view.pieces]
  const prev=source.map(o=>({...o}))
  function sample(time){
    const frame=Math.min(time/dt,ticks)
    while(sim.tick<Math.ceil(frame)){
      source.forEach((o,i)=>Object.assign(prev[i],o))
      step(sim,policy.blue,policy.orange)
    }
    const t=frame-sim.tick+1
    source.forEach((o,i)=>{
      const p=prev[i],out=target[i]
      out.x=p.x+(o.x-p.x)*t
      out.z=p.z+(o.z-p.z)*t
      if(i<4){
        out.y=p.y+(o.y-p.y)*t
        out.heading=o.heading
        out.speed=time>=ticks*dt?0:o.speed
      }
    })
    if(sim.tick<=prep)return 'Live · Hiders preparing'
    if(time>=ticks*dt){
      const fraction=sim.hidden/(2*(ticks-prep))
      const result=fraction>.5?'Hiders win':fraction<.5?'Seekers win':'Draw'
      return result+' · '+Math.round(fraction*100)+'% hidden'
    }
    return 'Live · '+(2-sim.visible)+' of 2 hidden'
  }
  return {view,sample,duration:ticks*dt+2}
}
