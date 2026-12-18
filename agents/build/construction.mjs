import {scan,scanCommands} from './lidar.mjs'
import {motorCommand,motorView} from './motor.mjs'
import {targets,endpointGoal} from './relative.mjs'
import {local} from '../../little-worlds/physics.mjs'
import {yawError} from './placement.mjs'

export const setup=150,decisionEnd=140,lockDim=44
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// Commands 0 and 1 are explicit lock and unlock. Commands 2..5 carry to
// the front, inner, back or outer side of the home garden respectively.
export function construction(w,center,engine,relative=false,controller=null,vision=false){
  const count=vision?scanCommands:relative?9:6,cache=new Map(),views=[]
  function view(i){
    return views[i]??=scan(w,w.actors[i],center)
  }
  const fit=(p,g)=>controller?.precision?endpointGoal(w,p,g):g
  function choices(p){
    if(!cache.has(p))cache.set(p,targets(w,center,p,slots))
    return cache.get(p)
  }
  const sign=Math.sign(center.x)
  const slots=[
    {x:sign*5.35,z:-2.8,yaw:0},
    {x:sign*2.92,z:-4.4,yaw:Math.PI/2},
    {x:sign*5.45,z:-7.55,yaw:0},
    {x:sign*8,z:-5.07,yaw:Math.PI/2}
  ].map((s,slot)=>({...s,slot}))
  const error=(p,s)=>dist(p,s)+1.4*Math.abs(yawError(p.yaw,s.yaw))
  function available(s,p){
    return ![...w.stones,...w.pieces].some(q=>q!==p&&error(q,s)<1.38)
  }
  function proposal(i,id){
    const p=w.pieces[Math.floor(id/count)],action=id%count
    if(!p||p.held||p.lock&&p.lock!==w.actors[i].team)return null
    if(!!p.lock!==(action===1))return null
    if(action>=9){
      const goal=fit(p,view(i).goals[action-9])
      return goal?{p,action,goal}:null
    }
    if(action>=6){
      const goal=choices(p)[action-6]
      return goal?{p,action,goal}:null
    }
    const goal=action<2?{x:p.x,z:p.z,yaw:p.yaw}:slots[action-2]
    if(action>=2&&!available(goal,p))return null
    return {p,action,goal}
  }
  function features(p,i,peer){
    const gap=local(p,w.actors[i]).gap
    const distances=slots.map(s=>error(p,s))
    const best=Math.min(...distances)
    const free=slots.map(s=>+(available(s,p)&&s.slot!==peer?.goal.slot))
    const valid=peer?.p!==p&&!p.held
    const row=[gap/10,best/10,...distances.map(d=>d/10),
      Number(best<.6),Number(gap<=1.45),
      +(valid&&!p.lock),+(valid&&p.lock===w.actors[i].team),
      ...free.map(v=>+(valid&&!p.lock&&v))]
    if(relative){
      const goals=valid&&!p.lock?choices(p):[null,null,null]
      row.push(...goals.map(g=>+(!!g&&g.slot!==peer?.goal.slot)),
        ...goals.map(g=>g?error(p,g)/10:0),
        ...goals.map(g=>g?Math.abs(yawError(g.yaw,p.yaw)):0))
    }
    if(vision){
      const goals=view(i).goals.map(g=>fit(p,g))
      row.push(...goals.map(g=>+(!!g&&valid&&!p.lock&&g.slot!==peer?.goal.slot)))
      for(const g of goals)row.push(...(g?[g.ray,g.width,error(p,g)/10]:[0,0,0]))
    }
    return row
  }
  // The world ticks at 10 Hz. Count half-ticks for an exact 250 ms cadence.
  function drive(a,job,tick){
    if(!job.command||tick===job.next){
      const x=motorView(w,engine,a,job.p,job.goal)
      job.command=motorCommand(controller(x,a.id,tick))
      job.next=tick+5
    }
    return job.command
  }
  function move(a,job,motor,last,tick){
    const {p,goal,action}=job
    const q=local(p,a)
    if(action<2){
      if(q.gap>1.45)return motor(a,p,5.3)
      if(!!p.lock===(action===1)){
        const result=engine.action(a,'lock',undefined,p)
        if(result==='Locked'||result==='Unlocked')return result
      }
      return {}
    }
    if(!a.held){
      // Approach the middle of the nearest long face before attaching.
      const side=q.z>=0?1:-1
      if(q.gap>1.45||Math.abs(q.x)>p.width*.32){
        const r=side*(p.depth/2+1.19)
        return motor(a,{x:p.x+r*Math.sin(p.yaw),z:p.z+r*Math.cos(p.yaw)},5.3)
      }
      engine.action(a,'grab',undefined,p)
    }
    if(!a.held)return {}
    const turn=yawError(goal.yaw,p.yaw),distance=dist(p,goal)
    const precise=!!controller||action>=6
    const arrived=distance<(precise ? .095 : .23)&&Math.abs(turn)<(precise ? .055 : .11)
    if(last||arrived){
      engine.release(a,undefined,false)
      return 'Released'
    }
    if(controller)return drive(a,job,tick)
    const speed=precise?Math.min(4.35,distance*5):4.35
    const cmd=motor(a,{x:a.x+goal.x-p.x,z:a.z+goal.z-p.z},speed)
    if(Math.abs(turn)>(precise ? .04 : .08))cmd.turn=Math.sign(turn)
    return cmd
  }
  return {proposal,features,move,drive,slots,count,view,refresh:()=>{cache.clear();views.length=0}}
}
