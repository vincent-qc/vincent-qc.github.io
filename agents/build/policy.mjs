import {courtyardRound} from './courtyard.mjs'
import {game as directGame} from './direct_world.mjs'
import {scanNet} from './scan_net.mjs'
import {scanDim,scanCommands,rays,scan} from './lidar.mjs'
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
  const encode=weights['scan.0.weight']?scanNet(weights):null
  const count=encode?scanCommands:weights['head.bias'].length
  const dim=weights['emb.weight'][0].length
  const stride=encode?scanDim:dim
  const logits=obs=>{
    const view=encode?.(obs.slice(-4*rays))
    const n=(obs.length-(encode?4*rays:0))/stride
    const rows=Array.from({length:n},(_,i)=>{
      const e=emb(obs.slice(i*stride,i*stride+dim))
      return view?e.map((x,k)=>Math.tanh(x+view.context[k])):e.map(Math.tanh)
    })
    const keys=rows.map(key),mean=new Float32Array(24),scores=[]
    rows.forEach((e,i)=>{
      const q=query(e)
      const attention=keys.map(k=>Math.exp(k.reduce((s,x,j)=>s+q[j]*x,0)/Math.sqrt(12)))
      const sum=attention.reduce((a,b)=>a+b)
      const context=e.map((_,j)=>rows.reduce((s,row,k)=>s+attention[k]*row[j]/sum,0))
      const y=fc([...e,...context]).map(Math.tanh)
      y.forEach((x,j)=>mean[j]+=x/rows.length)
      if(dim===lockDim||dim===relativeDim){
        const base=head(y),at=i*stride
        scores.push(...base.map((score,j)=>obs[at+38+j]?score:-Infinity))
        if(view)for(let k=0;k<4;k++){
          const j=at+57+k*3
          scores.push(obs[at+53+k]?base[2+k]+view.score(obs[j],obs[j+1],obs[j+2]):-Infinity)
        }
      }
      else scores.push(...(obs[i*dim+10]?Array(count).fill(-Infinity):head(y)))
    })
    scores.push(wait(mean)[0])
    return scores
  }
  const act=(obs,random)=>{
    const scores=logits(obs)
    const max=Math.max(...scores)
    let id=scores.indexOf(max)
    if(random){
      const masses=scores.map(x=>Math.exp((x-max)/1.2))
      let threshold=random()*masses.reduce((a,b)=>a+b)
      id=masses.findIndex(x=>(threshold-=x)<0)
    }
    return Math.floor(id/count)*Math.max(count,options)+id%count
  }
  act.logits=logits
  act.refine=!!weights.refine
  act.count=Math.max(count,options)
  act.motor=loadMotor(weights.motor)
  act.learnLocks=encode?'vision':dim===relativeDim?'relative':dim===lockDim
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
    const attempts=act.refine&&actor===act?8:4
    for(let i=0;i<attempts;i++){
      const g=match(seed,11,actor.learnLocks,5,act.motor),candidate=[]
      while(g.t<g.prep){
        const actions=actor.team?teamActions(g,actor,i?random:null):[0,1].map(id=>actor(g.observe(id),i?random:null))
        // Translate the alternate planner and its wait action to the active stride.
        candidate.push(actor===act?actions:actions.map(id=>Math.floor(id/actor.count)*act.count+id%actor.count))
        g.choose(actions,actor.team?priority(g):0)
        for(let j=0;j<period&&g.t<g.prep;j++)g.step()
      }
      const paths=flood(g.w,.2)
      const angular=act.learnLocks==='vision'?
        (scan(g.w,g.w.actors[0],g.center).exposed+scan(g.w,g.w.actors[1],g.center).exposed)/2:0
      const gap=act.count>=9?maxGap(g.w,g.center):0
      const leak=g.exposure(paths)
      // Extra connectivity should never outweigh a large opening.
      const repair=act.refine
        ? .23*g.topology()+.16*g.joins(true)+4*Number(paths.closed)-.53*gap-3*angular-2*leak
        : act.motor?.precision ? .65*g.topology()+.4*g.joins(true)+3*Number(paths.closed) : 0
      const score=repair+(act.team?3:1)*Number(paths.closed)+(act.team ? .42 : .16)*g.joins()
        -2*leak-.19*gap-2.5*angular
      if(score>best){best=score;plan=candidate}
    }
  }
  return plan
}

export function builderRound(seed,weights,stage){
  if(weights.courtyard)return courtyardRound(seed,weights.courtyard,weights.randomQuad)
  const records=weights.replays
  const replay=records?.[((seed-1)%records.length+records.length)%records.length]
  if(replay)seed=replay.seed
  const direct=!!replay?.commands
  const act=direct?null:policy(weights),sim=direct?directGame(seed,false,replay.duo,replay.pressure,replay.trio,!!replay.stage||!!replay.trio,replay.stage,replay.moveScale??1).sim:match(seed,stage,act.learnLocks,5,act.motor,!!replay)
  let seen=0
  const {prep,end}=sim
  const plan=direct?null:replay?.plan??(stage===11?planQuad(seed,act):null)
  const pursue=direct?null:pursuit(weights)
  const objects=w=>[...w.actors,...w.pieces,...(w.ramps??[])]
  const view=structuredClone(sim.w),src=objects(sim.w),dst=objects(view)
  const prev=src.map(x=>({...x}))
  let finish=end/10+2
  function sample(time){
    const frame=Math.min(end,time*10)
    while(sim.t<Math.ceil(frame)){
      src.forEach((o,i)=>Object.assign(prev[i],o))
      if(direct){
        if(sim.t%5===0)sim.control(replay.commands[sim.t/5],replay.hunt[(sim.t-prep)/10])
      }else{
        if(sim.t<prep&&sim.t%period===0)sim.choose(plan?.[sim.t/period]??[0,1].map(i=>act(sim.observe(i))),act.team?priority(sim):0)
        if(replay&&sim.t>=prep){
          if((sim.t-prep)%10===0)sim.hunt.choose(replay.hunt[(sim.t-prep)/10])
        }else if(sim.t>=prep&&(sim.t-prep)%30===0)sim.hunt.choose(pursue(sim.hunt.observe()))
      }
      sim.step()
      if(replay&&sim.visible)seen++
      if(sim.found===2)finish=Math.min(finish,sim.t/10+2)
    }
    const u=frame-sim.t+1
    dst.forEach((out,i)=>{
      const a=prev[i],b=src[i]
      for(const k of ['x','z',i<view.actors.length?'y':'yaw'])out[k]=a[k]+(b[k]-a[k])*u
      if(i<view.actors.length){
        out.speed=frame>=end?0:Math.hypot(b.x-a.x,b.z-a.z)*10
        out.heading=b.heading
        out.found=!!b.found
      }else{
        out.held=!!b.held
        out.lock=b.lock
      }
    })
    if(sim.t<=prep)return 'Building · '+sim.w.pieces.filter(p=>p.lock).length+'/'+sim.w.pieces.length+' locked'
    if(replay)return (sim.t>=end?'Round over':sim.visible?'Spotted':'Hidden')+' · '+Math.round(100*(1-seen/(sim.t-prep)))+'% hidden'
    if(sim.found===2)return 'Seeker wins · 2/2 found'
    if(sim.t>=end)return 'Hiders win · '+(2-sim.found)+' still hidden'
    return sim.found===1?'Seeking the second hider · 1/2 found':'Searching · 0/2 found'
  }
  return {view,sample,get duration(){return finish}}
}
