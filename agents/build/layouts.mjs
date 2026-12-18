// Positions and long axes are drawn in world coordinates or in a rotated
// local frame. The shared placement pass rejects conflicts with the island.
export const layouts={5:'Ring',6:'Scattered',7:'Parallel rows',8:'Hall frontage',9:'Clusters',10:'Cross lanes',11:'The Quad'}
export function candidate(stage,i,range,center,rot){
  const sign=i%2?1:-1
  let u,v,angle,width=range(3.6,7.8)
  if(stage===7){
    u=sign*range(3.5,8.8)
    v=(Math.floor(i/2)-1)*5+range(-1.6,1.6)
    angle=Math.PI/2+range(-.5,.5)
    width=range(3.4,5.6)
  }else if(stage===8){
    // Build with the hall to the north. No wall is pre-locked.
    return {x:range(-9,9),z:range(-7.5,4),yaw:range(-Math.PI,Math.PI),width}
  }else if(stage===9){
    u=sign*range(2,8.5)
    v=sign*range(1,7.8)+range(-2.4,2.4)
    angle=range(-Math.PI,Math.PI)
  }else if(stage===10){
    u=range(-8,8)
    v=range(-8,8)
    angle=(i%2)*Math.PI/2+range(-.24,.24)
  }else throw Error('Unknown layout')
  const c=Math.cos(rot),s=Math.sin(rot)
  return {x:center.x+u*c+v*s,z:center.z-u*s+v*c,yaw:rot+angle,width}
}
