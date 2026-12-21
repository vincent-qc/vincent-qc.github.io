import {quadLimit} from '../agents/build/quad.mjs'
import {walks} from './quad'
import * as T from 'three'
import {group,box} from './models'
import {batch} from './batch'
import {height,steps,limit} from './fort.mjs'

let seed
const rand=()=>((seed=seed*16807%2147483647)/2147483647)
function solid(g,geo,c,x,y,z){
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({color:c,flatShading:true}))
  m.position.set(x,y,z)
  g.add(m)
  return m
}
function pebble(g,x,y,z,r,c,stretch=1){
  const m=solid(g,new T.DodecahedronGeometry(r),c,x,y,z)
  m.scale.y=stretch
  m.rotation.y=rand()*6
  return m
}
function lowBox(g,c,x,y,z,w,h,d){
  return solid(g,new T.BoxGeometry(w,h,d),c,x,y,z)
}

export function earth(g,winter=false){
  if(winter)seed=46
  // Uneven strata share their rim vertices. The four sides taper to one tip.
  const layers=[[11.94,-.18,0],[11.92,-.79,.16],[11.59,-1.48,.29],[10.34,-3.15,.54],
    [8.5,-4.75,.73],[6,-6.82,.83],[3.7,-8.43,.69],[1.66,-10.12,.49],[0,-12.12,0]]
  // Keep the rock inside the flat ice wall behind the pointed edge.
  if(winter)layers.splice(0,3,[11.74,-.18,0],[11.72,-.96,0],[11.38,-1.48,.14])
  const colors=winter?["#b1daf2","#7994ac","#637d96","#586a80","#506277","#43546a","#435166","#34465a"]:['#7ea15b','#b88355','#946348','#8d6654','#816153','#70584e','#71594f','#604f49']
  const count=12,vertices=[],tints=[]
  let last
  layers.forEach(([r,y,jitter],layer)=>{
    const ring=[]
    for(let k=0;k<4;k++)for(let i=0;i<count;i++){
      const x=r*(2*i/count-1),z=-r
      const a=k*Math.PI/2
      ring.push([x*Math.cos(a)-z*Math.sin(a)+(rand()-.5)*jitter*2,y+(rand()-.5)*jitter*2,x*Math.sin(a)+z*Math.cos(a)+(rand()-.5)*jitter*2])
    }
    if(last)ring.forEach((v,i)=>{
      const n=(i+1)%ring.length
      for(const tri of [[last[i],last[n],v],[v,last[n],ring[n]]]){
        if(!r&&tri[0]===v)continue
        const color=new T.Color(colors[layer-1]).multiplyScalar(.79+rand()*.39)
        for(const p of tri){vertices.push(...p);tints.push(color.r,color.g,color.b)}
      }
    })
    last=ring
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  geo.computeVertexNormals()
  const rock=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide}))
  g.add(rock)
  if(winter)return
  const rim=group(g)
  box(rim,"#a5c679",0,-.265,0,24,.51,24,.19)
  for(let k=0;k<4;k++){
    const edge=group(rim)
    edge.rotation.y=k*Math.PI/2
    for(let i=0;i<30;i++){
      const x=-11+rand()*22, size=.16+rand()*.6
      pebble(edge,x,-1.03-rand()*.89,11.46,size,rand()<.5?'#aa7857':'#8f6951',1.48)
    }
    for(const x of [-10.8,-7,-1.2,5.2,10.3]){
      for(let j=0;j<4;j++){
        const length=2+Math.floor(rand()*6)
        const u=x+j*.41
        for(let l=0;l<length;l++)
          pebble(edge,u+Math.sin(l)*.09,-.24-l*.29,11.98-Math.max(0,l-4)*.15,.37-l*.028,
            ['#52945f','#6ba65c','#85b557'][Math.floor(rand()*3)],1.01)
      }
    }
    for(let i=0;i<16;i++){
      const depth=rand()*6
      pebble(edge,(rand()-.5)*(15-depth*1.55),-3.33-depth,10-depth*1.16,
        .47+rand()*.75,rand()<.45?'#977158':'#7a594b',1.58)
    }
    for(let i=0;i<5;i++){
      const x=rand()*16-8
      pebble(edge,x,-5-rand()*3.6,8+rand()*2,.12+rand()*.31,'#9a795e',1.35)
    }
  }
  batch(rim,false)
}

