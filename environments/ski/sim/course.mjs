import { size, cellSize } from '../../lib/sim/grid.mjs'
import { bankCut, bankLip, compass } from '../../lib/sim/terrain.mjs'
import { random } from '../../lib/util/random.mjs'

export const treePadding=.05
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const holeRadius=cellSize/2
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

// Flood backwards from the goal first, then let side branches drain into
// lakes. Right and down never climb. Only count a reverse exit when
// it is level with the lowest point of the tile, even after sliding down.
function canExit(i,j,height){
  return j>i||height[j].center<=height[i].low
}
function closeDeadEnds(cells,start,goal,height){
  const safe=new Set([goal])
  function expand(){
    for(const i of safe)for(const j of neighbors[i]){
      if(cells[j].type==='empty'&&canExit(j,i,height))safe.add(j)
    }
  }
  expand()
  if(!safe.has(start))return false
  for(const [i,c] of cells.entries())if(c.type==='hole')safe.add(i)
  expand()
  for(const [i,c] of cells.entries())if(!safe.has(i))c.type='tree'
  return true
}

function populate(rand,startIndex,goalIndex,winding,height){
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
    if(!closeDeadEnds(cells,startIndex,goalIndex,height))continue
    const turns=minimumTurns(cells,startIndex,goalIndex)
    if(winding?turns<3:turns!==2)continue
    if(!banks(cells))continue
    if(!cells[startIndex].cuts&&!cells[goalIndex].cuts)return cells
  }
}

// Includes the widest snow pillow at any rotation.
export const bushRadius=1.1
function fitBush(cell,tree){
  const half=cell.forest==='half'
  const dx=tree.x-cell.x,dz=tree.z-cell.z
  const center=Math.hypot(dx,dz)<.3
  const radius=Math.min(tree.scale*bushRadius,half ? .64 : center ? cell.r-.04 : .86)
  tree.scale=radius/bushRadius
  // Inset the square edges first, then the diagonal of a half forest.
  const limit=cell.r-radius
  const clamp=v=>Math.max(-limit,Math.min(limit,v))
  let x=clamp(dx),z=clamp(dz)
  if(half){
    const sx=cell.planes[0][0],sz=cell.planes[1][1]
    const diagonal=radius*Math.SQRT2
    if(sx*x+sz*z<diagonal){
      // Project onto the inset diagonal segment, including its endpoints.
      const u=Math.max(diagonal-limit,Math.min(limit,(sx*x-sz*z+diagonal)/2))
      x=sx*u
      z=sz*(diagonal-u)
    }
  }
  tree.x=cell.x+x
  tree.z=cell.z+z
}

