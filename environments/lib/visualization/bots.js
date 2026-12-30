import * as T from 'three'
import {group} from './models.js'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {batch} from './batch.js'

const cream='#ffedbf', ivory='#fff5d9', coal='#202532'
const sphere=new T.SphereGeometry(1,20,14)
const materials=new Map()
function part(parent,geometry,color,x,y,z){
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.84}))
  const mesh=new T.Mesh(geometry,materials.get(color))
  mesh.position.set(x,y,z)
  mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}
function oval(parent,color,x,y,z,w,h,d){
  const mesh=part(parent,sphere,color,x,y,z)
  mesh.scale.set(w,h,d)
  return mesh
}

// Ring profiles run from the base to the tip, with an offset for the curve.
function taper(profile){
  const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),16)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)+profile[i%profile.length][2])
  geo.computeVertexNormals()
  return geo
}
const horn=taper([[.105,0,0],[.092,.082,0],[.058,.185,-.045],[.021,.265,-.116],[0,.27,-.13]])
const claw=taper([[.042,0,0],[.039,.044,0],[.026,.081,.009],[.011,.104,.024],[0,.111,.032]])
const ear=taper([[.077,0,0],[.13,.09,0],[.11,.2,-.04],[.04,.32,-.09],[0,.355,-.12]])
const outline=new T.Shape()
outline.moveTo(0,0)
outline.quadraticCurveTo(.06,.46,.46,.47)
outline.quadraticCurveTo(.36,.34,.52,.22)
outline.quadraticCurveTo(.36,.25,.33,.08)
outline.quadraticCurveTo(.22,.16,.14,-.012)
outline.lineTo(0,0)
const wingShape=new T.ExtrudeGeometry(outline,{depth:.037,bevelThickness:.021,bevelSize:.02,bevelSegments:3,curveSegments:9})

let warmGeometry
function coral(geometry){
  if(warmGeometry)return warmGeometry
  warmGeometry=geometry.clone()
  const attr=warmGeometry.attributes.color
  const blue=new T.Color('#599fc5'),red=new T.Color('#e67253'),bib=new T.Color(cream)
  const c=new T.Color()
  for(let i=0;i<attr.count;i++){
    const t=(attr.getX(i)-blue.r)/(bib.r-blue.r)
    c.copy(red).lerp(bib,t)
    attr.setXYZ(i,c.r,c.g,c.b)
  }
  return warmGeometry
}