function lawn(g,isQuad){
  const c=document.createElement('canvas')
  c.width=c.height=1536
  const ctx=c.getContext('2d')
  ctx.scale(64,64);ctx.translate(12,12)
  const rect=(x,z,w,h,color,r=0)=>{
    ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,z,w,h,r);ctx.fill()
  }
  rect(-12,-12,24,24,'#b4d287')
  for(let i=0;i<12;i++)rect(-12,-12+i*2,24,1,'#b0ce82')
  for(let i=0;i<3500;i++)rect(rand()*24-12,rand()*24-12,.04+rand()*.08,.035,i%2?'#c7dc93':'#9cbe71',.015)
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9
    ctx.save();ctx.rotate(a)
    rect(-.37,8.71,.74,.1,'#e0e79d',.05)
    ctx.restore()
  }
  for(let i=0;i<230;i++){
    const x=rand()*21.7-10.85,z=rand()*21.7-10.85
    if(Math.abs(x)<8.8&&Math.abs(z)<8.8)continue
    rect(x,z,.12,.11,i%3?'#fff8ce':'#edba52',.05)
    rect(x+.12,z+.08,.095,.09,'#fff6c6',.04)
  }
  if(isQuad)walks(ctx)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const grass=new T.Mesh(new T.PlaneGeometry(23.67,23.67),new T.MeshStandardMaterial({map}))
  grass.rotation.x=-Math.PI/2
  grass.receiveShadow=true
  g.add(grass)
}
function foliage(g,length,h,w){
  for(let i=0;i<Math.round(length*4);i++){
    const x=(rand()-.5)*(length-.28)
    const c=rand()<.5?'#95c365':'#80b15d'
    const side=rand()<.5?-1:1
    pebble(g,x,h-.08,(rand()-.5)*.55,.126,c,.64)
    pebble(g,x,h*(.42+rand()*.44),side*(w/2-.037),.1,c,.8)
  }
}

function hedge(g,length,w){
  const h=height
  box(g,'#b18152',0,.14,0,length-.04,.28,w-.04,.055)
  if(w===.95){
    box(g,'#488159',0,.9,0,length,1.32,w,.06)
    box(g,'#6ba357',0,h-.12,0,length+.06,.24,w+.11,.056)
  }else{
    box(g,'#488159',0,h*.48,0,length-.015,h*.81,w,.14)
    box(g,'#6ba357',0,h*.83,0,length-.012,h*.34,w,.15)
  }
  foliage(g,length,h,w)
  for(const x of [-1,1])for(const z of [-1,1])
    lowBox(g,'#efc179',x*(length/2-.24),.145,z*(w/2-.01),.12,.23,.05)
}

// A closed rounded square with a hole keeps the crown continuous at every turn.
function perimeter(g){
  const width=.95
  function outline(path,s,r){
    path.moveTo(-s+r,-s)
    path.lineTo(s-r,-s);path.quadraticCurveTo(s,-s,s,-s+r)
    path.lineTo(s,s-r);path.quadraticCurveTo(s,s,s-r,s)
    path.lineTo(-s+r,s);path.quadraticCurveTo(-s,s,-s,s-r)
    path.lineTo(-s,-s+r);path.quadraticCurveTo(-s,-s,-s+r,-s)
    return path
  }
  const bevel=.055
  const shape=outline(new T.Shape(),limit+width-bevel,.57)
  shape.holes.push(outline(new T.Path(),limit+bevel,.16))
  for(const [bottom,top,color] of [[0,1.01,'#387957'],[1,1.24,'#549963']]){
    const geo=new T.ExtrudeGeometry(shape,{depth:top-bottom-2*bevel,curveSegments:6,
      bevelSize:bevel,bevelThickness:bevel,bevelSegments:3})
    geo.rotateX(-Math.PI/2)
    solid(g,geo,color,0,bottom+bevel,0)
  }
  for(let i=0;i<4;i++){
    const edge=group(g)
    edge.rotation.y=i*Math.PI/2
    foliage(group(edge,0,0,limit+width/2),22,1.24,width)
  }
}

