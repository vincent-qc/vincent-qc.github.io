import {yawError} from './placement.mjs'
import {local} from '../../little-worlds/physics.mjs'
import {rng} from '../game.mjs'

export const relativeDim=53
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const point=(q,u,v)=>({
  x:q.x+u*Math.cos(q.yaw)+v*Math.sin(q.yaw),
  z:q.z-u*Math.sin(q.yaw)+v*Math.cos(q.yaw)
})

// Each extra action selects the best nearby extension, corner or bridge
// for this hedge. Only the destination is computed here. Motion is physical.
export function targets(w,center,p,slots){
  const anchors=[...w.stones,...w.pieces.filter(q=>q.lock)].filter(q=>q!==p&&dist(q,center)<5)
  const best=[null,null,null],cost=[Infinity,Infinity,Infinity]
  function offer(anchor,kind,xy,yaw){
    const goal={...xy,yaw}
    if(Math.abs(goal.x)>9.1||Math.abs(goal.z)>8.6||dist(goal,center)>4.45)return
    let slot,fit=Infinity
    for(const s of slots){
      const d=dist(goal,s)+1.6*Math.abs(yawError(yaw,s.yaw))
      if(d<fit){slot=s.slot;fit=d}
    }
    if(fit>2.1)return
    const ends=[point(goal,p.width/2,0),point(goal,-p.width/2,0)]
    let other=Infinity
    for(const q of anchors)if(q!==anchor){
      if(local(q,goal).gap<.62)return
      for(const e of ends)other=Math.min(other,local(q,e).gap)
    }
    const score=fit+.28*dist(p,goal)+.38*Math.abs(yawError(p.yaw,yaw))
    if(score<cost[kind]){cost[kind]=score;best[kind]={...goal,slot}}
    if(other<.9&&score+other*3<cost[2]){
      // Split a residual gap between the two ends instead of overhanging one.
      const [near,far]=ends.sort((a,b)=>local(anchor,a).gap-local(anchor,b).gap)
      const shift=Math.min(.22,other/2)/p.width
      best[2]={x:goal.x+(far.x-near.x)*shift,z:goal.z+(far.z-near.z)*shift,yaw,slot}
      cost[2]=score+other*3
    }
  }
  for(const q of anchors)for(const sign of [-1,1]){
    const overlap=q.fixed ? .105 : .16
    offer(q,0,point(q,sign*((q.width+p.width)/2-overlap),0),q.yaw)
    for(const side of [-1,1]){
      offer(q,1,point(q,sign*(q.width-p.depth)/2,side*((q.depth+p.width)/2-overlap)),q.yaw+Math.PI/2)
      offer(q,1,point(q,sign*((q.width+p.depth)/2-overlap),side*(p.width-q.depth)/2),q.yaw+Math.PI/2)
    }
  }
  return best
}

// Score the widest continuous uncovered run around a reference rectangle.
// Clip each solid to a band around each face, then merge projected intervals.
// This is a geometric diagnostic, independent of seeker reachability.
export function maxGap(w,center){
  const sign=Math.sign(center.x),cx=sign*5.45,cz=-5.05
  const spans=[],fixed=[...w.stones,...w.pieces.filter(p=>p.lock)]
  let start=0
  for(const [dx,dz,half,offset] of [[1,0,2.55,2.35],[0,-1,2.35,2.55],[-1,0,2.55,2.35],[0,1,2.35,2.55]]){
    for(const p of fixed){
      const u=(p.x-cx)*dx+(p.z-cz)*dz,v=(p.z-cz)*dx-(p.x-cx)*dz-offset
      const c=Math.cos(p.yaw)*dx-Math.sin(p.yaw)*dz,s=Math.sin(p.yaw)*dx+Math.cos(p.yaw)*dz
      const a=Math.abs(c)*p.width/2+Math.abs(s)*p.depth/2,b=Math.abs(s)*p.width/2+Math.abs(c)*p.depth/2
      if(Math.abs(u)>half+a||Math.abs(v)>.65+b)continue
      let lo=Infinity,hi=-Infinity
      const vertices=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[u+i*c*p.width/2+j*s*p.depth/2,v-i*s*p.width/2+j*c*p.depth/2])
      for(let i=0;i<4;i++){
        const [x,y]=vertices[i],[xx,yy]=vertices[(i+1)%4]
        if(Math.abs(y)<=.65){lo=Math.min(lo,x);hi=Math.max(hi,x)}
        for(const h of [-.65,.65])if((y<h)!==(yy<h)){
          const at=x+(xx-x)*(h-y)/(yy-y)
          lo=Math.min(lo,at);hi=Math.max(hi,at)
        }
      }
      if(lo<half&&hi>-half)spans.push([start+half+Math.max(-half,lo),start+half+Math.min(half,hi)])
    }
    start+=2*half
  }
  if(!spans.length)return start
  spans.sort((a,b)=>a[0]-b[0])
  let last=spans[0][0],gap=0
  for(const [a,b] of spans){gap=Math.max(gap,a-last);last=Math.max(last,b)}
  return Math.max(gap,start-last+spans[0][0])
}

