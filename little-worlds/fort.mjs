// World units, +Z south. All actions, including the replay, use this simulation.
export const height=1.8, steps=6, radius=.46, limit=11
export const north=[
  {x:0,z:-10.2,w:9,d:2.6},
  {x:0,z:-8.57,w:3.5,d:2.14}
]
const start=[[-2,-1.9],[2,-1.9],[-7,9.55],[7,9.55]]
export function create(){
  const pieces=[]
  function add(x,z,w,d,stair=false){
    pieces.push({x,z,w,d,stair,angle:0,lock:null,held:null})
  }
  add(0,-6,8.8,.8)
  for(const side of [-1,1])add(side*7,-2.5,.8,6.2)
  for(const side of [-1,1])add(side*2.2,4.3,4.4,.8)
  for(const side of [-1,1])add(side*7,7,2.6,3.6,true)
  const actors=start.map(([x,z],id)=>({x,z,id,team:id<2?'blue':'orange',y:0,vy:0,heading:id<2?0:Math.PI,held:null,speed:0}))
  return {pieces,actors}
}
function gap(p,x,z){
  return Math.hypot(Math.max(0,Math.abs(x-p.x)-p.w/2),Math.max(0,Math.abs(z-p.z)-p.d/2))
}
function overlap(a,b){
  return Math.abs(a.x-b.x)<(a.w+b.w)/2-1e-6 && Math.abs(a.z-b.z)<(a.d+b.d)/2-1e-6
}
export function level(p,x,z){
  if(!p.stair)return height
  const along=[p.z-z,p.x-x,z-p.z,x-p.x][p.angle]
  return height*Math.max(1,Math.min(steps,Math.ceil((along/3.6+.5)*steps)))/steps
}
export function nearby(world,a){
  return a.held||world.pieces.filter(p=>gap(p,a.x,a.z)<=1.24).sort((p,q)=>gap(p,a.x,a.z)-gap(q,a.x,a.z))[0]
}
function drop(a){
  if(a.held)a.held.held=null
  a.held=null
}
function valid(world,p,a){
  return Math.abs(p.x)+p.w/2<=limit && Math.abs(p.z)+p.d/2<=limit &&
    !north.some(b=>overlap(p,b))&&!world.pieces.some(b=>p!==b&&overlap(p,b))&&
    !world.actors.some(b=>b!==a&&gap(p,b.x,b.z)<(world.clearance??radius))
}
export function act(world,a,key,p=nearby(world,a)){
  if(key==='grab'&&a.held){drop(a);return 'Released'}
  if(!p||gap(p,a.x,a.z)>1.24)return 'Get closer to a hedge or stairs'
  if(p.lock&&p.lock!==a.team)return 'Locked by the other team'
  if(p.held&&p.held!==a)return 'Already held'
  if(key==='lock'){
    if(a.held===p)drop(a)
    p.lock=p.lock?null:a.team
    return p.lock?'Locked':'Unlocked'
  }
  if(p.lock)return 'Unlock first'
  if(!valid(world,p,a)||gap(p,a.x,a.z)<radius)return 'Piece is occupied'
  if(key==='rotate'){
    ;[p.w,p.d]=[p.d,p.w]
    if(!valid(world,p,a)||gap(p,a.x,a.z)<radius||gap(p,a.x,a.z)>1.24){
      ;[p.w,p.d]=[p.d,p.w]
      return 'No room to turn'
    }
    p.angle=(p.angle+1)%4
    return 'Turned'
  }
  a.held=p
  p.held=a
  return 'Holding'
}
function floor(world,x,z){
  let h=0
  for(const p of world.pieces)if(gap(p,x,z)<1e-6)h=Math.max(h,level(p,x,z))
  return h
}
export function move(world,a,dx,dz,dt){
  const x0=a.x,z0=a.z,margin=world.clearance??radius
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.08))
  for(let i=0;i<n;i++)for(const axis of ['x','z']){
    const delta=(axis==='x'?dx:dz)/n
    if(!delta)continue
    const x=a.x+(axis==='x'?delta:0),z=a.z+(axis==='z'?delta:0)
    if(Math.max(Math.abs(x),Math.abs(z))+margin>limit||north.some(p=>gap(p,x,z)<margin))continue
    if(world.actors.some(b=>b!==a&&Math.hypot(x-b.x,z-b.z)<radius*2&&Math.abs(a.y-b.y)<1))continue
    const h=floor(world,x,z)
    if(h>a.y+height/steps+.001)continue
    // A falling dragon can still overlap the lip it stepped off. Permit
    // separation from that face, but never allow it to walk back through.
    if(world.pieces.some(p=>p!==a.held&&gap(p,x,z)<(p.stair?radius:margin)&&
      gap(p,x,z)<=gap(p,a.x,a.z)&&level(p,x,z)>Math.max(h,a.y)+height/steps+.001))continue
    if(a.held){
      const p=a.held,old=p[axis]
      p[axis]+=delta
      if(!valid(world,p,a)||h!==0||a.y>0){p[axis]=old;continue}
    }
    a.x=x;a.z=z
  }
  const h=floor(world,a.x,a.z)
  a.vy-=15*dt
  a.y+=a.vy*dt
  if(a.y<=h){a.y=h;a.vy=0}
  a.speed=dt?Math.hypot(a.x-x0,a.z-z0)/dt:0
  if(a.speed>.001)a.heading=Math.atan2(a.x-x0,a.z-z0)
  if(a.held)a.heading=Math.atan2(a.held.x-a.x,a.held.z-a.z)
}

