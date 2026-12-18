import {episode,horizon,prep} from './env.mjs'
import {loadActors} from './inference.mjs'

export function neuralRound(seed,weights,open=false){
  const actors=loadActors(weights), sim=episode(seed,open?5:4)
  const view=structuredClone(sim.w)
  const memory=[]
  const source=[...sim.w.actors,...sim.w.pieces],target=[...view.actors,...view.pieces]
  const prev=source.map(o=>({...o}))
  function sample(seconds){
    // Compress quiet portions of the fort replay. All decisions and physics
    // steps still run, including the six-second preparation and full search.
    let time=seconds
    if(!open&&seconds>2.5)time=seconds<=3.5?2.5+3.5*(seconds-2.5):
      seconds<=8.5?seconds+2.5:11+4*(seconds-8.5)
    const frame=Math.min(horizon,time*10)
    while(sim.t<Math.ceil(frame)){
      source.forEach((o,i)=>Object.assign(prev[i],o))
      const commands=sim.w.actors.map(a=>{
        const result=actors[Number(a.id>=2)](sim.observe(a),memory[a.id])
        memory[a.id]=result.hidden
        return result.action
      })
      sim.step(commands)
    }
    const t=frame-sim.t+1
    source.forEach((o,i)=>{
      const a=prev[i],v=target[i]
      for(const k of ['x','z',i<4?'y':'yaw'])v[k]=a[k]+(o[k]-a[k])*t
      if(i<4){
        v.heading=o.heading
        v.speed=sim.t>=horizon?0:Math.hypot(o.x-a.x,o.z-a.z)*10
      }else{
        v.lock=o.lock
        v.held=!!o.held
      }
    })
    if(sim.t<=prep){
      if(!open&&sim.locks>=2)return 'Cover ready · waiting for seekers'
      return open?'Preparing · '+Math.max(1,Math.ceil((prep-sim.t)/10))+'s':'Building cover'
    }
    const fraction=sim.hidden/(sim.t-prep)
    if(sim.t>=horizon)return (fraction>.5?'Hiders win':fraction<.5?'Seekers win':'Draw')+' · '+Math.round(fraction*100)+'% hidden'
    return (sim.breach?'Inside the fort':'Seeking')+' · '+Math.round(fraction*100)+'% hidden'
  }
  return {view,sample,duration:open?horizon/10+2:12.25}
}
