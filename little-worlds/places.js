import {spread} from './dimensions'
import * as T from 'three'
import {box,bridge,group} from './models'
import {batch} from './batch'

const trim='#fff3d8',slate='#485c61',leaf='#629871'
function mesh(g,geom,c,x,y,z){
  const m=new T.Mesh(geom,new T.MeshStandardMaterial({color:c}))
  m.position.set(x,y,z)
  g.add(m)
  return m
}
function post(g,c,x,y,z,r,h){
  return mesh(g,new T.CylinderGeometry(r,r*1.06,h,10),c,x,y,z)
}
function bush(g,x,y,z,r,c){
  const m=mesh(g,new T.DodecahedronGeometry(r,1),c,x,y,z)
  m.scale.y=.8
  return m
}
function tree(g,x,z,h,c){
  post(g,'#946948',x,.35*h,z,.094,.7*h)
  const crown=bush(g,x,h*.66,z,h*.27,c)
  crown.scale.y=1.36
  bush(g,x-h*.14,h*.56,z+.04,h*.19,c)
  bush(g,x+h*.13,h*.63,z+.1,h*.17,c)
  bush(g,x,.18,z,.32,leaf)
}

// Thin, rounded layers like the edges of a wooden model kit.
function slab(g,y,h,c,w,d,r){
  const s=new T.Shape()
  const a=w/2-r,b=d/2-r
  s.absarc(a,b,r,0,Math.PI/2)
  s.absarc(-a,b,r,Math.PI/2,Math.PI)
  s.absarc(-a,-b,r,Math.PI,1.5*Math.PI)
  s.absarc(a,-b,r,1.5*Math.PI,2*Math.PI)
  const geo=new T.ExtrudeGeometry(s,{depth:h,bevelSize:.05,bevelThickness:.045,bevelSegments:3})
  mesh(g,geo,c,0,y,0).rotation.x=-Math.PI/2
}

function surface(g,sf){
  // Paint the paths and water once, in the same units as the actors.
  const canvas=document.createElement('canvas')
  canvas.width=2048;canvas.height=1536
  const ctx=canvas.getContext('2d')
  ctx.scale(128,128)
  ctx.translate(8,6)
  const rect=(x,z,w,d,c,r=0)=>{
    ctx.fillStyle=c;ctx.beginPath();ctx.roundRect(x,z,w,d,r);ctx.fill()
  }
  const disc=(x,z,r,c)=>{
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,z,r,0,Math.PI*2);ctx.fill()
  }
  let seed=541
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  if(!sf){
    rect(-8,-6,16,12,'#b6ce93')
    for(let i=0;i<2200;i++){
      const x=random()*16-8,z=random()*12-6
      rect(x,z,.025+random()*.08,.026,i%2?'#a7c487':'#cadb9e',.01)
    }
    // Walkways leading down the Cut from the hall and the Fence.
    for(const [width,c] of [[1.52,'#99b37e'],[1.38,'#e7cca5'],[1.15,'#fae7c5']]){
      rect(-3.52-width/2,-1.4,width,7.5,c)
      rect(3.47-width/2,-3.2,width,9.3,c)
      rect(-8,2.75-width/2,16,width,c)
      disc(-3.52,2.75,width*.82,c)
      disc(3.47,2.75,width*.82,c)
    }
    for(let i=-7;i<=7;i++)rect(i,2.2,.016,1.1,'#ecd6b6')
    for(const x of [-3.52,3.47])for(let i=-2;i<=5;i++)rect(x-.56,i+.25,1.12,.018,'#ecd6b6')
    for(let i=0;i<70;i++){
      const x=random()*15-7.5,z=random()*11-5.5
      if(Math.abs(Math.abs(x)-3.5)<1||Math.abs(z-2.75)<.9)continue
      disc(x,z,.047,i%3?'#fff9d9':'#f4b647')
      disc(x+.08,z-.06,.03,'#fff9d9')
    }
  }else{
    rect(-8,-6,16,12,'#e7cfac')
    for(let j=0;j<25;j++){
      rect(-8,-6+j*.49,16,.46,['#eedabb','#f0dfc3','#efdcc0'][j%3])
      for(let i=0;i<4;i++)rect(-8+i*4+j%3*1.25,-6+j*.49,.021,.46,'#dfc49f')
    }
    // The shoreline follows the bridge instead of bisecting the play area.
    ctx.save()
    ctx.translate(3.55,-2.97);ctx.rotate(.32)
    rect(-3.41,-7,11,8.21,'#b89069',.42)
    rect(-3.29,-7,11,8.08,'#77bcc4',.36)
    rect(-3.14,-7,11,7.92,'#91d0d2',.35)
    for(let i=0;i<95;i++)rect(random()*9-3,random()*6-5.3,.12+random()*.42,.04,'#c1e7df',.02)
    ctx.restore()
    rect(-8,-2.78,7.25,1.54,'#c6cbc4',.15)
    for(const z of [-2.29,-1.89]){
      rect(-8,z,7.22,.08,'#69797b')
      rect(-8,z+.01,7.22,.025,'#f8e3c0')
    }
  }
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const geom=new T.PlaneGeometry(16,12)
  const m=new T.Mesh(geom,new T.MeshStandardMaterial({map:texture,roughness:1}))
  // Round off the texture corners to match the lip.
  ctx.globalCompositeOperation='destination-in'
  rect(-8,-6,16,12,'#fff',.91)
  m.material.alphaTest=.5
  m.rotation.x=-Math.PI/2
  m.receiveShadow=true
  g.add(m)
}

