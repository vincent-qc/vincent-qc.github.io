import * as T from 'three'
import {north,limit,height} from './fort.mjs'

const segments=240, halfArc=Math.PI/3, range=8.5

// Intersect horizontal rays in each wall's local coordinates. Scripted
// pieces already swap w/d on rotation, physics pieces carry an explicit yaw.
function blocker(p,origin){
  const c=Math.cos(p.yaw??0),s=Math.sin(p.yaw??0)
  const x=p.x-origin.x,z=p.z-origin.z
  const u=c*x-s*z,v=s*x+c*z,w=(p.width??p.w)/2,d=(p.depth??p.d)/2
  return (dx,dz)=>{
    const a=c*dx-s*dz||1e-10,b=s*dx+c*dz||1e-10
    const ru=Math.abs(w/a),rv=Math.abs(d/b)
    const enter=Math.max(0,u/a-ru,v/b-rv)
    return enter<Math.min(u/a+ru,v/b+rv)?enter:Infinity
  }
}

export function vision(parent,dragons,camera,canvas,invalidate){
  const geometry=new T.BufferGeometry()
  const positions=new T.BufferAttribute(new Float32Array((segments+2)*3),3)
  geometry.setAttribute('position',positions.setUsage(T.DynamicDrawUsage))
  const indices=[]
  for(let i=1;i<=segments;i++)indices.push(0,i,i+1)
  geometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({transparent:true,opacity:.32,depthWrite:false})
  const fan=new T.Mesh(geometry,material)
  fan.visible=false
  fan.frustumCulled=false
  parent.add(fan)

  let selected,start
  const picker=new T.Raycaster()
  function down(e){
    start=e.isPrimary&&e.button===0?e:null
  }
  function up(e){
    const first=start
    start=null
    if(!first||first.pointerId!==e.pointerId||Math.hypot(first.clientX-e.clientX,first.clientY-e.clientY)>5)return
    const rect=canvas.getBoundingClientRect()
    picker.setFromCamera(new T.Vector2(
      2*(e.clientX-rect.left)/rect.width-1,
      1-2*(e.clientY-rect.top)/rect.height
    ),camera)
    const hits=[]
    for(const d of dragons){
      d.root.traverse(o=>{
        if(!o.isMesh||o===d.shadow)return
        if(o.isSkinnedMesh)o.computeBoundingSphere()
        picker.intersectObject(o,false,hits)
      })
    }
    const hit=hits[0]?.object
    const next=hit&&dragons.find(d=>d.root.getObjectById(hit.id))
    selected=next===selected?null:next
    invalidate()
  }
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointerup',up)
  return {
    update(world){
      fan.visible=!!selected
      if(!selected)return
      const {position,rotation}=selected.root
      const walls=north.map(p=>blocker(p,position))
      if(position.y+1.05<height){
        for(const p of [...world.pieces,...(world.stones??[])]){
          if(!p.stair)walls.push(blocker(p,position))
        }
      }
      fan.position.set(position.x,position.y+.035,position.z)
      material.color.set(selected.seeker?'#ff3232':'#147aff')
      for(let i=0;i<=segments;i++){
        const angle=rotation.y+halfArc*(2*i/segments-1)
        const x=Math.sin(angle),z=Math.cos(angle)
        let r=Math.min(range,(limit-Math.sign(x)*position.x)/(Math.abs(x)||1e-10),
          (limit-Math.sign(z)*position.z)/(Math.abs(z)||1e-10))
        for(const wall of walls)r=Math.min(r,wall(x,z))
        positions.setXYZ(i+1,x*r,0,z*r)
      }
      positions.needsUpdate=true
    },
    dispose(){
      canvas.removeEventListener('pointerdown',down)
      canvas.removeEventListener('pointerup',up)
      fan.removeFromParent()
      geometry.dispose()
      material.dispose()
    }
  }
}
