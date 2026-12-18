import {loadMotor} from './motor.mjs'
import {relativeDim,maxGap} from './relative.mjs'
import {lockDim} from './construction.mjs'
import {teamDim,priority,teamActions} from './team.mjs'
import {rng} from '../game.mjs'
import {match,flood,options,period} from './arena.mjs'
import {affine} from '../recurrent/inference.mjs'

export function policy(weights){
  const layer=name=>{
    const matrix=Float32Array.from(weights[name+'.weight'].flat())
    const bias=Float32Array.from(weights[name+'.bias'])
    return x=>affine(matrix,bias,x)
  }
  const emb=layer('emb'),query=layer('q'),key=layer('k'),fc=layer('fc'),head=layer('head'),wait=layer('wait')
  const count=weights["head.bias"].length
  const dim=weights['emb.weight'][0].length
  const act=(obs,random)=>{
    const rows=Array.from({length:obs.length/dim},(_,i)=>emb(obs.slice(i*dim,(i+1)*dim)).map(Math.tanh))
    const keys=rows.map(key),mean=new Float32Array(24),scores=[]
    rows.forEach((e,i)=>{
      const q=query(e)
      const attention=keys.map(k=>Math.exp(k.reduce((s,x,j)=>s+q[j]*x,0)/Math.sqrt(12)))
      const sum=attention.reduce((a,b)=>a+b)
      const context=e.map((_,j)=>rows.reduce((s,row,k)=>s+attention[k]*row[j]/sum,0))
      const y=fc([...e,...context]).map(Math.tanh)
      y.forEach((x,j)=>mean[j]+=x/rows.length)
      if(dim===lockDim||dim===relativeDim)scores.push(...head(y).map((score,j)=>obs[i*dim+38+j]?score:-Infinity))
      else scores.push(...(obs[i*dim+10]?Array(count).fill(-Infinity):head(y)))
    })
    scores.push(wait(mean)[0])
    const max=Math.max(...scores)
    let id=scores.indexOf(max)
    if(random){
      const masses=scores.map(x=>Math.exp((x-max)/1.2))
      let threshold=random()*masses.reduce((a,b)=>a+b)
      id=masses.findIndex(x=>(threshold-=x)<0)
    }
    return Math.floor(id/count)*Math.max(count,options)+id%count
  }
  act.motor=loadMotor(weights.motor)
  act.learnLocks=dim===relativeDim?'relative':dim===lockDim
  act.team=dim===teamDim||!!act.learnLocks
  if(weights.alternate)act.alternate=policy(weights.alternate)
  return act
}

export function pursuit(weights){
  if(!weights['hunt.enc.weight'])return ()=>0
  const layer=name=>{
    const m=Float32Array.from(weights[name+'.weight'].flat())
    const b=Float32Array.from(weights[name+'.bias'])
    return x=>affine(m,b,x)
  }
  const enc=layer('hunt.enc'),action=layer('hunt.action')
  return obs=>{
    const logits=action(enc(obs).map(Math.tanh))
    return logits.indexOf(Math.max(...logits))
  }
}

// Compare only build-phase outcomes. No future pursuit is simulated.
export function planQuad(seed,act){
  let best=-Infinity,plan
  const actors=act.alternate?[act,act.alternate]:[act]
  for(const actor of actors){
    const random=rng(seed^739603)
    for(let i=0;i<4;i++){
      const g=match(seed,11,actor.learnLocks,5,act.motor),candidate=[]
      while(g.t<g.prep){
        const actions=actor.team?teamActions(g,actor,i?random:null):[0,1].map(id=>actor(g.observe(id),i?random:null))
        // The older policy uses six commands per hedge, the new one nine.
        candidate.push(actor===act?actions:actions.map(id=>Math.floor(id/6)*9+id%6))
        g.choose(actions,actor.team?priority(g):0)
        for(let j=0;j<period&&g.t<g.prep;j++)g.step()
      }
      const paths=flood(g.w,.2)
      const score=(act.team?3:1)*Number(paths.closed)+(act.team ? .42 : .16)*g.joins()
        -2*g.exposure(paths)-(act.learnLocks==='relative' ? .19*maxGap(g.w,g.center) : 0)
      if(score>best){best=score;plan=candidate}
    }
  }
  return plan
}

export function builderRound(seed,weights,stage){
  const act=policy(weights),sim=match(seed,stage,act.learnLocks,5,act.motor)
  const {prep,end}=sim
  const plan=stage===11?planQuad(seed,act):null
  const pursue=pursuit(weights)
  const objects=w=>[...w.actors,...w.pieces,...(w.ramps??[])]
  const view=structuredClone(sim.w),src=objects(sim.w),dst=objects(view)
  const prev=src.map(x=>({...x}))
  let finish=end/10+2
  function sample(time){
    const frame=Math.min(end,time*10)
    while(sim.t<Math.ceil(frame)){
      src.forEach((o,i)=>Object.assign(prev[i],o))
      if(sim.t<prep&&sim.t%period===0)sim.choose(plan?.[sim.t/period]??[0,1].map(i=>act(sim.observe(i))),act.team?priority(sim):0)
      if(sim.t>=prep&&(sim.t-prep)%30===0)sim.hunt.choose(pursue(sim.hunt.observe()))
      sim.step()
      if(sim.found===2)finish=Math.min(finish,sim.t/10+2)
    }
    const u=frame-sim.t+1
    dst.forEach((out,i)=>{
      const a=prev[i],b=src[i]
      for(const k of ['x','z',i<3?'y':'yaw'])out[k]=a[k]+(b[k]-a[k])*u
      if(i<3){
        out.speed=frame>=end?0:Math.hypot(b.x-a.x,b.z-a.z)*10
        out.heading=b.heading
        out.found=!!b.found
      }else{
        out.held=!!b.held
        out.lock=b.lock
      }
    })
    if(sim.t<=prep)return 'Building · '+sim.w.pieces.filter(p=>p.lock).length+'/'+sim.w.pieces.length+' locked'
    if(sim.found===2)return 'Seeker wins · 2/2 found'
    if(sim.t>=end)return 'Hiders win · '+(2-sim.found)+' still hidden'
    return sim.found===1?'Seeking the second hider · 1/2 found':'Searching · 0/2 found'
  }
  return {view,sample,get duration(){return finish}}
}
