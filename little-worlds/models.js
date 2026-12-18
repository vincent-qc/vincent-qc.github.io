import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const materials=new Map(), shapes=new Map()
export function group(parent,x=0,y=0,z=0){
  const g=new T.Group()
  g.position.set(x,y,z)
  parent.add(g)
  return g
}
function solid(g,geo,c,x,y,z){
  if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.78}))
  const m=new T.Mesh(geo,materials.get(c))
  m.position.set(x,y,z)
  m.castShadow=m.receiveShadow=true
  g.add(m)
  return m
}
export function box(g,c,x,y,z,w,h,d,r=.045){
  const key=[w,h,d,r].join()
  if(!shapes.has(key))shapes.set(key,new RoundedBoxGeometry(w,h,d,2,r))
  return solid(g,shapes.get(key),c,x,y,z)
}
function disc(g,c,x,y,z,r,h){
  return solid(g,new T.CylinderGeometry(r,r,h,40),c,x,y,z)
}
function ring(g,c,x,y,z,r,t){
  return solid(g,new T.TorusGeometry(r,t,12,48),c,x,y,z)
}
function wire(g,c,points,r){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  solid(g,new T.TubeGeometry(path,44,r,8),c,0,0,0)
}
const ivory='#fff5db', graphite='#34454b', mint='#62ac99', gold='#efaf46', coral='#ec745c'

export function bridge(g){
  const red='#d9523e'
  box(g,red,0,.67,0,6,.21,1.08)
  box(g,'#536472',0,.79,0,5.98,.07,.93)
  for(let i=-6;i<=6;i++)box(g,ivory,i*.44,.83,0,.24,.01,.035)
  for(const x of [-1.76,1.76]){
    box(g,'#c5beb0',x,.21,0,.76,.42,1.86,.11)
    for(const y of [1.87,2.48,2.99])box(g,red,x,y,0,.19,.15,1.31)
    for(const z of [-.65,.65]){
      box(g,red,x,1.84,z,.26,3.02,.25)
      box(g,coral,x,3.38,z,.29,.11,.29)
      disc(g,gold,x,3.49,z,.068,.12)
    }
  }
  for(const sign of [-1,1]){
    const z=sign*.54
    box(g,red,0,.89,z,6,.13,.08)
    const cable=x=>Math.abs(x)>1.76?3.2-(Math.abs(x)-1.76)*1.84:1.34+.6*x*x
    const nodes=Array.from({length:41},(_,i)=>{const x=(i-20)*.15;return [x,cable(x),z]})
    wire(g,red,nodes,.042)
    for(let i=-10;i<=10;i++){
      const x=i*.27,h=cable(x)-.91
      box(g,coral,x,.91+h/2,z,.027,h,.027,.005)
    }
  }
}
export function gpu(g){
  box(g,graphite,0,.27,0,2.72,.45,1.24,.12)
  box(g,mint,0,.49,0,2.66,.15,1.2,.075)
  box(g,'#bdd2cf',-1.37,.29,0,.09,.58,1.45)
  for(let j=0;j<12;j++)box(g,gold,-.95+j*.105,.18,.68,.082,.07,.2,.01)
  for(const x of [-.64,.64]){
    disc(g,'#1d2e36',x,.57,0,.49,.035)
    for(let i=0;i<9;i++){
      const blade=group(g,x,.6,0)
      blade.rotation.y=2*Math.PI*i/9
      box(blade,'#566970',.27,0,0,.32,.055,.135).rotation.y=.38
    }
    disc(g,ivory,x,.64,0,.14,.045)
    disc(g,mint,x,.67,0,.075,.02)
  }
}
export function mug(g){
  const blue='#80afce'
  disc(g,blue,0,.56,0,.61,1.04)
  ring(g,blue,0,.08,0,.52,.08).rotation.x=Math.PI/2
  ring(g,blue,0,1.08,0,.56,.06).rotation.x=Math.PI/2
  ring(g,blue,.62,.6,0,.32,.089)
  disc(g,'#815038',0,1.086,0,.51,.015)
  for(const x of [-.068,.068])disc(g,ivory,x,1.098,-.05,.12,.01)
  box(g,ivory,0,1.098,.035,.234,.01,.234).rotation.y=Math.PI/4
  for(let i=0;i<12;i++){
    const stripe=group(g)
    stripe.rotation.y=i*Math.PI/6
    box(stripe,'#b9dae4',.606,.56,0,.026,.78,.052)
  }
}
export function books(g){
  ;['#cb6550','#76a89c','#eab456'].forEach((color,i)=>{
    const b=group(g,0,.19+.38*i,0)
    b.rotation.y=[.03,-.11,.08][i]
    box(b,ivory,0,0,0,1.84,.27,1.24)
    for(const y of [-.158,.158])box(b,color,0,y,0,1.93,.064,1.33)
    box(b,color,-.93,0,0,.13,.37,1.33)
    for(const z of [-.42,.42])box(b,ivory,-.94,0,z,.135,.375,.055)
  })
  box(g,ivory,.03,1.145,0,.92,.02,.46).rotation.y=.08
  for(let i=0;i<3;i++)box(g,'#9b693d',.04,1.16,(i-1)*.09,.55-i*.07,.012,.024).rotation.y=.08
  box(g,coral,.43,.81,.74,.19,.025,.28)
}
export function die(g){
  box(g,'#ed8a87',0,.62,0,1.24,1.24,1.24,.21)
  const patterns=[[0],[1,7],[1,0,7],[1,3,5,7],[1,3,5,7,0],[1,2,3,5,6,7]]
  const coords=[[0,0],[-1,-1],[-1,0],[-1,1],[0,0],[1,-1],[1,0],[1,1]]
  const rotations=[[0,0],[0,Math.PI/2],[Math.PI/2,0],[-Math.PI/2,0],[0,-Math.PI/2],[Math.PI,0]]
  patterns.forEach((pattern,i)=>{
    const face=group(g,0,.62,0)
    face.rotation.set(...rotations[i],0)
    for(const k of pattern)disc(face,ivory,coords[k][0]*.31,coords[k][1]*.31,.621,.093,.016).rotation.x=Math.PI/2
  })
}
export function keyboard(g){
  box(g,'#c4c2bc',0,.15,0,2.8,.3,1.34,.14)
  box(g,'#7b807f',0,.3,0,2.66,.05,1.17)
  for(let r=0;r<4;r++)for(let i=0;i<9;i++){
    if(r===3&&i>2&&i<7)continue
    const space=r===3&&i===2
    const c=!i&&!r?coral:space?gold:i===8||i===0?mint:ivory
    box(g,c,(space?0:i-4)*.29,.39,(r-1.5)*.28,space?1.42:.253,.18,.246,.043)
  }
}
export function pencil(g){
  const b=group(g,0,.23,0)
  b.rotation.z=-Math.PI/2
  solid(b,new T.CylinderGeometry(.22,.22,2.55,6),gold,0,0,0)
  disc(b,'#acbdc0',0,-1.37,0,.23,.26)
  disc(b,'#ed8a87',0,-1.65,0,.22,.32)
  solid(b,new T.CylinderGeometry(.048,.22,.47,12),ivory,0,1.51,0)
  solid(b,new T.ConeGeometry(.062,.18,12),graphite,0,1.83,0)
}
