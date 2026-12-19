export const maxSpeed=7.0
export const treePenalty=.3,treeRadius=.45,treeEntryPenalty=.13
export const wallPenalty=.25,wallContactRate=.2
export const size=8,cellSize=22.5/7,courseWidth=size*cellSize
export const bound=courseWidth/2-.4,dt=1/30
export const stopTime=.84
export function stopPose(s,seconds){
  // Integrate v(t) = entry velocity * (1-t)^2. Shorten the glide on grazing entries.
  const exitTime=(offset,v)=>v ? (cellSize/2-Math.sign(v)*offset)/Math.abs(v) : Infinity
  const room=Math.min(exitTime(s.x-s.goal.x,s.vx),exitTime(s.z-s.goal.z,s.vz))
  const duration=Math.min(stopTime,2.7*Math.max(0,room))
  const t=duration ? Math.min(1,Math.max(0,seconds/duration)) : 1
  const glide=duration*(1-(1-t)**3)/3
  return {x:s.x+s.vx*glide,z:s.z+s.vz*glide,yaw:s.heading,t}
}
export function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const holeRadius=cellSize/2,waterLevel=-.88
// Each cell shares corners with its neighbors. The diagonal connects the
// northeast and southwest vertices, forming a continuous inside/outside bend.
export function terrain(s,x,z){
  const u=Math.max(0,Math.min(size,x/cellSize+size/2))
  const v=Math.max(0,Math.min(size,z/cellSize+size/2))
  const i=Math.min(size-1,Math.floor(u)),j=Math.min(size-1,Math.floor(v))
  const a=u-i,b=v-j,k=j*(size+1)+i,h=s.heights
  const nw=h[k],ne=h[k+1],sw=h[k+size+1],se=h[k+size+2]
  const top=a+b<=1
  const dx=top?ne-nw:se-sw,dz=top?sw-nw:se-ne
  return {y:top?nw+a*dx+b*dz:se+(a-1)*dx+(b-1)*dz,gx:dx/cellSize,gz:dz/cellSize}
}
// Four-neighbor DFS. Forest cells are blocked even if the trunks leave a gap.
export function snowPath(cells,startIndex,goalIndex){
  const seen=new Set(),path=[]
  function visit(i){
    if(seen.has(i)||cells[i]?.type!=='empty')return false
    seen.add(i)
    path.push(i)
    if(i===goalIndex||i%size<size-1&&visit(i+1)||visit(i+size)||
      i%size>0&&visit(i-1)||visit(i-size))return true
    path.pop()
    return false
  }
  visit(startIndex)
  return path
}

// Relocate isolated holes without changing water coverage or blocking the route.
function clusterLakes(cells,path,rand){
  const route=new Set(path)
  const wetEdges=i=>neighbors[i].filter(j=>cells[j].type==='hole').length
  for(const [i,cell] of cells.entries()){
    if(cell.type!=='hole'||wetEdges(i)||rand()<.2)continue
    cell.type='empty'
    const shore=[]
    for(const [j,target] of cells.entries()){
      if(target.type!=='empty'||route.has(j))continue
      // Give bays with multiple wet edges more chances to fill in.
      for(let n=wetEdges(j);n>0;n--)shore.push(target)
    }
    const target=shore.length?shore[Math.floor(rand()*shore.length)]:cell
    target.type='hole'
    ;[cell.r,target.r]=[target.r,cell.r]
  }
}

// Each breadth-first layer adds one straight run of any length.
export function minimumTurns(cells,start,goal){
  const seen=new Set([start]),queue=[start]
  let head=0
  for(let turns=0;head<queue.length;turns++){
    const end=queue.length
    while(head<end){
      const i=queue[head++]
      for(const [dx,dz] of directions){
        let j=i
        while(j%size+dx>=0&&j%size+dx<size){
          // Diagonal skis need clearance on both sides of the corner.
          if(dx&&dz&&(cells[j+dx].type!=='empty'||cells[j+dz*size]?.type!=='empty'))break
          j+=dx+dz*size
          if(cells[j]?.type!=='empty')break
          if(j===goal)return turns
          if(seen.has(j))continue
          seen.add(j)
          queue.push(j)
        }
      }
    }
  }
  return Infinity
}

