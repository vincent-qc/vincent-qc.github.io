import {height} from '../../little-worlds/fort.mjs'
export const quadLimit=12.5
export const basinRadius=1.57
// Each garden has two sides. All footprints stay outside the central walks.
export function quadLayout(w,random,longer=false){
  w.limit=quadLimit
  const rampCell=Math.floor(random()*4)
  const wing=rampCell===0?1:rampCell===2?-1:random()<.5?-1:1
  const center={x:wing*4.86,z:-4.87}
  w.actors.forEach((a,i)=>{
    a.x=i===2?0:center.x+(i?1.32:-1.32)
    a.z=i===2?0:center.z
  })
  w.stones=[]
  const arm=3.8,fullHedge=longer?4.45:4.1
  let cell=0
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const horizontal={x:sx*(8-arm/2),z:sz*7.55,yaw:0}
    const vertical={x:sx*8,z:sz*(7.55-arm/2),yaw:Math.PI/2}
    const wall=pose=>w.stones.push({...pose,fixed:true,width:arm,depth:.95})
    const hedge=(pose,width)=>w.pieces.push({...pose,lightweight:true,width,w:width,
      depth:.95,d:.95,angle:0,lock:null,held:null,stair:false})
    if(cell++===rampCell){
      w.ramps=[{x:sx*5.45,z:sz*5.25,w:height,d:height,width:height,depth:height,
        yaw:sz>0?0:Math.PI,angle:0,stair:true,wedge:true,held:null,lock:null}]
      hedge(vertical,fullHedge)
      continue
    }
    const kind=Math.floor(random()*3)
    if(kind===0){
      wall(horizontal)
      wall(vertical)
    }else if(kind===1){
      // Two movable rows framing the same patch of lawn.
      for(const z of [3.02,7.55]){
        hedge({x:sx*5.45,z:sz*z,yaw:0},fullHedge)
      }
    }else{
      const along=random()<.5
      wall(along?horizontal:vertical)
      hedge(along?{...vertical,z:sz*4.92}:{...horizontal,x:sx*5.37},(longer?3.1:2.55)+random()*.55)
    }
  }
  return {w,center}
}
