import * as T from 'three'
import {group,box} from './models'
import {batch} from './batch'

export function walks(ctx){
  ctx.save()
  ctx.scale(24/23.67,24/23.67)
  const tiles=['#ecdaba','#f2e0c0','#e4d2b2','#efdbbc']
  for(let side=0;side<4;side++){
    ctx.rotate(Math.PI/2)
    ctx.fillStyle='#a6b573';ctx.fillRect(-1.31,0,2.62,11.1)
    ctx.fillStyle='#c9ad87';ctx.fillRect(-1.2,0,2.4,11.1)
    for(let i=0;i<15;i++){
      for(const x of [-1.18,1.02]){
        ctx.fillStyle='#e0c49d';ctx.fillRect(x,i*.75,.16,.72)
      }
      for(let j=0;j<3;j++){
        ctx.fillStyle=tiles[(i*7+j*3+side)%4]
        ctx.fillRect(-.99+j*.67,i*.75,.64,.726)
      }
    }
  }
  // Continue the paver grid through the unobstructed crossing.
  ctx.fillStyle='#c9ad87'
  ctx.fillRect(-1.21,-1.21,2.42,2.42)
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    ctx.fillStyle=tiles[(Math.abs(i)+Math.abs(j))%4]
    ctx.fillRect(i*.48-.225,j*.48-.225,.45,.45)
  }
  ctx.restore()
}

export function courtyard(parent){
  // Up to three unique pillars per corner, shared by adjoining arms.
  const pillar=group(parent)
  box(pillar,'#d8ae80',0,.94,0,1.03,1.88,1.03,.052)
  box(pillar,'#f7d9a7',0,1.9,0,1.16,.19,1.16,.055)
  box(pillar,'#ffe3b9',0,2.04,0,.91,.12,.91,.045)
  for(let j=0;j<6;j++){
    const a=j*2.4
    const leaf=new T.Mesh(new T.IcosahedronGeometry(.21,0),new T.MeshStandardMaterial({color:j%2?'#65964e':'#8fb958'}))
    leaf.position.set(.68*Math.cos(a),.14,.68*Math.sin(a))
    leaf.scale.y=1+j*.14
    pillar.add(leaf)
    if(j%2)box(pillar,j===3?'#fff3cf':'#ffbb59',leaf.position.x,.35+j*.023,leaf.position.z,.16,.14,.16,.055)
  }
  batch(pillar)
  const posts=[pillar]
  while(posts.length<12){
    const copy=pillar.clone()
    parent.add(copy)
    posts.push(copy)
  }
  return walls=>{
    const ends=new Map()
    for(const w of walls)for(const sign of [-1,1]){
      const x=w.x+sign*Math.cos(w.yaw)*w.width/2
      const z=w.z-sign*Math.sin(w.yaw)*w.width/2
      ends.set(x.toFixed(3)+','+z.toFixed(3),[x,z])
    }
    let i=0
    for(const [x,z] of ends.values())posts[i++].position.set(x,0,z)
    posts.forEach((post,j)=>{post.visible=j<i})
  }
}