function populate(rand,startIndex,goalIndex,winding){
  const startRow=Math.floor(startIndex/size),goalRow=Math.floor(goalIndex/size)
  const mid=Math.floor(size/2),bendRow=winding?mid:goalRow
  const goalCol=goalIndex%size
  for(let attempt=0;;attempt++){
    const cells=[]
    for(let i=0;i<size*size;i++){
      const col=i%size,row=Math.floor(i/size)
      const x=(col-(size-1)/2)*cellSize,z=(row-(size-1)/2)*cellSize
      // On repeated failures reserve a bent corridor instead of a one-turn perimeter.
      const corridor=row===startRow&&col>=startIndex%size&&col<=mid||
        col===mid&&row>=startRow&&row<=bendRow||
        row===bendRow&&col>=mid&&col<=goalCol||
        col===goalCol&&row>=bendRow&&row<=goalRow
      const reserved=i===startIndex||i===goalIndex||attempt>=80&&corridor
      const u=reserved?1:rand()
      let type=u<.32?'hole':u<.51?'tree':'empty'
      // Grow adjoining patches without imposing a repeating tile pattern.
      if(!reserved&&rand()<.23){
        const neighbor=rand()<.5&&col?cells[i-1]:cells[i-size]
        if(neighbor&&neighbor.type!=='empty')type=neighbor.type
      }
      cells.push({x,z,type,r:type==='hole'?holeRadius:.79})
    }
    const path=snowPath(cells,startIndex,goalIndex)
    if(!path.length)continue
    clusterLakes(cells,path,rand)
    const turns=minimumTurns(cells,startIndex,goalIndex)
    if(winding?turns<3:turns!==2)continue
    if(!banks(cells))continue
    if(!cells[startIndex].cuts&&!cells[goalIndex].cuts)return cells
  }
}

function plant(cells,rand){
  for(const cell of cells){
    if(cell.type!=='tree')continue
    const cut=cell.cuts?.[0]
    const full=!cut&&rand()<.75
    const sx=cut?.sx??(rand()<.5?-1:1),sz=cut?.sz??(rand()<.5?-1:1)
    cell.forest=full?'full':'half'
    cell.r=cellSize/2
    // Outward unit normals and distances from the cell center.
    cell.planes=full?compass.map(([x,z])=>[x,z,cell.r]):[
      [sx,0,cell.r],[0,sz,cell.r],[-sx*Math.SQRT1_2,-sz*Math.SQRT1_2,0]]
    const positions=full?[[0,0,1.32],[-.91,-.91,1],[.91,-.91,1],[-.91,.91,1],[.91,.91,1]]:
      [[.95,.95,1.15],[1.12,-.52,.85],[-.52,1.12,.85]]
    cell.trees=positions.map(([x,z,scale])=>({
      type:'tree',x:cell.x+sx*x+(rand()-.5)*.22,z:cell.z+sz*z+(rand()-.5)*.22,
      scale:scale*(.94+rand()*.2)
    }))
    for(const p of cell.trees)for(const cut of cell.cuts??[]){
      const inset=channel+.42-(p.x-cut.x)*cut.sx-(p.z-cut.z)*cut.sz
      if(inset>0){p.x+=inset*.5*cut.sx;p.z+=inset*.5*cut.sz}
    }
  }
  return cells.filter(c=>c.type!=='empty')
}

// Clip a segment to the same convex forest footprint used by collisions.
function crossesForest(o,a,x,z,pad){
  let lo=0,hi=1
  for(const [nx,nz,d] of o.planes){
    const gap=d+pad-nx*(a.x-o.x)-nz*(a.z-o.z),v=nx*x+nz*z
    if(v>0)hi=Math.min(hi,gap/v)
    else if(v<0)lo=Math.max(lo,gap/v)
    else if(gap<=0)return false
    if(lo>=hi)return false
  }
  return true
}

// Compass order around a hole. A missing diagonal between two open
// neighbors forms an inside corner around a projecting snow tile.
export const bankCut=.83,bankLip=.24,channel=cellSize
export const compass=[[0,-1],[1,0],[0,1],[-1,0]]
const directions=[...compass,[1,1],[1,-1],[-1,1],[-1,-1]]
const neighbors=Array.from({length:size*size},(_,i)=>compass
  .filter(([dx,dz])=>i%size+dx>=0&&i%size+dx<size&&i+dz*size>=0&&i+dz*size<size*size)
  .map(([dx,dz])=>i+dx+dz*size))
