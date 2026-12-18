// Run with "node sculpt.mjs" to bake the shared, skinned body.
import * as T from '../old/node_modules/three/build/three.module.js'
import {GLTFExporter} from '../old/node_modules/three/examples/jsm/exporters/GLTFExporter.js'
import {writeFileSync} from 'node:fs'

const bones=[]
function joint(name,x,y,z,parent){
  const b=new T.Bone()
  b.name=name
  b.position.set(x,y,z)
  parent?.add(b)
  bones.push(b)
  return bones.length-1
}
const back=joint('Back',0,.48,0)
const skull=joint('Skull',0,.33,.41,bones[back])
const base=joint('Tail',0,0,-.41,bones[back])
const tip=joint('Tip',0,-.04,-.39,bones[base])
const verts=[],faces=[]
function vertex(x,y,z,bib,weights){
  return verts.push([x,y,z,bib,...Array.from({length:8},(_,i)=>weights[i]||0)])-1
}
const mix=(a,b,t)=>({[a]:1-t,[b]:t})
// z, center height, half width, half height, section tilt, bone weights.
// Tilt the cross sections through the neck to preserve the under-jaw curve.
const profiles=[
 [-1.36,.68,.008,.008,0,{[tip]:1}],
 [-1.30,.59,.052,.05,0,{[tip]:1}],
 [-1.18,.49,.073,.07,0,{[tip]:1}],
 [-1.02,.43,.092,.088,0,{[tip]:1}],
 [-.82,.42,.115,.104,0,mix(base,tip,.55)],
 [-.65,.45,.152,.148,0,{[base]:1}],
 [-.53,.48,.214,.202,0,mix(back,base,.44)],
 [-.46,.49,.296,.258,0,{[back]:1}],
 [-.35,.49,.353,.303,0,{[back]:1}],
 [-.23,.49,.36,.318,0,{[back]:1}],
 [-.13,.49,.33,.307,0,{[back]:1}],
 [0,.49,.314,.30,0,{[back]:1}],
 [.11,.49,.323,.313,0,{[back]:1}],
 [.215,.505,.33,.327,.04,{[back]:1}],
 [.32,.55,.32,.324,.21,{[back]:1}],
 [.407,.62,.277,.316,.55,mix(back,skull,.13)],
 [.432,.735,.265,.278,.91,mix(back,skull,.48)],
 [.44,.842,.339,.303,.88,mix(back,skull,.92)],
 [.475,.931,.413,.353,.55,{[skull]:1}],
 [.595,.943,.442,.344,.2,{[skull]:1}],
 [.703,.922,.412,.31,.055,{[skull]:1}],
 [.786,.884,.339,.227,0,{[skull]:1}],
 [.842,.832,.255,.151,0,{[skull]:1}],
 [.942,.837,.254,.147,0,{[skull]:1}],
 [1.017,.849,.2,.116,0,{[skull]:1}],
 [1.044,.85,.13,.081,0,{[skull]:1}],
 [1.05,.85,.012,.009,0,{[skull]:1}]
]
const power=x=>Math.sign(x)*Math.abs(x)**.81
const rings=profiles.map(([z,y,w,h,tilt,weights],i)=>Array.from({length:16},(_,k)=>{
  const a=k*Math.PI/8, height=h*power(Math.cos(a))
  const bib=(Math.abs(k-8)<=(i<15?0:2)&&i>10)?1:0
  return vertex(w*power(Math.sin(a)),y+height*Math.cos(tilt),z-height*Math.sin(tilt),bib,weights)
}))
const legs=[[7,4],[7,9],[12,4],[12,9]]
for(let i=0;i<rings.length-1;i++)for(let k=0;k<16;k++){
  if(legs.some(([r,s])=>i>=r&&i<r+3&&k>=s&&k<s+3))continue
  const j=(k+1)%16
  faces.push([rings[i][k],rings[i+1][k],rings[i+1][j],rings[i][j]])
}
faces.push([...rings[0]], [...rings.at(-1)].reverse())

