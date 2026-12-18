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

// Prioritize the two faces exposed to the central walks. The inner hedge
// extends through the corner and the front hedge butts into its long side.
export function gardenPlacements(center){
  const sign=Math.sign(center.x)
  const inner=center.x-sign*3.02,front=center.z+1.92
  return (p,pieces,reserved,rank)=>{
    const side={x:inner,z:front+.475-p.width/2,yaw:Math.PI/2,slot:1}
    const face={x:inner+sign*(.38+p.width/2),z:front,yaw:0,slot:0}
    // Reference the actual end of a previously placed hedge, including
    // any offset from its nominal location caused by collisions.
    const anchor=pieces.find(q=>q.lock&&distance(q,face)<1.7&&Math.abs(yawError(q.yaw,0))<.24)
    if(anchor){
      const yaw=yawError(anchor.yaw,0)
      const c=Math.cos(yaw),s=Math.sin(yaw)
      const dx=-sign*(anchor.width/2+.38),dz=.475-p.width/2
      side.x=anchor.x+c*dx+s*dz
      side.z=anchor.z-s*dx+c*dz
      side.yaw+=yaw
    }
    const available=[face,side].filter(s=>s.slot!==reserved?.slot&&
      !pieces.some(q=>q.lock&&distance(q,s)<1.65))
    return available[rank]??available[0]
  }
}