function banks(cells){
  const joins=new Set()
  const key=(x,z)=>Math.round(x/cellSize+size/2)+(size+1)*Math.round(z/cellSize+size/2)
  for(const [i,o] of cells.entries()){
    if(o.type!=='hole')continue
    function open(dx,dz){
      const col=i%size+dx,row=Math.floor(i/size)+dz
      return col>=0&&col<size&&row>=0&&row<size&&cells[row*size+col].type==='hole'
    }
    o.edges=compass.map(([dx,dz])=>!open(dx,dz))
    o.corners=compass.map(([dx,dz],j)=>{
      const k=(j+1)%4,[ex,ez]=compass[k]
      if(o.edges[j]&&o.edges[k]){
        if(!open(dx+ex,dz+ez))return 1
        // Record both snow cutouts once per diagonally touching pair.
        if(dz+ez>0){
          const x=o.x+o.r*(dx+ex),z=o.z+o.r*(dz+ez)
          for(const [a,b] of [[dx,dz],[ex,ez]]){
            const land=cells[i+a+b*size]
            joins.add(key(x+a*channel,z+b*channel))
            joins.add(key(x-a*channel,z-b*channel))
            land.cuts??=[]
            land.cuts.push({x,z,sx:Math.sign(land.x-x),sz:Math.sign(land.z-z),owner:o})
          }
        }
        return 2
      }
      if(!o.edges[j]&&!o.edges[k]&&!open(dx+ex,dz+ez))return -1
      return 0
    })
  }
  // Two cuts on the same tile would consume its entire snow surface.
  if(cells.some(c=>c.cuts?.length>1))return false
  for(const o of cells)if(o.type==='hole'){
    o.edges=o.edges.map((edge,i)=>edge&&o.corners[i]!==2&&o.corners[(i+3)%4]!==2)
    o.corners=o.corners.map((corner,i)=>{
      const [dx,dz]=compass[i],[ex,ez]=compass[(i+1)%4]
      return joins.has(key(o.x+o.r*(dx+ex),o.z+o.r*(dz+ez)))?3:corner
    })
  }
  return true
}
// A* on visible cell centers, including a waypoint in each open half forest.
// Long diagonal sightlines can bypass many turns in the grid DFS.
export function shortestLength(s){
  const points=[s.start,s.goal]
  for(const cell of s.cells){
    if(cell.cuts){
      if(cell.type==='empty'){
        const {sx,sz}=cell.cuts[0]
        points.push({x:cell.x+sx*.65,z:cell.z+sz*.65})
      }
    }else if(cell.type==='empty'){
      if(dist(cell,s.start)&&dist(cell,s.goal))points.push(cell)
    }else if(cell.forest==='half'){
      const [nx,nz]=cell.planes[2]
      points.push({x:cell.x+nx*.8,z:cell.z+nz*.8})
    }
  }
  const remaining=points.map(p=>dist(p,s.goal))
  const cost=points.map(()=>Infinity),closed=new Set()
  cost[0]=0
  for(;;){
    let i=-1,best=Infinity
    for(let j=0;j<points.length;j++){
      const estimate=cost[j]+remaining[j]
      if(estimate<best&&!closed.has(j)){i=j;best=estimate}
    }
    if(i===-1||i===1)return cost[1]
    closed.add(i)
    for(let j=1;j<points.length;j++){
      if(closed.has(j))continue
      const next=cost[i]+dist(points[i],points[j])
      if(next<cost[j]&&clear(s,points[i],points[j],.08))cost[j]=next
    }
  }
}

function chooseCourse(rand,startIndex,goalIndex,winding){
  let best
  for(let attempt=0;attempt<12;attempt++){
    const cells=populate(rand,startIndex,goalIndex,winding)
    const obstacles=plant(cells,rand),cuts=cells.flatMap(c=>c.cuts??[])
    const center=({x,z})=>({x,z})
    const start=center(cells[startIndex]),goal=center(cells[goalIndex])
    const course={cells,start,goal,obstacles,cuts}
    const ratio=shortestLength(course)/dist(start,goal)
    const error=Math.abs(ratio-1.23)
    if(!best||error<best.error)best={course,error}
    if(rand()<Math.exp(-.5*(error/.075)**2))return course
  }
  return best.course
}