function plant(cells,rand,height){
  for(const [i,cell] of cells.entries()){
    if(cell.type!=='tree')continue
    const cut=cell.cuts?.[0]
    const dense=!cut&&rand()<.75
    const sx=cut?.sx??(rand()<.5?-1:1),sz=cut?.sz??(rand()<.5?-1:1)
    // The open triangle must lead onto snow or water. A diagonal forest
    // joining across its open corner would split it into two pockets.
    const col=i%size
    const viable=j=>cells[j]&&cells[j].type!=='tree'&&canExit(i,j,height)
    const exit=col-sx>=0&&col-sx<size&&viable(i-sx)||viable(i-sz*size)
    const split=col-sx>=0&&col-sx<size&&cells[i-sx-sz*size]?.type==='tree'
    // An exposed wedge against the perimeter can pin the skis at its tip.
    const wall=col-sx<0||col-sx>=size||!cells[i-sz*size]
    const full=!cut&&(dense||!exit||split||wall)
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

// Join diagonal forests across the corner, including the open side of
// half tiles. The same convex strip blocks both motion and route queries.
function connectForests(course){
  const {cells,obstacles}=course
  const width=.48,length=cellSize*Math.SQRT1_2+width
  for(const [i,a] of cells.entries()){
    if(!a.forest)continue
    for(const sign of [-1,1]){
      const col=i%size+sign
      if(col<0||col>=size)continue
      const b=cells[i+size+sign]
      if(!b?.forest)continue
      const x=(a.x+b.x)/2,z=(a.z+b.z)/2
      // Diagonal lake channels already have no skiable surface.
      if(opening(course,x,z))continue
      const u=sign*Math.SQRT1_2,v=Math.SQRT1_2
      const join={type:'tree',x,z,r:(length+width)*v,trees:[],planes:[
        [u,v,length],[-u,-v,length],[-v,u,width],[v,-u,width]]}
      obstacles.push(join)
    }
  }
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
export const channel=cellSize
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

function chooseCourse(rand,startIndex,goalIndex,winding,height,target){
  let best
  for(let attempt=0;attempt<12;attempt++){
    const cells=populate(rand,startIndex,goalIndex,winding,height)
    const obstacles=plant(cells,rand,height),cuts=cells.flatMap(c=>c.cuts??[])
    const center=({x,z})=>({x,z})
    const start=center(cells[startIndex]),goal=center(cells[goalIndex])
    const course={cells,start,goal,obstacles,cuts}
    connectForests(course)
    const ratio=shortestLength(course)/dist(start,goal)
    const error=Math.abs(ratio-target)
    if(!best||error<best.error)best={course,error}
    if(rand()<Math.exp(-.5*(error/.075)**2))return course
  }
  return best.course
}

export function reset(seed){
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
  // End the last ramp before the perimeter. A skier who loses all speed
  // against the wall can still push or glide along it to the next exit.
  for(let i=0;i<=size;i++){
    heights[size*(size+1)+i]=heights[(size-1)*(size+1)+i]
    heights[i*(size+1)+size]=heights[i*(size+1)+size-1]
  }
  // Cell centers lie on the northeast-to-southwest terrain diagonal.
  const height=Array.from({length:size*size},(_,i)=>{
    const k=i+Math.floor(i/size)
    return {center:(heights[k+1]+heights[k+size+1])/2,low:heights[k+size+2]}
  })
  // Consecutive seeds alternate route difficulty.
  // Favor a longer detour on one in nine seeds, across both turn counts.
  const target=seed%9===0?1.36:1.23
  const {cells,start,goal,obstacles,cuts}=chooseCourse(rand,startIndex,goalIndex,seed%2!==0,height,target)
  // Keep cosmetic variation independent of the simulator random stream.
  const style=random(seed^0x5bc198)
  for(const cell of cells)if(cell.trees){
    const dominant=Math.floor(style()*3)
    for(const tree of cell.trees){
      tree.model=style()<.57?dominant:Math.floor(style()*3)
      tree.rotation=style()*2*Math.PI
      if(tree.model===2)fitBush(cell,tree)
    }
  }
  // Fill diagonal gaps after fitting the crowns. Only narrow pines
  // belong on these strips, which straddle two tiles.
  const trees=cells.flatMap(c=>c.trees??[])
  for(const join of obstacles)if(join.trees&&!join.forest){
    const {x,z}=join,sign=Math.sign(join.planes[0][0])
    for(const t of [0,-.25,.25,-.5,.5]){
      const px=x+t*sign*cellSize,pz=z+t*cellSize
      if(trees.some(p=>Math.hypot(p.x-px,p.z-pz)<.82)||opening({obstacles,cuts},px,pz))continue
      const tree={type:'tree',x:px,z:pz,scale:t===0?.92:.79,model:1,rotation:style()*2*Math.PI}
      join.trees.push(tree)
      trees.push(tree)
    }
  }
  const s={...start,start,goal,startIndex,goalIndex,cells,cuts,levels,heights,obstacles,y:heights[0],vy:0,heading:Math.atan2(goal.x-start.x,goal.z-start.z),
    wallHits:0,wallSeconds:0,onWall:false,treeHits:0,treeEntries:0,nearTrees:[],contacts:[],extension:0,vx:0,vz:0,kicks:0,tilt:0,rollRate:0,stroke:0,side:-1,push:0,steps:0,done:null,rand:random(seed^12345)}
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

// Check line of sight between candidate waypoints when estimating course length.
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
      if(crossesForest(o,a,x,z,Math.max(treePadding,clearance)))return false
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
    if((dx-t*x)**2+(dz-t*z)**2<(o.r+Math.max(treePadding,pad))**2)return false
  }
  return true
}
