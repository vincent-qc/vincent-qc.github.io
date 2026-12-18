import {match,dim,options,period,prep,end,flood} from './arena.mjs'
import {affine} from '../recurrent/inference.mjs'

export function policy(weights){
  const layer=name=>{
    const matrix=Float32Array.from(weights[name+'.weight'].flat())
    const bias=Float32Array.from(weights[name+'.bias'])
    return x=>affine(matrix,bias,x)
  }
  const emb=layer('emb'),query=layer('q'),key=layer('k'),fc=layer('fc'),head=layer('head'),wait=layer('wait')
  const count=weights["head.bias"].length
  return obs=>{
    const rows=Array.from({length:obs.length/dim},(_,i)=>emb(obs.slice(i*dim,(i+1)*dim)).map(Math.tanh))
    const keys=rows.map(key),mean=new Float32Array(24),scores=[]
    rows.forEach((e,i)=>{
      const q=query(e)
      const attention=keys.map(k=>Math.exp(k.reduce((s,x,j)=>s+q[j]*x,0)/Math.sqrt(12)))
      const sum=attention.reduce((a,b)=>a+b)
      const context=e.map((_,j)=>rows.reduce((s,row,k)=>s+attention[k]*row[j]/sum,0))
      const y=fc([...e,...context]).map(Math.tanh)
      y.forEach((x,j)=>mean[j]+=x/rows.length)
      scores.push(...(obs[i*dim+10]?Array(count).fill(-Infinity):head(y)))
    })
    scores.push(wait(mean)[0])
    const id=scores.indexOf(Math.max(...scores))
    return Math.floor(id/count)*options+id%count
  }
}

export function builderRound(seed,weights,stage){
  const sim=match(seed,stage),act=policy(weights)
  const objects=w=>[...w.actors,...w.pieces,...(w.ramps??[])]
  const view=structuredClone(sim.w),src=objects(sim.w),dst=objects(view)
  const prev=src.map(x=>({...x}))
  const climb=sim.w.ramps?.length?3:0
  let sealed=false
  function sample(time){
    const frame=Math.min(end,time<=10+climb?time*10:prep+10*climb+30*(time-10-climb))
    while(sim.t<Math.ceil(frame)){
      src.forEach((o,i)=>Object.assign(prev[i],o))
      if(sim.t<prep&&sim.t%period===0)sim.choose([0,1].map(i=>act(sim.observe(i))))
      sim.step()
      if(sim.t===prep)sealed=flood(sim.w,.2).closed
    }
    const u=frame-sim.t+1
    dst.forEach((out,i)=>{
      const a=prev[i],b=src[i]
      for(const k of ['x','z',i<3?'y':'yaw'])out[k]=a[k]+(b[k]-a[k])*u
      if(i<3){
        out.speed=frame>=end?0:Math.hypot(b.x-a.x,b.z-a.z)*10
        out.heading=b.heading
      }else{
        out.held=!!b.held
        out.lock=b.lock
      }
    })
    if(sim.t<=prep)return 'Building · '+sim.w.pieces.filter(p=>p.lock).length+'/'+sim.w.pieces.length+' locked'
    if(sim.t<prep+10*climb&&sim.w.actors[2].y>.05)return 'Climbing the ramp'
    const fraction=sim.hidden/Math.max(1,sim.t-prep)
    const status=sim.t>=end?(fraction>.5?'Hiders win':fraction<.5?'Seeker wins':'Draw'):
      (sealed?'Path blocked at release':'Path open at release')
    return status+' · '+Math.round(100*fraction)+'% hidden'
  }
  return {view,sample,duration:22+climb*2/3}
}
