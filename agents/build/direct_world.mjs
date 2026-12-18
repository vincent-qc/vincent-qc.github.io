import {lesson} from './curriculum.mjs'
import {visible} from '../recurrent/env.mjs'
import {layout,flood} from './arena.mjs'
import {physics,local} from '../../little-worlds/physics.mjs'
import {search} from './search.mjs'
import {steering} from './steering.mjs'
import {scan} from './lidar.mjs'

// Benchmark a stationary pair behind a single slit. Only this benchmark
// gets a constructed fort. Training always starts on a fresh Quad.
function slit(w,n){
  delete w.fountain
  w.ramps=[];w.stones=[];w.pieces=[]
  const half=.12+.09*(n%4),offset=(Math.floor(n/4)%5-2)*.55
  const theta=Math.floor(n/20)*Math.PI/2,c=Math.cos(theta),s=Math.sin(theta)
  const pos=(x,z)=>({x:c*x+s*z,z:c*z-s*x})
  const add=(x,z,width,yaw=0)=>w.pieces.push({...pos(x,z),w:width,d:.95,angle:0,width,depth:.95,yaw:theta+yaw,lock:'blue',lightweight:true,held:null})
  add(0,-3,7)
  for(const sign of [-1,1]){
    add(3*sign,0,6,Math.PI/2)
    add((offset+sign*(3.5+half))/2,3,3.5-half-sign*offset)
    Object.assign(w.actors[sign<0?0:1],pos(1.24*sign,0))
  }
  Object.assign(w.actors[2],pos(n%2?6:-6,5),{heading:theta+Math.PI})
}

// Always update both memories, even if the first seeker has a sighting.
export function teamSight(hunts){
  let visible=false
  for(const h of hunts)if(h.detect(true))visible=true
  return visible
}

export function hiddenAtHome(w,center,seen){
  if(seen)return false
  return w.actors.slice(0,2).every(a=>a.x*center.x>0&&a.z*center.z>0)
}

