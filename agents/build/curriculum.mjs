import {rng} from '../game.mjs'

// Rearrange the initial state only. All carries, releases and locks remain
// physical actions chosen by the same policy as on the final Quad.
export function lesson(w,center,seed,stage){
  if(!stage||stage===7)return
  const random=rng(Math.imul(seed,7219))
  if(stage<=4){
    w.ramps=[]
    w.stones=[]
    const sign=Math.sign(center.x)
    center.x=6.7*sign
    center.z=-4.75
    w.actors.slice(0,2).forEach((a,i)=>Object.assign(a,{x:center.x+(i?1.24:-1.24),z:center.z}))
    const first=Math.floor(random()*4),count=[0,1,1,2,4][stage]
    w.pieces=Array.from({length:4},(_,i)=>{
      const vertical=i%2===1
      const loose=(i-first+4)%4<count
      const side=i<2?1:-1
      const offset=stage===1 ? .12+.25*random() : .65+random()*(stage===4?1.2:.6)
      const shift=loose?Math.min(offset,i===2 ? .78 : 2):0
      const yaw=(vertical?Math.PI/2:0)+(loose&&stage>1?(random()-.5)*.16:0)
      const width=vertical?4.9:5.25
      return {x:center.x+(vertical?side*(3+shift):0),z:center.z+(vertical?0:side*(2.6+shift)),
        w:width,width,depth:.95,d:.95,angle:0,yaw,lightweight:true,held:null,lock:loose?null:'blue',stair:false}
    })
    return
  }
  // Convert one arm of every stone corner into movable cover.
  const used=new Set()
  w.stones=w.stones.filter(p=>{
    const key=2*Number(p.x>0)+Number(p.z>0)
    if(!used.has(key)){used.add(key);return true}
    w.pieces.push({x:p.x,z:p.z+(p.z>0?-.65:.65),yaw:p.yaw,width:p.width,w:p.width,
      depth:p.depth,d:p.depth,angle:0,lock:null,held:null,lightweight:true,stair:false})
    return false
  })
  if(stage===5)w.ramps=[]
}