// Keyframes are destinations, never teleports. The controller travels through
// the same collision checks as manual input and must be in reach to grab.
const tracks=[
  [[0,-2,-1.9],[1.8,-5.85,-2.5,'grab',1],[3.7,-2.85,-2.5,'lock',1],
   [5,-1.3,-4.88,'lock',0],[8.2,-2.2,3.15,'grab',3],[10.3,-2.2,-.15,'lock',3],
   [12.3,-1.35,-3.5],[21,-1.35,-3.5],[22.2,-2.55,-4.57]],
  [[0,2,-1.9],[1.8,5.85,-2.5,'grab',2],[3.7,2.85,-2.5,'lock',2],
   [5,2.85,-2.5],[8.2,2.2,3.15,'grab',4],[10.3,2.2,-.15,'lock',4],
   [12.3,1.45,-3.65],[21,1.45,-3.65],[22.2,2.55,-4.57]],
  ...[-1,1].map((s,i)=>[[0,s*7,9.55],[12.5,s*7,9.55,'grab',5+i],
    [15.2,s*2.2,9.55],[17.5,s*2.2,5.75,'lock',5+i],
    [20.4,s*2.2,1],[21.5,s*2.2,-.68],[23.2,s*2.24,-3.52]])
]
export const beats=[[0,'Building the fort'],[5,'Closing the entrance'],[10.3,'Fort locked'],[12.5,'Moving the stairs'],[17.5,'Climbing'],[20.9,'Breaching the fort'],[23.2,'Fort breached!']]
export function script(world,time,dt){
  tracks.forEach((track,id)=>{
    const a=world.actors[id]
    const i=a.key??1
    const frame=track[i]
    if(!frame){move(world,a,0,0,dt);return}
    const [end,x,z,action,piece]=frame
    const [begin,sx,sz]=track[i-1]
    const u=Math.min(1,Math.max(0,(time-begin)/(end-begin)))
    const f=u*u*(3-2*u)
    move(world,a,sx+(x-sx)*f-a.x,sz+(z-sz)*f-a.z,dt)
    if(time>=end){
      if(action)act(world,a,action,world.pieces[piece])
      a.key=i+1
    }
  })
}
