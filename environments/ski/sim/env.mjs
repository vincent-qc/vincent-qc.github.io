import { cellSize, courseWidth } from '../../lib/sim/grid.mjs'
import { terrain, waterLevel } from '../../lib/sim/terrain.mjs'
import { opening, treePadding } from './course.mjs'

export const maxSpeed=8.0
export const treePenalty=.40,treeRadius=.45,treeEntryPenalty=.30,treeCombinedPenalty=.53
export const wallPenalty=.25,wallContactRate=.2
export const bound=courseWidth/2-.4,dt=1/30
export const stopTime=.72
export function stopPose(s,seconds){
  // Integrate v(t) = entry velocity * (1-t)^2. Shorten the glide on grazing entries.
  const exitTime=(offset,v)=>v ? (cellSize/2-Math.sign(v)*offset)/Math.abs(v) : Infinity
  const room=Math.min(exitTime(s.x-s.goal.x,s.vx),exitTime(s.z-s.goal.z,s.vz))
  const duration=Math.min(stopTime,2.7*Math.max(0,room))
  const t=duration ? Math.min(1,Math.max(0,seconds/duration)) : 1
  const glide=duration*(1-(1-t)**3)/3
  return {x:s.x+s.vx*glide,z:s.z+s.vz*glide,yaw:s.heading,t}
}
export function skate(s,side){
  const reach=Math.max(0,-side*s.extension)
  return {x:side*(.252+.31*reach),z:-.13-.38*reach,yaw:side*.43*reach}
}
// Exponential drag bounds travel by speed / rate. Leave room for the
// head and skis ahead of the bindings, even across a narrow inlet.
const baseFallDrag=7.5
function fallDrag(s){
  const speed=Math.hypot(s.vx,s.vz)
  const rate=baseFallDrag
  if(!speed)return rate
  for(let d=.08;d<speed/rate+1;d+=.08){
    if(!opening(s,s.x+d*s.vx/speed,s.z+d*s.vz/speed)){
      const travel=Math.max(.02,d-.08)
      return Math.max(rate,speed/Math.max(travel*.35,travel-1.1))
    }
  }
  return rate
}