export function reset(seed,path){
  const rand=random(seed)
  rand();rand()
  const levels=4+Math.floor(rand()*3),heights=[]
  const choices=[0,1,size]
  const startIndex=choices[Math.floor(rand()*3)]
  const goalIndex=size*size-1-choices[Math.floor(rand()*3)]
  // Monotone cuts have a flat landing at each end and never overlap.
  const terraces=levels===4?[3,8,13]:levels===5?[3,6,10,13]:[3,6,8,11,14]
  const axes=terraces.map(()=>rand()<.5)
  if(levels===6)axes.fill(axes[0])
  const offsets=terraces.map(c=>levels>=5?0:Math.max(3-c,Math.min(2*size-2-c,Math.floor(rand()*3)-1)))
  if(levels===4)for(let k=1;k<terraces.length;k++)offsets[k]=Math.max(offsets[k],terraces[k-1]+offsets[k-1]+3-terraces[k])
  for(let j=0;j<=size;j++)for(let i=0;i<=size;i++){
    let y=0
    terraces.forEach((cut,k)=>{
      const bend=axes[k]?Math.floor(i/2)*2+j:Math.floor(j/2)*2+i
      if(bend<cut+offsets[k])y+=1.52
    })
    // Extend only the selected landings, preserving the downhill ordering.
    if(i<=startIndex%size+1&&j<=Math.floor(startIndex/size)+1)y=(levels-1)*1.52
    if(i>=goalIndex%size&&j>=Math.floor(goalIndex/size))y=0
    heights.push(y)
  }
  // The demo advances seeds sequentially, alternating route difficulty.
  const {cells,start,goal,obstacles,cuts}=chooseCourse(rand,startIndex,goalIndex,seed%2!==0)
  // Keep cosmetic variation independent of the simulator random stream.
  const style=random(seed^0x5bc198)
  for(const cell of cells)if(cell.trees){
    const dominant=Math.floor(style()*3)
    for(const tree of cell.trees){
      tree.model=style()<.57?dominant:Math.floor(style()*3)
      tree.rotation=style()*2*Math.PI
    }
  }
  const s={...start,start,goal,startIndex,goalIndex,cells,cuts,levels,heights,obstacles,y:heights[0],vy:0,heading:Math.atan2(goal.x-start.x,goal.z-start.z),
    wallHits:0,wallSeconds:0,onWall:false,treeHits:0,treeEntries:0,nearTrees:[],contacts:[],extension:0,vx:0,vz:0,kicks:0,tilt:0,rollRate:0,stroke:0,side:-1,push:0,steps:0,done:null,rand:random(seed^12345)}
  s.path=path??route(s)
  const first=waypoint(s,s.path,.38)
  s.heading=Math.atan2(first.x-s.x,first.z-s.z)
  return s
}
export function opening(s,x,z){
  for(const cut of s.cuts??[]){
    const a=(x-cut.x)*cut.sx,b=(z-cut.z)*cut.sz
    if(a>=0&&b>=0&&a+b<channel-Math.SQRT2*bankLip&&s.obstacles.includes(cut.owner))return cut.owner
  }
  return s.obstacles.find(o=>{
    if(o.type!=='hole')return false
    const dx=x-o.x,dz=z-o.z,r=o.r
    if(Math.abs(dx)>r+1e-9||Math.abs(dz)>r+1e-9)return false
    if(!o.edges)return true
    const i=dx>0?1:3,j=dz>0?2:0
    const a=r-Math.abs(dx),b=r-Math.abs(dz)
    const corner=o.corners[(i+1)%4===j?i:j]
    if((o.edges[i]&&a<bankLip)||(o.edges[j]&&b<bankLip))return false
    return a+b>=(corner===1?bankCut+Math.SQRT2*bankLip:corner===-1?bankLip:0)-1e-9
  })
}
export function skate(s,side){
  const reach=Math.max(0,-side*s.extension)
  return {x:side*(.252+.31*reach),z:-.13-.38*reach,yaw:side*.43*reach}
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
  }
  // Once airborne, only the actual bank can stop lateral motion.
  s.falling=opening(s,s.x,s.z)??s.falling
  s.vy-=9.81*dt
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
export function step(s,tilt=0,push=false){
  if(s.done)return 0
  if(s.falling){
    for(const k of ['x','z']){
      const next=s[k]+s['v'+k]*dt
      if(opening(s,k==='x'?next:s.x,k==='z'?next:s.z))s[k]=next
      else s['v'+k]=0
    }
    vertical(s)
    s.steps++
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
  const gravity=11.3/(1+gx*gx+gz*gz)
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
  const before=s.treeHits
  const entries=s.treeEntries
  let contacts,nearTrees
  for(const o of s.obstacles){
    const x=s.x-o.x,z=s.z-o.z
    if(o.type==='hole'||Math.abs(x)>o.r+treeRadius+.03||Math.abs(z)>o.r+treeRadius+.03)continue
    // Score the whole forest tile, including the skiable half. Only solid trees block motion.
    if(o.forest){
      const distance=Math.hypot(Math.max(0,Math.abs(x)-o.r),Math.max(0,Math.abs(z)-o.r))
      const wasNear=s.nearTrees.includes(o)
      if(distance<=treeRadius+(wasNear ? .03 : 0)){
        (nearTrees??=[]).push(o)
        if(!wasNear)s.treeEntries++
      }
    }
    if(Math.abs(x)>o.r+.01||Math.abs(z)>o.r+.01)continue
    let nx=0,nz=0,depth=Infinity
    if(o.planes){
      for(const [u,v,d] of o.planes){
        const gap=d-u*x-v*z
        if(gap<depth){depth=gap;nx=u;nz=v}
      }
    }else{
      const len=Math.hypot(x,z)
      nx=len?x/len:1;nz=len?z/len:0;depth=o.r-len
    }
    if(depth>1e-9||depth>=-.01&&s.contacts.includes(o)){
      (contacts??=[]).push(o)
      if(!s.contacts.includes(o))s.treeHits++
    }
    if(depth<=0)continue
    s.x+=depth*nx;s.z+=depth*nz
    const inward=Math.min(0,s.vx*nx+s.vz*nz)
    s.vx-=nx*inward;s.vz-=nz*inward
  }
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
  if(!s.done&&s.steps>=900)s.done='timeout'
  return Number(s.done==='goal')-treePenalty*(s.treeHits-before)-treeEntryPenalty*(s.treeEntries-entries)
    -wallPenalty*Number(impact)-wallContactRate*dt*Number(touching)
}

// Plan on a coarse map. The continuous controller can skip visible waypoints.
function clear(s,a,b,pad,treePad=pad){
  const x=b.x-a.x,z=b.z-a.z
  for(const cut of s.cuts){
    // Segment vs the diamond formed by the two half-cell cuts.
    const radius=channel+pad*Math.SQRT2
    const u=a.x-cut.x+a.z-cut.z,v=a.x-cut.x-a.z+cut.z
    if(Math.abs(u+(x+z)/2)<radius+Math.abs(x+z)/2&&
       Math.abs(v+(x-z)/2)<radius+Math.abs(x-z)/2&&
       Math.abs(u*(x-z)-v*(x+z))<radius*(Math.abs(x-z)+Math.abs(x+z)))return false
  }
  for(const o of s.obstacles){
    if(o.planes){
      // Inside the preferred clearance, allow a waypoint that leads back out.
      let clearance=treePad
      if(treePad>0){
        let gap=0
        for(const [nx,nz,d] of o.planes)gap=Math.max(gap,nx*(a.x-o.x)+nz*(a.z-o.z)-d)
        clearance=Math.min(treePad,Math.max(0,gap-1e-8))
      }
      if(crossesForest(o,a,x,z,clearance))return false
      continue
    }
    const dx=o.x-a.x,dz=o.z-a.z
    if(o.type==='hole'){
      // Segment vs padded square, using separating axes.
      const r=o.r+pad
      if(Math.abs(dx-x/2)<r+Math.abs(x)/2&&Math.abs(dz-z/2)<r+Math.abs(z)/2&&
        (!x&&!z||Math.abs(dx*z-dz*x)<r*(Math.abs(x)+Math.abs(z))))return false
      continue
    }
    const t=Math.min(1,Math.max(0,(dx*x+dz*z)/(x*x+z*z||1)))
    if((dx-t*x)**2+(dz-t*z)**2<(o.r+pad)**2)return false
  }
  return true
}
export function route(s){
  for(const pad of [.65,.3,.06]){
    const queue=[{...s.goal}],seen=new Set()
    for(let i=0;i<queue.length;i++){
      const p=queue[i]
      if(clear(s,p,s.start,pad)){
        const path=[]
        for(let q=p;q;q=q.next)path.push(q)
        return path
      }
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const x=Math.round(p.x)+dx,z=Math.round(p.z)+dz,key=x*32+z
        if(Math.abs(x)>bound||Math.abs(z)>bound||seen.has(key))continue
        const q={x,z,next:p}
        if(clear(s,p,q,pad)){seen.add(key);queue.push(q)}
      }
    }
  }
  return [s.goal]
}
export function canTilt(s){
  return s.kicks>=2&&s.stroke<=18&&!s.falling&&!s.done
}
function waypoint(s,path,margin,treeMargin=margin){
  let target=path.reduce((a,b)=>dist(s,a)<dist(s,b)?a:b)
  for(let i=path.length-1;i>=0;i--){
    if(clear(s,s,path[i],margin,treeMargin)){target=path[i];break}
  }
  return target
}

