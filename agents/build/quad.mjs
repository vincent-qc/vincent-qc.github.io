// The walks and stonework stay fixed. Only the garden beds vary by round.
export const quad={x:8,z:7.55,arm:3.8,basin:1.57}
export function quadLayout(w,random){
  const {x,z,arm,basin}=quad
  const wing=random()<.5?-1:1
  const center={x:wing*4.86,z:-4.87}
  w.actors.forEach((a,i)=>{
    a.x=i===2?0:center.x+(i?1.32:-1.32)
    a.z=i===2?9.3:center.z
  })
  const slots=[]
  w.stones=[]
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const wall={fixed:true,width:arm,depth:.95}
    w.stones.push({...wall,x:sx*(x-arm/2),z:sz*z,yaw:0},
      {...wall,x:sx*x,z:sz*(z-arm/2),yaw:Math.PI/2})
    slots.push({x:sx*5.12,z:sz*1.98,yaw:0},{x:sx*1.81,z:sz*5.12,yaw:Math.PI/2})
  }
  w.stones.push({fixed:true,x:0,z:0,yaw:0,width:2*basin,depth:2*basin,radius:basin})
  // Leave one entrance open beside the hiders and scatter the other four hedges.
  const home=slots.splice(wing<0?0:4,2)
  home.splice(Math.floor(random()*2),1)
  while(home.length<5)home.push(...slots.splice(Math.floor(random()*slots.length),1))
  for(const p of home){
    const width=3.42+random()*.85
    w.pieces.push({...p,lightweight:true,width,w:width,depth:.8,d:.8,angle:0,lock:null,held:null,stair:false})
  }
  return {w,center}
}
