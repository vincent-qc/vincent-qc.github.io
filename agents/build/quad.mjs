import {height} from '../../little-worlds/fort.mjs'
// Each garden has two sides. All footprints stay outside the central walks.
export function quadLayout(w,random){
  const wing=random()<.5?-1:1
  const center={x:wing*4.86,z:-4.87}
  w.actors.forEach((a,i)=>{
    a.x=i===2?0:center.x+(i?1.32:-1.32)
    a.z=i===2?9.3:center.z
  })
  w.stones=[]
  const arm=3.8
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const horizontal={x:sx*(8-arm/2),z:sz*7.55,yaw:0}
    const vertical={x:sx*8,z:sz*(7.55-arm/2),yaw:Math.PI/2}
    const wall=pose=>w.stones.push({...pose,fixed:true,width:arm,depth:.95})
    const hedge=(pose,width)=>w.pieces.push({...pose,lightweight:true,width,w:width,
      depth:.95,d:.95,angle:0,lock:null,held:null,stair:false})
    const kind=Math.floor(random()*3)
    if(kind===0){
      wall(horizontal)
      wall(vertical)
    }else if(kind===1){
      // Two movable rows framing the same patch of lawn.
      for(const z of [3.02,7.55]){
        hedge({x:sx*5.45,z:sz*z,yaw:0},arm)
      }
    }else{
      const along=random()<.5
      wall(along?horizontal:vertical)
      hedge(along?{...vertical,z:sz*4.92}:{...horizontal,x:sx*5.37},2.25+random()*.55)
    }
  }
  // The southern row always has a horizontal wall or hedge in either garden.
  const row=[...w.stones,...w.pieces].filter(p=>p.z===7.55)
  const landing=row.find(p=>p.fixed)??row.find(p=>Math.sign(p.x)===wing)
  const z=landing.z+(landing.depth+height)/2
  w.ramps=[{x:landing.x,z,w:height,d:height,width:height,depth:height,yaw:0,angle:0,
    stair:true,wedge:true,held:null,lock:null}]
  return {w,center}
}