function fence(g){
  const red='#b83939'
  for(const x of [-1.8,0,1.8]){
    box(g,red,x,.64,0,.23,1.27,.25)
    box(g,trim,x,1.3,0,.28,.105,.31)
  }
  for(const y of [.48,.94])box(g,red,0,y,0,4,.39,.14)
  const canvas=document.createElement('canvas')
  canvas.width=768;canvas.height=160
  const c=canvas.getContext('2d')
  c.fillStyle='#fff6da';c.font='bold 145px Georgia';c.textAlign='center'
  c.fillText('C M U',384,133)
  c.fillStyle='#ffcc73';c.font='86px Georgia'
  for(const x of [80,688])c.fillText('✦',x,113)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const sign=new T.Mesh(new T.PlaneGeometry(3.8,.8),new T.MeshBasicMaterial({map,transparent:true}))
  sign.position.set(0,.73,.14)
  return sign
}
function campus(g){
  // Small groves frame the lawn without blocking the chase across the paths.
  for(const [x,z,h,c] of [[-11,-6.6,3.75,'#66986d'],[-10.3,-5,2.45,'#e9ae57'],
    [-11.64,-4.32,2.18,'#91b068'],[11.32,-6.8,3.48,'#dfa350'],[10.55,-5.42,2.61,'#86a864']]){
    tree(g,x,z,h,c)
  }
  const yard=group(g,3.55*spread,0,-2.97*spread)
  yard.rotation.y=-.32
  tree(yard,-2.41,-.23,2.86,'#d88747')
  tree(yard,2.52,-.32,3.02,'#659c75')
  tree(yard,1.87,-.56,2.08,'#e8ac4c')
  for(const x of [-2.45,-2.02,2,2.45])bush(yard,x,.24,.22,.36,leaf)
  const rail=group(yard,0,0,.31)
  const sign=fence(rail)
  rail.updateWorldMatrix(true,false)
  sign.applyMatrix4(rail.matrixWorld)
  return sign
}

