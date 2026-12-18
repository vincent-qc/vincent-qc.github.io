// Lines have no preferred end. Rotate through the shorter arc modulo pi.
export const yawError=(target,current)=>Math.atan2(Math.sin(2*(target-current)),Math.cos(2*(target-current)))/2
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)

export function placements(center,actor,stones=[]){
  const axis=Math.atan2(actor.x-center.x,actor.z-center.z)
  // Leave more room along the dragons' starting axis.
  const sides=Array.from({length:4},(_,i)=>{
    const yaw=axis+i*Math.PI/2,r=i%2?2.27:2.82
    return {x:center.x+r*Math.sin(yaw),z:center.z+r*Math.cos(yaw),yaw}
  })
  const blocked=side=>stones.some(wall=>{
    const dx=side.x-wall.x,dz=side.z-wall.z
    const gapX=Math.max(0,Math.abs(dx)-(wall.yaw?wall.depth:wall.width)/2)
    const gapZ=Math.max(0,Math.abs(dz)-(wall.yaw?wall.width:wall.depth)/2)
    return Math.hypot(gapX,gapZ)<.85
  })
  return (p,pieces,reserved,rank)=>{
    const available=sides.filter(s=>s!==reserved&&!blocked(s)&&!pieces.some(q=>q.lock&&distance(q,s)<2))
    const cost=s=>distance(p,s)+1.5*Math.abs(yawError(s.yaw,p.yaw))
    available.sort((a,b)=>cost(a)-cost(b))
    return available[rank]??available[0]
  }
}