// A single scalar policy learns how far to lean from the waypoint bearing,
// cross-slope gravity, current lean and speed. It never requests a force.
export function policy(s,path,weights){
  const [gain,damping,margin,gravity,speedGain]=weights
  const treeMargin=weights[8]
  if(!canTilt(s))return 0
  if((s.steps-30)%2)return s.command??0
  const target=waypoint(s,path,margin,treeMargin)
  const x=target.x-s.x,z=target.z-s.z
  const speed=Math.hypot(s.vx,s.vz)
  const error=Math.atan2(s.vx*z-s.vz*x,s.vx*x+s.vz*z)
  const ahead=terrain(s,s.x+.25*s.vx,s.z+.25*s.vz)
  const cross=(s.vx*ahead.gz-s.vz*ahead.gx)/(speed||1)
  // Anticipate a perimeter crossing while leaving parallel travel alone.
  const overshoot=(p,v)=>Math.sign(v)*Math.max(0,Math.sign(v)*p+.55*Math.abs(v)-bound)
  const away=(s.vz*overshoot(s.x,s.vx)-s.vx*overshoot(s.z,s.vz))/(speed||1)
  // Project the skier onto the near side of a tree cell and steer away
  // from the closest point. Only consider trees ahead of the skis.
  let avoid=0
  if(weights[10])for(const o of s.obstacles){
    if(!o.forest)continue
    const dx=o.x-s.x,dz=o.z-s.z
    const time=(dx*s.vx+dz*s.vz)/(speed*speed||1)
    if(time<=0||time>.95)continue
    const offset=v=>Math.sign(v)*Math.max(0,Math.abs(v)-o.r)
    const t=Math.min(time,.42)
    const px=offset(dx-t*s.vx),pz=offset(dz-t*s.vz)
    const gap=Math.hypot(px,pz)
    if(gap>treeRadius+.2)continue
    const side=Math.sign(s.vz*dx-s.vx*dz)
    avoid+=side*(treeRadius+.2-gap)
  }
  return s.command=Math.tanh((gain+speedGain*speed)*error-damping*s.tilt+gravity*cross+
    (weights[9]??0)*away+(weights[10]??0)*avoid)
}