function victorian(g,x,height,color){
  const b=group(g,x,0,-3.46)
  box(b,color,0,height/2,0,1.8,height,1.83)
  box(b,trim,0,.17,0,1.91,.34,2)
  for(const side of [-1,1]){
    box(b,trim,side*.82,height/2,.918,.092,height,.069)
    box(b,slate,side*.49,height+.34,0,1.28,.145,2.05).rotation.z=-side*.65
    box(b,trim,side*.49,height+.34,1.04,1.28,.108,.08).rotation.z=-side*.65
  }
  const triangle=new T.Shape()
  triangle.moveTo(-.94,0);triangle.lineTo(.94,0);triangle.lineTo(0,.73);triangle.closePath()
  mesh(b,new T.ExtrudeGeometry(triangle,{depth:1.8,bevelEnabled:false}),color,0,height-.01,-.9)
  box(b,trim,0,height+.22,.923,.33,.33,.063)
  box(b,slate,0,height+.22,.964,.23,.23,.035)
  box(b,trim,0,height,.96,1.92,.11,.13)
  box(b,slate,.4,.64,.962,.475,.94,.095)
  for(const [u,y] of [[-.38,.8],[-.38,height-.59],[.39,height-.59]]){
    box(b,trim,u,y,.995,.55,.77,.18)
    box(b,'#68868c',u,y,1.09,.406,.61,.05)
    box(b,trim,u,y,1.132,.045,.62,.044)
    box(b,trim,u,y+.07,1.132,.41,.044,.044)
    box(b,trim,u,y-.39,1.03,.61,.08,.26)
  }
  box(b,trim,0,1.33,.98,1.82,.1,.17)
}
function bay(g){
  tree(g,-11,-6.6,3.42,'#769c73')
  tree(g,-10.35,-5.05,2.31,'#82aa78')
  // A little sailboat beyond the bridge.
  const boat=group(g,10.32,0,-6.81)
  boat.rotation.y=-.45
  box(boat,trim,0,.21,0,1.55,.36,.6,.17)
  box(boat,'#448693',0,.08,0,1.41,.13,.51)
  post(boat,slate,0,1,0,.03,1.84)
  for(const side of [-1,1]){
    const sail=new T.Shape()
    sail.moveTo(.063*side,.47)
    sail.lineTo(.69*side,.47)
    sail.lineTo(.063*side,side<0?1.87:1.51)
    sail.closePath()
    mesh(boat,new T.ExtrudeGeometry(sail,{depth:.045,bevelEnabled:false}),side<0?trim:'#e57856',0,0,0)
  }
  const span=group(g,3.55*spread,0,-2.97*spread)
  span.rotation.y=-.32
  span.scale.set(1.4,1.13,1.18)
  bridge(span)
  const street=group(g,-3.52*(spread-1),0,-3.44*(spread-1))
  victorian(street,-5.48,2.65,'#dc9480')
  victorian(street,-3.54,2.35,'#eabd69')
  victorian(street,-1.6,2.14,'#7fb4ad')
  // A miniature cable car sits on the tracks, occupying the portico footprint.
  const car=group(street,-3.52,0,-1.25)
  box(car,'#923f32',0,.42,0,2.18,.57,1.05)
  box(car,trim,0,.71,0,2.19,.12,1.06)
  for(let i=-2;i<=2;i++)box(car,trim,i*.49,1.02,0,.068,.62,1)
  box(car,'#3e5654',0,1.37,0,2.39,.165,1.19,.079)
  box(car,'#d8ac61',0,1.49,0,1.48,.113,.64)
  for(const x of [-.73,.73])post(car,slate,x,.2,0,.2,.94).rotation.x=Math.PI/2
  for(const x of [-1.1,1.1])post(car,trim,x,.48,0,.13,.055).rotation.z=Math.PI/2
  for(const x of [-2.86,2.86])bush(span,x,.22,.42,.4,'#8a9a95')
}
export function place(arena,sf){
  const terrain=group(arena)
  terrain.scale.set(spread,1,spread)
  slab(terrain,-.59,.38,'#ccab82',15.91,11.91,.87)
  slab(terrain,-.28,.17,trim,16.02,12.02,.91)
  slab(terrain,-.132,.084,sf?'#dbbc94':'#91b174',16,12,.91)
  batch(terrain)
  const top=group(arena)
  top.scale.set(spread,1,spread)
  surface(top,sf)
  const details=group(arena)
  const sign=sf?bay(details):campus(details)
  batch(details)
  if(sign)arena.add(sign)
}