export function lessonLayout(w,center,seed,level){
  if(level===5)return
  const random=rng(Math.imul(seed,7919)),sign=Math.sign(center.x)
  const x=sign*5.45,z=-5.05
  Object.assign(center,{x,z})
  w.actors.slice(0,2).forEach((a,i)=>Object.assign(a,{x:x+(i ? .93:-.93),z:z+(i ? .74:-.74)}))
  w.stones=[];w.ramps=[];delete w.fountain
  const count=[0,1,1,2,4][level],first=Math.floor(random()*4)
  w.pieces=[0,1,2,3].map(i=>{
    const vertical=i%2,side=i<2?1:-1,width=vertical?4.7:4.4
    const loose=(i+4-first)%4<count
    // Avoid the hall to the north and keep all tips inside the island.
    const reach=[2.5,1.12,.76,1.88][i]
    let shift=0
    if(loose){
      const maxShift=Math.min(reach,level===4?2.5:1.45)
      shift=level===1?(vertical ? .2 : .52)+.2*random():.68+random()*(maxShift-.68)
    }
    const along=loose&&level>1?(random()-.5)*1.35:0
    const yaw=vertical*Math.PI/2+(loose&&level>1?(random()-.5)*level*(i===2 ? .01:.10):0)
    return {x:x+(vertical?-sign*side*(2.55+shift):along),z:z+(vertical?along:side*(2.35+shift)),
      w:width,width,depth:.95,d:.95,yaw,angle:0,lightweight:true,held:null,stair:false,lock:loose?null:'blue'}
  })
}

// Fit the requested face to a real corner, then try to bridge the two
// nearest tips. Only the destination changes, never the physical pose.
export function endpointGoal(w,p,goal){
  if(!goal)return null
  const anchors=[...w.stones,...w.pieces.filter(q=>q.lock&&q!==p)]
  const tips=[]
  for(const q of anchors)for(const s of [-1,1]){
    const end=point(q,s*(q.width/2-.475),0)
    if(dist(end,goal)>p.width/2+2)continue
    const parallel=Math.abs(Math.cos(q.yaw-goal.yaw))>.7
    tips.push({q,...point(q,s*(q.width/2-(parallel?0:.475)),0),parallel})
  }
  let best=goal,cost=Infinity
  for(const tip of tips)for(const s of [-1,1]){
    const reach=p.width/2+(tip.parallel?-.13:.34)
    const offer=(yaw,xy)=>{
      const delta=dist(xy,goal)
      if(delta>1.78||anchors.some(q=>local(q,xy).gap<.65))return
      const ends=[-1,1].map(k=>point({...xy,yaw},k*p.width/2,0))
      const gaps=ends.map(e=>Math.min(1.6,...anchors.map(q=>local(q,e).gap)))
      const score=.45*delta+.12*dist(p,xy)+gaps[0]+gaps[1]+Math.abs(yawError(goal.yaw,yaw))
      if(score<cost){cost=score;best={...goal,...xy,yaw}}
    }
    offer(goal.yaw,point({...tip,yaw:goal.yaw},s*reach,0))
    for(const b of tips)if(b.q!==tip.q){
      const yaw=Math.atan2(tip.z-b.z,b.x-tip.x)
      if(Math.abs(yawError(goal.yaw,yaw))>.38||Math.abs(dist(tip,b)-reach-p.width/2-(b.parallel?-.13:.34))>.55)continue
      offer(yaw,point({...tip,yaw},reach,0))
    }
  }
  return best
}
