import {limitX,limitZ,spread} from './dimensions'
import {dragon} from './bots'

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// Clip a segment against both local axes of each obstacle. Inflate for walking.
function blocked(a,b,boxes,pad=0){
  for(const box of boxes){
    let lo=0,hi=1
    for(let i=0;i<2;i++){
      const [x,z]=box.axis[i], half=box.half[i]+pad
      const origin=(a.x-box.x)*x+(a.z-box.z)*z
      const delta=(b.x-a.x)*x+(b.z-a.z)*z
      if(Math.abs(delta)<1e-7){
        if(Math.abs(origin)>half){hi=-1;break}
      }else{
        const t1=(-half-origin)/delta,t2=(half-origin)/delta
        lo=Math.max(lo,Math.min(t1,t2))
        hi=Math.min(hi,Math.max(t1,t2))
        if(lo>hi)break
      }
    }
    if(lo<=hi)return true
  }
  return false
}
const clearance=.47
function graph(boxes){
  const grid=new Map()
  const nx=Math.floor(limitX/.5),nz=Math.floor(limitZ/.5)
  for(let i=-nx;i<=nx;i++)for(let j=-nz;j<=nz;j++){
    const p={x:i*.5,z:j*.5,edges:[]}
    if(blocked(p,p,boxes,clearance))continue
    const id=i*100+j
    grid.set(id,p)
    for(const offset of [1,99,100,101]){
      const n=grid.get(id-offset)
      if(n&&!blocked(n,p,boxes,clearance)){n.edges.push(p);p.edges.push(n)}
    }
  }
  return [...grid.values()]
}
function route(a,target,nodes,boxes){
  if(!blocked(a,target,boxes,clearance))return [target]
  const first=nodes.reduce((n,p)=>dist(p,a)<dist(n,a)?p:n)
  const queue=[first], prev=new Map([[first,null]])
  let best=first
  for(const p of queue){
    if(dist(p,target)<dist(best,target))best=p
    if(best===target)break
    for(const n of p.edges)if(!prev.has(n)){prev.set(n,p);queue.push(n)}
  }
  const path=[]
  for(let p=best;p;p=prev.get(p)){
    path.push(p)
    if(!blocked(a,p,boxes,clearance))break
  }
  return path.reverse()
}
const spawns=[[-2.32,2], [2.27,1.88],[-1.5,4.8],[2.14,4.7]]
export function game(parent,shade,template,getBoxes){
  const bots=spawns.map((_,i)=>dragon(parent,i,shade,template))
  const hiders=bots.slice(0,2), seekers=bots.slice(2)
  const status=document.querySelector('#round')
  let t=0, clock=0, nextPlan=0, winner='', boxes, nodes
  function refresh(){
    boxes=getBoxes()
    nodes=graph(boxes)
    nextPlan=0
    for(const a of bots)a.goal=null
  }
  function reset(){
    refresh()
    clock=0
    winner=''
    bots.forEach((a,i)=>{
      let [x,z]=spawns[i].map(v=>v*spread)
      // Objects stay where the visitor put them between rounds.
      const free=p=>bots.slice(0,i).every(b=>dist(b,p)>1.18)
      if(blocked({x,z},{x,z},boxes,.58)||!free({x,z})){
        const origin={x,z}
        const candidates=nodes.filter(free)
        const spawn=candidates.reduce((best,p)=>dist(origin,p)<dist(origin,best)?p:best)
        x=spawn.x
        z=spawn.z
      }
      Object.assign(a,{x,z,heading:.24,path:[],caught:false,goal:null})
      a.root.position.set(x,0,z)
      a.root.rotation.y=.24
    })
  }
  function plan(a){
    if(a.caught||clock<1.7||(a.seeker&&clock<5)){a.path=[];return}
    const rivals=a.seeker?hiders:seekers
    const visible=rivals.filter(b=>!b.caught&&!blocked(a,b,boxes)).sort((b,c)=>dist(a,b)-dist(a,c))
    if(a.seeker){
      if(visible.length)a.goal={x:visible[0].x,z:visible[0].z}
      else if(!a.goal||!a.path.length||dist(a,a.goal)<.5)a.goal=nodes[Math.floor(Math.random()*nodes.length)]
    }else{
      // Favor nearby cover away from the other hider. Move again if discovered.
      if(!visible.length&&seekers.every(b=>dist(a,b)>2.3)){a.path=[];return}
      let score=-Infinity
      for(let i=0;i<65;i++){
        const p=nodes[Math.floor(Math.random()*nodes.length)]
        const value=seekers.reduce((v,b)=>v+(blocked(b,p,boxes)?5:0)+Math.min(dist(b,p),5),0)
          -dist(a,p)*.8+Math.min(3,dist(p,hiders[1-a.index]))-Math.abs(p.z)*.45
        if(value>score){a.goal=p;score=value}
      }
    }
    a.path=route(a,a.goal,nodes,boxes)
  }
  function tick(dt){
    t+=dt
    clock+=dt
    if(winner&&clock>2.4)reset()
    if(!winner&&clock>=nextPlan){
      bots.forEach(plan)
      nextPlan=clock+.42
    }
    for(const a of bots){
      const target=a.path[0]
      let speed=0
      if(!winner&&!a.caught&&target){
        const d=dist(a,target), dx=target.x-a.x,dz=target.z-a.z
        speed=a.seeker?2.65:1.92
        const k=Math.min(1,speed*dt/Math.max(d,.0001))
        const point={x:a.x+k*dx,z:a.z+k*dz}
        if(!blocked(a,point,boxes,clearance)){
          a.x=point.x;a.z=point.z
          if(d>.02)a.heading=Math.atan2(dx,dz)
        }else{a.path=[];speed=0}
        if(k===1)a.path.shift()
      }else a.heading=.24+(a.index%2 ? -.88 : .88)
      // Keep neighboring dragons apart while respecting the obstacle footprints.
      for(const b of bots){
        const d=dist(a,b)
        if(a===b||d>=1.04)continue
        const push=Math.min(dt*3,(1.04-d)*.5)
        const point={x:a.x+push*(d?(a.x-b.x)/d:1),z:a.z+push*(d?(a.z-b.z)/d:0)}
        if(Math.abs(point.x)<=limitX&&Math.abs(point.z)<=limitZ&&!blocked(a,point,boxes,clearance)){
          a.x=point.x
          a.z=point.z
        }
      }
      a.root.position.set(a.x,0,a.z)
      a.pose(t,dt,speed,winner===(a.seeker?'Seekers':'Hiders'),a.seeker&&!winner&&clock>1.7&&clock<5,
        !a.seeker&&!a.caught&&!winner&&clock>1.7&&!target)
    }
    if(!winner&&clock>=5){
      for(const a of hiders)if(seekers.some(b=>dist(a,b)<1.13&&!blocked(a,b,boxes)))a.caught=true
      if(hiders.every(a=>a.caught)||clock>=25){
        winner=hiders.every(a=>a.caught)?'Seekers':'Hiders'
        clock=0
      }
    }
    const text=winner?winner+' win!':clock<5?'Hide · '+Math.ceil(5-clock):'Seek · '+Math.ceil(25-clock)
    if(status.textContent!==text)status.textContent=text
  }
  reset()
  return {tick,reset,refresh,occupied:b=>bots.some(a=>blocked(a,a,[b],clearance))}
}