// Extrude each paw from a twelve-edge opening in the body itself.
for(const [r,s] of legs){
  const side=s===4?1:-1, rear=r===7, z=rear?-.302:.26
  const foot=joint('Paw'+bones.length,side*.226,.09,z)
  let rim=[]
  for(let k=0;k<3;k++)rim.push(rings[r+k][s])
  for(let k=0;k<3;k++)rim.push(rings[r+3][s+k])
  for(let k=0;k<3;k++)rim.push(rings[r+3-k][s+3])
  for(let k=0;k<3;k++)rim.push(rings[r][s+3-k])
  for(const [height,width,length,offset,weight] of [
    [.30,.137,rear?.168:.141,rear?.024:0,.22],
    [.202,.109,.111,rear?-.069:-.028,.61],
    [.129,.111,.122,-.025,.94],
    [.104,.142,.176,.038,1],
    [.038,.153,.191,.048,1],
    [.009,.134,.171,.048,1]
  ]){
    const next=rim.map((_,j)=>{
      const a=(j-1.5)*Math.PI/6
      return vertex(side*.226+width*power(Math.cos(a)),height,z+offset+length*power(Math.sin(a)),0,mix(back,foot,weight))
    })
    rim.forEach((v,j)=>faces.push([v,rim[(j+1)%12],next[(j+1)%12],next[j]]))
    rim=next
  }
  faces.push(rim)
}

// One Catmull-Clark pass smooths the joins and the skin weights together.
const mean=list=>list[0].map((_,j)=>list.reduce((a,v)=>a+v[j],0)/list.length)
const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a
const edges=new Map(),adj=verts.map(()=>[]),centers=faces.map(f=>mean(f.map(i=>verts[i])))
faces.forEach((f,i)=>f.forEach((a,j)=>{
  const b=f[(j+1)%f.length],key=edgeKey(a,b)
  if(!edges.has(key))edges.set(key,{a,b,faces:[]})
  edges.get(key).faces.push(i)
  adj[a].push([b,i])
}))
const points=verts.map((v,i)=>{
  const neighbors=adj[i],n=neighbors.length
  if(!n)return v
  const F=mean(neighbors.map(([,f])=>centers[f]))
  const E=mean(neighbors.map(([b])=>verts[b]))
  return v.map((val,j)=>(F[j]+E[j]+(n-2)*val)/n)
})
for(const e of edges.values()){
  if(e.faces.length!==2)throw Error('Open edge')
  e.id=points.push(mean([verts[e.a],verts[e.b],...e.faces.map(i=>centers[i])]))-1
}
const indices=[]
faces.forEach((f,i)=>{
  const center=points.push(centers[i])-1
  f.forEach((a,j)=>{
    const left=edges.get(edgeKey(a,f[(j+f.length-1)%f.length])).id
    const right=edges.get(edgeKey(a,f[(j+1)%f.length])).id
    indices.push(a,right,center,a,center,left)
  })
})
const geom=new T.BufferGeometry()
const pos=[],color=[],skin=[],weights=[]
// Only retain control vertices that survived the leg cutouts.
const used=new Map([...new Set(indices)].map((idx,i)=>[idx,i]))
geom.setIndex(indices.map(i=>used.get(i)))
for(const i of used.keys()){
  const v=points[i]
  pos.push(...v.slice(0,3))
  const c=new T.Color('#599fc5').lerp(new T.Color('#ffedbf'),v[3])
  color.push(c.r,c.g,c.b)
  const ids=Array.from({length:8},(_,i)=>i).sort((a,b)=>v[b+4]-v[a+4]).slice(0,4)
  skin.push(...ids)
  weights.push(...ids.map(i=>v[i+4]))
}
geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
geom.setAttribute('color',new T.Float32BufferAttribute(color,3))
geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin,4))
geom.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
geom.computeVertexNormals()
const mesh=new T.SkinnedMesh(geom,new T.MeshStandardMaterial({vertexColors:true,roughness:.8}))
mesh.name='Dragon'
mesh.add(...bones.filter(b=>!b.parent))
mesh.bind(new T.Skeleton(bones))
mesh.normalizeSkinWeights()
globalThis.FileReader=class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
}
const data=await new GLTFExporter().parseAsync(mesh,{binary:true})
writeFileSync(new URL('body.glb',import.meta.url),new Uint8Array(data))
console.log(indices.length/3,'triangles,',data.byteLength,'bytes')
