import {arena,repeat} from './open.mjs'
import {controller,unpack} from './open-policy.mjs'
import {horizon,prep} from './env.mjs'

// Queue each physics sample within an action repeat, preserving collisions,
// stair heights and lock timing when rendering faster than the policy runs.
export function openRound(seed,weights){
  const env=arena(seed),g=env.game,act=controller(env,unpack(weights),1)
  const view=structuredClone(g.w),source=[...g.w.actors,...g.w.pieces],dest=[...view.actors,...view.pieces]
  const snapshot=()=>({hidden:g.hidden,t:g.t,objects:source.map(o=>({...o,held:!!o.held}))})
  let curr=snapshot(),prev=curr
  const queue=[]
  function sample(seconds){
    const frame=Math.min(horizon,seconds*10)
    while(curr.t<Math.ceil(frame)){
      if(!queue.length)env.advance(g.w.actors.map(act),0,repeat,null,()=>queue.push(snapshot()))
      prev=curr
      curr=queue.shift()
    }
    const f=frame-curr.t+1
    dest.forEach((out,i)=>{
      const a=prev.objects[i],b=curr.objects[i]
      for(const key of ['x','z',i<4?'y':'yaw'])out[key]=a[key]+(b[key]-a[key])*f
      if(i<4){
        out.heading=b.heading
        out.speed=frame>=horizon?0:Math.hypot(b.x-a.x,b.z-a.z)*10
      }else{
        out.lock=b.lock
        out.held=b.held
      }
    })
    if(curr.t<=prep)return 'Preparing · '+Math.max(1,Math.ceil((prep-frame)/10))+'s'
    const ratio=curr.hidden/(curr.t-prep)
    const status=curr.t<horizon?'Seeking':ratio>.5?'Hiders win':ratio<.5?'Seekers win':'Draw'
    return status+' · '+Math.round(ratio*100)+'% hidden'
  }
  return {view,sample,duration:horizon/10+2}
}
