import * as T from 'three'

export function earth(g){
  let seed=46
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  // Uneven strata share their rim vertices. The four sides taper to one tip.
  const layers=[[11.74,-.18,0],[11.72,-.96,0],[11.38,-1.48,.14],[10.34,-3.15,.54],
    [8.5,-4.75,.73],[6,-6.82,.83],[3.7,-8.43,.69],[1.66,-10.12,.49],[0,-12.12,0]]
  const colors=["#b1daf2","#7994ac","#637d96","#586a80","#506277","#43546a","#435166","#34465a"]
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
}