export function game(seed,benchmark,duo=false,pressure=false,trio=false,asymmetric=trio,stage=0,moveScale=stage ? 1.25 : 1){
  const sees=(a,b)=>visible(w,a,b,asymmetric?6:8.5)
  const prep=pressure?250:150,end=prep+300
  const {w,center}=layout(seed,11)
  lesson(w,center,seed,stage)
  if(benchmark)slit(w,seed)
  if(duo){
    w.actors[2].x=-1.75
    w.actors.push({...w.actors[2],id:3,x:1.75})
  }
  if(trio){
    w.actors[2].x=-2.8
    w.actors[3].x=2.8
    w.actors.push({...w.actors[2],id:4,x:0})
  }
  const engine=physics(w,pressure?1.15:1,moveScale),seek=w.actors[2]
  if(w.pieces.some(p=>!(p.width>0&&p.depth>0)))throw Error("Missing physics dimensions")
  const motor=(a,p,v)=>{
    const x=p.x-a.x,z=p.z-a.z,k=Math.min(9,v/(Math.hypot(x,z)||1))
    return {x:x*k,z:z*k}
  }
  // Give each planner its own route origin while sharing all physical bodies.
  const maps=w.actors.slice(2).map(a=>({...w,actors:[w.actors[0],w.actors[1],a]}))
  const hunts=maps.map(map=>search(map,engine,motor,steering(map,center),asymmetric?10.5:8.5))
  const hunt=hunts[0]
  let modes=[-1,-1]
  function masks(){
    return pressure?w.actors.slice(0,2).map(a=>+(duo&&sees(a,w.actors[3]))):[]
  }
  function channel(){
    if(!duo)return []
    const pair=(a,b)=>Math.min(1,Math.hypot(a.x-b.x,a.z-b.z)/7)*
      (.75-.25*Math.cos(a.heading-b.heading))
    const peer=w.actors[3],third=w.actors[4]
    let coverage=pair(seek,peer)
    if(trio)coverage=(coverage+pair(seek,third)+pair(peer,third))/3
    return [...hunts[1].observe(),modes[0],modes[1],coverage]
  }
  function thirdChannel(){
    if(!trio)return []
    return [...hunts[2].observe(),modes[2]??-1,
      ...w.actors.slice(0,2).map(a=>+sees(a,w.actors[4]))]
  }
  let t=benchmark?prep:0,previous=[[0,0,0,0],[0,0,0,0]]
  const objects=[...w.pieces,...w.stones,...w.ramps]
  function observe(i){
    const a=w.actors[i],b=w.actors[1-i],p=engine.nearest(a)
    const rel=q=>[(q.x-a.x)/10,(q.z-a.z)/10]
    const row=[a.x/10,a.z/10,...rel(b),...(pressure&&!sees(a,seek)?[0,0]:rel(seek)),a.y/2,t/end,+(t>=prep),
      +!!a.held,+!!b.held,+!!w.fountain,...previous[1-i],...engine.legal(a).map(Number)]
    for(const q of objects){
      row.push(...rel(q),Math.sin(q.yaw),Math.cos(q.yaw),q.width/5,
        q.fixed?1:q.wedge?-1:+!!q.lock,+(q===p),q.held===a?1:q.held?-1:0)
    }
    while(row.length<117)row.push(0)
    const rays=scan(w,a,center).row
    for(let j=0;j<512;j+=32)row.push(rays[j],rays[j+3])
    return row
  }
  function joins(){
    let value=0
    for(const p of w.pieces)if(p.lock)for(const sign of [-1,1]){
      const d=sign*p.width/2,tip={x:p.x+d*Math.cos(p.yaw),z:p.z-d*Math.sin(p.yaw)}
      let gap=1
      for(const q of objects)if(q!==p&&(q.fixed||q.lock))gap=Math.min(gap,local(q,tip).gap)
      value+=1-gap
    }
    return value
  }
  let inputs={}
  function control(actions,mode){
    let grabs=0
    inputs={}
    if(actions){
      for(let k=0;k<2;k++){
        const i=(t/5+k)%2,a=w.actors[i],[x,z,angular,op]=actions[i]
        if(engine.legal(a)[op]){
          if(op===1)grabs+=+(engine.action(a,'grab')==='Holding')
          if(op===2)engine.release(a,undefined,false)
          if(op===3||op===4)engine.action(a,'lock')
        }
        inputs[i]={x:4.6*x,z:4.6*z,angular}
      }
      previous=actions
    }
    if(mode!=null){
      modes=Array.isArray(mode)?mode:[mode,-1]
      hunts.forEach((h,i)=>h.choose(modes[i]))
    }
    return grabs
  }
  const sim={w,prep,end,get t(){return t},visible:false,control,step(){
    if(t>=prep)hunts.forEach((h,i)=>{inputs[2+i]=h.move(t,()=>flood(maps[i]))})
    engine.step(.1,inputs)
    sim.visible=t>=prep&&teamSight(hunts)
    t++
  }}
  function run(actions,mode,territory=false){
    sim.homeHidden=0
    let seen=0
    const before=joins(),grabs=control(actions,mode)
    for(let j=0;j<(benchmark?10:5);j++){
      sim.step()
      seen+=+sim.visible
      if(territory&&t>prep&&hiddenAtHome(w,center,sim.visible))sim.homeHidden++
    }
    return [seen,grabs,joins()-before,+(t===prep&&maps.every(map=>flood(map,.2).closed)),...hunt.observe(),
      ...(!benchmark&&t<end?[...observe(0),...observe(1)]:duo?Array(298).fill(0):[]),...channel(),...masks(),...thirdChannel()]
  }
  return {sim,run,initial:()=>[0,0,0,0,...hunt.observe(),...(!benchmark?[...observe(0),...observe(1)]:[]),...channel(),...masks(),...thirdChannel()]}
}