export function dragon(parent,index,shade,template){
  const seeker=index>=2
  const paint=seeker?'#e67253':'#599fc5', deep=seeker?'#c34f3d':'#367ca5'
  const root=group(parent)
  const shadow=shade(root,1.06,1.64)
  const skin=clone(template)
  if(seeker)skin.geometry=coral(skin.geometry)
  root.add(skin)
  skin.receiveShadow=true
  skin.frustumCulled=false
  const [body,head,rudder,tip,...feet]=skin.skeleton.bones
  for(const paw of feet){
    for(const side of [-1,1]){
      const nail=part(paw,claw,ivory,side*.054,-.035,.177)
      nail.rotation.set(Math.PI/2,side*.11,0,'YXZ')
    }
  }
  const features=group(head)
  const eyes=group(head,0,.167,.411)
  for(const side of [-1,1]){
    const hornMesh=part(features,horn,ivory,side*.19,.346,.04)
    hornMesh.rotation.set(-.65,0,-side*.34)
    const fin=part(features,ear,paint,side*.31,.167,.033)
    fin.rotation.set(-.54,0,-side*.98)
    fin.scale.z=.54
    oval(features,deep,side*.455,.246,.043,.13,.052,.035).rotation.z=side*.48
    oval(features,deep,side*.098,.10,.623,.026,.023,.026)
    oval(eyes,coal,side*.222,0,0,.068,.085,.068).rotation.x=-.35
    oval(eyes,ivory,side*.222-.016,.03,.057,.019,.021,.014)
  }
  batch(features,false)
  batch(eyes,false)
  const wings=[-1,1].map(side=>{
    const wing=group(body,side*.207,.141,-.065)
    wing.scale.x=side
    part(wing,wingShape,deep,0,0,0)
    return {side,wing}
  })
  // Variance shadow maps also bake receivers. Keep moving dragons out of the static map.
  root.traverse(m=>{m.receiveShadow=false})
  const actor={root,seeker,index,caught:false,heading:.24,back:body,head,eyes,rudder,tip,wings,paws:feet,shadow}
  let phase=index, run=0, crouch=0, droop=0, joy=0, lag=0
  actor.resetPose=()=>{
    phase=index
    run=crouch=droop=joy=lag=0
    actor.caught=false
  }
  actor.pose=(t,dt,speed,celebrate,waiting,hiding)=>{
    const blend=1-Math.exp(-dt*10)
    run+=(Math.min(1,speed/2.65)-run)*blend
    crouch+=(Number(hiding)-crouch)*blend
    droop+=(Number(actor.caught)-droop)*blend
    joy+=(Number(celebrate)-joy)*blend
    phase+=speed*dt*6.3
    const stride=Math.sin(phase), breath=Math.sin(t*3.1+index*2)
    const hop=joy*Math.max(0,Math.sin(t*10))
    const turn=actor.heading-root.rotation.y
    const delta=Math.atan2(Math.sin(turn),Math.cos(turn))
    root.rotation.y+=delta*(1-Math.exp(-dt*12))
    lag+=(T.MathUtils.clamp(delta,-.8,.8)-lag)*(1-Math.exp(-dt*5))
    const peek=crouch*Math.max(0,Math.sin(t*2.8+index))**4
    body.position.y=.48+.012*breath+.051*run*Math.abs(stride)+.32*hop-.108*crouch+.074*peek-.217*droop
    body.rotation.x=.055*run+.092*crouch+.235*droop-.16*hop
    body.rotation.z=.085*stride*run+.018*breath
    head.rotation.x=-.23-.06*run-.15*peek+.57*droop-.16*hop+.04*breath
    head.rotation.y=(1-droop)*(.18+.24*peek+.19*run*Number(seeker)) * Math.sin(t*2.2+index)
    head.rotation.z=.055*breath
    eyes.scale.y=waiting||actor.caught ? .1 : 1-.94*Math.max(0,Math.cos(t*2.13+index*3))**96
    rudder.rotation.y=(1-droop)*(-lag*.55+.29*Math.sin(t*3.4+index)+run*.21*Math.sin(phase-.8))+.24*droop
    tip.rotation.y=(1-droop)*(-lag*.47+.49*Math.sin(t*3.4+index-.73))+.41*droop
    tip.rotation.x=.13*breath+.34*hop
    rudder.rotation.x=.09*breath-.18*droop+.16*hop
    // Opposite paws plant together. The interpolated weights bend each ankle
    // while the upper legs follow the hips and shoulders.
    feet.forEach((paw,i)=>{
      const end=i<2?-1:1
      const cycle=(phase/(2*Math.PI)+(i===0||i===3 ? .5 : 0))%1
      const swing=Math.max(0,(cycle-.5)*2)
      const reach=cycle<.5 ? 1-4*cycle : -Math.cos(Math.PI*swing)
      paw.position.z=end*.182*droop+(end<0?-.302:.26)+reach*.203*Math.min(1,run*1.6)
      paw.position.y=.09+.124*run*Math.sin(Math.PI*swing)+hop*(.32+.055*end)
      paw.rotation.x=-end*.8*droop-.21*run*Math.sin(Math.PI*swing)
    })
    for(const {side,wing} of wings){
      wing.rotation.y=side*(.55+.66*droop+.65*crouch-.24*run-.26*joy)
      wing.rotation.x=-.34
      wing.rotation.z=side*(-.12+.055*breath+.15*stride*run-.72*droop+joy*.64*Math.sin(t*17))
    }
  }
  return actor
}