// Learned binary action alongside continuous tilt. Prefer room to glide.
export function pushAction(s,tilt,w){
  if(!canPush(s)||w.length<8)return false
  const speed=Math.hypot(s.vx,s.vz)
  const turn=Math.max(Math.abs(s.tilt),Math.abs(tilt))
  const ahead=terrain(s,s.x+Math.sin(s.heading)*2,s.z+Math.cos(s.heading)*2)
  return speed+w[6]*turn+w[7]*Math.hypot(ahead.gx,ahead.gz)<w[5]
}

export function act(s,path,w){
  if(!canTilt(s))return 0
  if((s.steps-30)%2)return s.command??0
  const proposed=policy(s,path,w)
  function predict(action){
    const trial={...s,rand:()=>.5,command:action}
    for(let i=0;i<24&&!trial.done&&!trial.falling;i++){
      if(i>=12)action=policy(trial,path,w)
      step(trial,action)
    }
    return trial
  }
  const forecast=predict(proposed)
  if(!forecast.falling)return proposed
  let best=proposed,cost=Infinity
  for(const candidate of [-1,-.66,-.33,0,.33,.66,1]){
    const trial=predict(candidate)
    if(trial.falling||!trial.kicks)continue
    const remaining=Math.min(...path.map((p,j)=>dist(p,trial)+path.length-1-j))
    if(remaining<cost){cost=remaining;best=candidate}
  }
  return s.command=best
}