function vertical(s){
  if(!s.falling){
    const a=Math.cos(s.heading),b=Math.sin(s.heading)
    // Support at either binding is enough to glide along a rim.
    for(const side of [-1,1]){
      const {x,z}=skate(s,side)
      if(!opening(s,s.x+x*a+z*b,s.z-x*b+z*a))return
    }
    s.falling=opening(s,s.x,s.z)
    if(!s.falling)return
    s.fallDrag=fallDrag(s)
  }
  s.falling=opening(s,s.x,s.z)??s.falling
  s.vy-=15.5*dt
  s.y+=s.vy*dt
  if(s.y<=waterLevel){s.y=waterLevel;s.done='hole'}
}
function flatSnow(s){
  const {gx,gz}=terrain(s,s.x,s.z)
  return !gx&&!gz&&!opening(s,s.x,s.z)
}
export function canPush(s){
  return canTilt(s)&&!s.stroke&&flatSnow(s)
}
export function step(s,tilt=0,push=false,limit=30/dt){
  if(s.done)return 0
  if(s.falling){
    // Carry the launch velocity into the opening. Ease off gradually
    // instead of crossing a narrow lake and stopping against its far bank.
    const rate=s.fallDrag??baseFallDrag,drag=Math.exp(-rate*dt)
    const dx=s.vx*(1-drag)/rate,dz=s.vz*(1-drag)/rate
    s.vx*=drag
    s.vz*=drag
    if(opening(s,s.x+dx,s.z+dz)){
      s.x+=dx
      s.z+=dz
    }else{
      // Keep the tangential component and damp the bank-normal rebound.
      if(opening(s,s.x+dx,s.z))s.x+=dx
      else s.vx*=-.22
      if(opening(s,s.x,s.z+dz))s.z+=dz
      else s.vz*=-.22
    }
    vertical(s)
    s.steps++
    if(!s.done&&s.steps>=limit)s.done='timeout'
    return 0
  }
  // Launch automatically, then gate each additional skating stroke on snow contact.
  if((!s.stroke&&s.kicks<2)||(push&&canPush(s))){
    s.side*=-1
    const angle=s.heading+s.side*(.075+.025*s.rand())
    s.kx=Math.sin(angle)
    s.kz=Math.cos(angle)
    s.push=1
    s.stroke=24
    s.kicks++
  }
  const impulse=s.stroke>18&&(s.kicks<=2||flatSnow(s))?dt*18*Math.sin((24.5-s.stroke)*Math.PI/6):0
  const {gx,gz}=terrain(s,s.x,s.z)
  const gravity=12.0/(1+gx*gx+gz*gz)
  // Edge pressure redirects existing momentum without adding speed.
  const vx=s.vx-dt*gravity*gx,vz=s.vz-dt*gravity*gz
  const speed=Math.hypot(vx,vz)
  const projecting=s.kx*vx+s.kz*vz
  if(impulse&&projecting>=0){
    s.vx=vx+impulse*s.kx
    s.vz=vz+impulse*s.kz
  }else{
    // Positive tilt is skier's right. The same filtered angle drives the rig.
    const command=canTilt(s)?Math.min(1,Math.max(-1,tilt)):0
    // Ease into each carve. Limit both the roll speed and its rate of change.
    const targetRate=Math.max(-2.6,Math.min(2.6,7*(command-s.tilt)))
    s.rollRate+=.56*(targetRate-s.rollRate)
    s.tilt=Math.max(-1,Math.min(1,s.tilt+dt*s.rollRate))
    const angle=-s.tilt*dt*Math.min(speed/1.65,2.43)
    s.vx=vx*Math.cos(angle)+vz*Math.sin(angle)
    s.vz=vz*Math.cos(angle)-vx*Math.sin(angle)
  }
  if(s.stroke)s.stroke--
  const scale=Math.max(1,Math.hypot(s.vx,s.vz)/maxSpeed)
  s.vx/=scale;s.vz/=scale
  s.x+=s.vx*dt;s.z+=s.vz*dt
  const touching=Math.max(Math.abs(s.x),Math.abs(s.z))>=bound
  const impact=touching&&!s.onWall
  if(impact)s.wallHits++
  if(touching)s.wallSeconds+=dt
  s.onWall=touching
  for(const key of ['x','z']){
    if(Math.abs(s[key])>bound){
      s[key]=Math.sign(s[key])*bound
      s['v'+key]*=-.18
    }
  }
  // A continuous scrape against one forest counts as one impact.
  let treeCost=0
  let contacts,nearTrees,hitWhileNear
  for(const o of s.obstacles){
    const x=s.x-o.x,z=s.z-o.z
    if(o.type==='hole'||Math.abs(x)>o.r+treeRadius+.03||Math.abs(z)>o.r+treeRadius+.03)continue
    // Score the whole forest tile, including the skiable half. Only solid trees block motion.
    let paired=false
    if(o.forest){
      const distance=Math.hypot(Math.max(0,Math.abs(x)-o.r),Math.max(0,Math.abs(z)-o.r))
      const wasNear=s.nearTrees.includes(o)
      if(distance<=treeRadius+(wasNear ? .03 : 0)){
        (nearTrees??=[]).push(o)
        if(!wasNear){
          s.treeEntries++
          treeCost+=treeEntryPenalty
        }
        // Apply each entry charge toward the first hit on this same tile.
        if(wasNear&&s.hitWhileNear?.includes(o))(hitWhileNear??=[]).push(o)
        else paired=true
      }
    }
    const radius=o.r+treePadding
    if(Math.abs(x)>radius+.01||Math.abs(z)>radius+.01)continue
    let nx=0,nz=0,depth=Infinity
    if(o.planes){
      for(const [u,v,d] of o.planes){
        const gap=d+treePadding-u*x-v*z
        if(gap<depth){depth=gap;nx=u;nz=v}
      }
    }else{
      const len=Math.hypot(x,z)
      nx=len?x/len:1;nz=len?z/len:0;depth=radius-len
    }
    if(depth>1e-9||depth>=-.01&&s.contacts.includes(o)){
      (contacts??=[]).push(o)
      if(!s.contacts.includes(o)){
        s.treeHits++
        treeCost+=paired?treeCombinedPenalty-treeEntryPenalty:treePenalty
        if(paired)(hitWhileNear??=[]).push(o)
      }
    }
    if(depth<=0)continue
    s.x+=depth*nx;s.z+=depth*nz
    const inward=Math.min(0,s.vx*nx+s.vz*nz)
    s.vx-=nx*inward;s.vz-=nz*inward
  }
  s.hitWhileNear=hitWhileNear
  s.nearTrees=nearTrees??[]
  s.contacts=contacts??[]
  s.steps++
  if(Math.hypot(s.vx,s.vz)>.19){
    const diff=Math.atan2(s.vx,s.vz)-s.heading
    s.heading+=Math.max(-.105,Math.min(.105,.32*Math.atan2(Math.sin(diff),Math.cos(diff))))
  }
  const t=1-s.stroke/24
  const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
  s.extension=s.side*Math.sqrt(s.push)*smooth(t/.25)*(1-smooth((t-.32)/.53))
  s.y=terrain(s,s.x,s.z).y
  vertical(s)
  if(!s.falling&&Math.max(Math.abs(s.x-s.goal.x),Math.abs(s.z-s.goal.z))<=cellSize/2)s.done='goal'
  if(!s.done&&s.steps>=limit)s.done='timeout'
  return Number(s.done==='goal')-treeCost
    -wallPenalty*Number(impact)-wallContactRate*dt*Number(touching)
}

export function canTilt(s){
  return s.kicks>=2&&s.stroke<=18&&!s.falling&&!s.done
}
