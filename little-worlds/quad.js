import * as T from 'three'
import {group,box} from './models'
import {batch} from './batch'
import {quad} from '../agents/build/quad.mjs'

export function walks(ctx){
  ctx.save()
  ctx.scale(24/23.67,24/23.67)
  const disc=(r,color)=>{
    ctx.fillStyle=color
    ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fill()
  }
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
  disc(3.16,'#aab775');disc(3.04,'#c7ab87')
  for(let i=0;i<28;i++){
    ctx.rotate(Math.PI/14)
    for(const [r,width] of [[2.87,.29],[2.48,.43],[1.98,.505]]){
      ctx.strokeStyle=tiles[(i+Math.floor(10*r))%4]
      ctx.lineWidth=width
      ctx.beginPath();ctx.arc(0,0,r,0,Math.PI/14-.012);ctx.stroke()
    }
  }
  ctx.restore()
}

export function courtyard(parent){
  const base=group(parent)
  function drum(r,y,h,c,n=32){
    const m=new T.Mesh(new T.CylinderGeometry(r,r,h,n),new T.MeshStandardMaterial({color:c}))
    m.position.y=y
    base.add(m)
  }
  drum(quad.basin,.12,.24,'#c89d73')
  drum(1.48,.4,.38,'#e2bf8a')
  drum(1.34,.604,.052,'#55c4c4')
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10
    const cap=box(base,i%3?'#ffe0ae':'#f4cd98',1.45*Math.sin(a),.635,1.45*Math.cos(a),.44,.2,.28,.048)
    cap.rotation.y=a
  }
  drum(.43,.71,.16,'#b98b65',12)
  drum(.26,.9,.28,'#f2c483',12)
  drum(.47,1.08,.13,'#ffe1af',16)
  drum(.41,1.16,.047,'#64d7d4',16)
  for(const sx of [-1,1])for(const sz of [-1,1]){
    for(const [x,z] of [[quad.x,quad.z],[quad.x-quad.arm,quad.z],[quad.x,quad.z-quad.arm]]){
      const pillar=group(base,sx*x,0,sz*z)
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
    }
  }
  batch(base)
  const spray=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshStandardMaterial({color:'#a1f7f5'}),32)
  const drop=new T.Object3D()
  const ripple=new T.Mesh(new T.RingGeometry(.965,1,48),new T.MeshBasicMaterial({color:'#d1ffff',transparent:true}))
  ripple.rotation.x=-Math.PI/2
  ripple.position.y=.636
  parent.add(spray,ripple)
  return time=>{
    for(let i=0;i<32;i++){
      const t=(time*1.24+(i%4)/4)%1,a=Math.floor(i/4)*Math.PI/4,r=.08+t*.89
      drop.position.set(Math.sin(a)*r,1.18+1.89*t-2.44*t*t,Math.cos(a)*r)
      drop.scale.set(.051,.073,.051)
      drop.updateMatrix()
      spray.setMatrixAt(i,drop.matrix)
    }
    spray.instanceMatrix.needsUpdate=true
    const t=time*1.24%1
    ripple.scale.setScalar(.88+.42*t)
    ripple.material.opacity=.8*(1-t)
  }
}