export function island(parent,isQuad=false,showPaths=true){
  seed=46
  if(isQuad){
    parent=group(parent)
    parent.scale.set(quadLimit/limit,1,quadLimit/limit)
  }
  earth(parent)
  lawn(parent,isQuad&&showPaths)
  const border=group(parent)
  perimeter(border)
  if(!isQuad)for(const x of [-10.8,-8.8,-6.38,6.38,8.8,10.8]){
    const tree=group(border,x,0,-10.3)
    const size=Math.abs(x)===8.8?1.15:.87
    lowBox(tree,'#98714a',0,1,0,.24,2,.24)
    pebble(tree,0,2.13*size,0,size,Math.abs(x)===8.8?'#d99a41':'#69a05d',1.56)
    pebble(tree,.2,.4,0,.6,'#72ac59')
  }
  batch(border)
}

// A single diagonal cut through a cube. Local -Z is the uphill direction.
function wedge(g){
  const r=height/2, slope=height*Math.SQRT2
  const side=new T.Shape()
  side.moveTo(-r,0)
  side.lineTo(r,0);side.lineTo(r,height);side.closePath()
  const geo=new T.ExtrudeGeometry(side,{depth:height,bevelEnabled:false})
  geo.translate(0,0,-r);geo.rotateY(Math.PI/2)
  solid(g,geo,'#a96335',0,0,0)
  const deck=group(g,0,r,0)
  deck.rotation.x=Math.PI/4
  const boards=['#e59e56','#f0b66f','#e9aa60']
  for(let i=0;i<7;i++){
    box(deck,boards[i%3],0,.013,((i+.5)/7-.5)*slope,height-.21,.033,slope/7-.012,.012)
  }
  for(const sign of [-1,1]){
    box(deck,'#267675',sign*(r-.056),.022,0,.113,.059,slope,.022)
    box(g,'#295e5b',sign*r,.115,-.06,.048,.135,height-.22,.02)
    box(g,'#297574',sign*r,r,-r+.081,.048,height-.24,.126,.02)
    for(const [y,z] of [[.12,.57],[.12,-.82],[1.48,-.82]]){
      const pin=solid(g,new T.CylinderGeometry(.047,.047,.034,8),'#ffcf74',sign*(r+.03),y,z)
      pin.rotation.z=Math.PI/2
    }
    for(const z of [-.24,.16]){
      const mark=box(deck,'#fff2c4',sign*.162,.034,z,.408,.009,.092,.004)
      mark.rotation.y=-sign*.61
    }
  }
}

function staircase(g){
  const wood='#c88c54', maple='#f4d097'
  for(let i=0;i<steps;i++){
    const h=height*(i+1)/steps,z=1.5-i*.6
    lowBox(g,wood,0,(h-.08)/2,z,2.54,h-.08,.6)
    box(g,maple,0,h-.051,z,2.6,.102,.6,.029)
    for(const side of [-1,1])lowBox(g,'#397f74',side*1.245,h-.11,z,.108,.22,.6)
  }
}
export function furniture(parent,pieces){
  return pieces.map(p=>{
    const root=group(parent)
    const shape=group(root)
    if(p.wedge)wedge(shape)
    else if(p.stair)staircase(shape)
    else{
      hedge(shape,Math.max(p.w,p.d),Math.min(p.w,p.d))
      if(p.d>p.w)shape.rotation.y=Math.PI/2
    }
    batch(root)
    return root
  })
}

// Reuse batched sandstone meshes across resets. Scale only the long axis.
export function stoneWalls(parent,count=4){
  const colors=['#c7a27a','#e0bd92','#d5b28c','#e8caa0','#d8b990']
  const roots=Array.from({length:count},(_,index)=>{
    const root=group(parent)
    lowBox(root,'#997b5f',0,.78,0,4.43,1.54,.85)
    for(let row=0;row<3;row++){
      const count=row===1?5:4
      let start=-2.25
      for(let j=0;j<count;j++){
        const length=row===1&&(j===0||j===4)?.5625:1.125
        box(root,colors[(index+j*3+row*2)%5],start+length/2,.26+row*.52,0,length-.024,.504,.95,.049)
        start+=length
      }
    }
    for(let j=-1;j<=1;j++)box(root,'#efd4aa',1.53*j,height-.12,0,1.515,.24,1.06,.056)
    batch(root)
    return root
  })
  return walls=>roots.forEach((root,i)=>{
    const wall=walls[i]
    root.visible=!!wall
    if(!wall)return
    root.position.set(wall.x,0,wall.z)
    root.rotation.y=wall.yaw
    root.scale.x=wall.width/4.5
    root.scale.z=(wall.depth??.95)/.95
  })
}
