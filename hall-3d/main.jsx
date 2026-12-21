import {createRoot} from 'react-dom/client'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import {useLayoutEffect,useRef} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {MeshSurfaceSampler} from 'three/examples/jsm/math/MeshSurfaceSampler.js'
import Hall from '../old/src/scenes/about/hammerschlag/hammerschlag'

const rand=Math.random
const normal=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand())
function sample(root){
  root.updateMatrixWorld(true)
  const pos=[], seed=[], ink=[]
  const p=new T.Vector3(), n=new T.Vector3(), light=new T.Vector3(-.65,.85,.55).normalize()
  root.traverse(m=>{
    if(!m.geometry?.attributes.position) return
    // Sparse contour samples keep the columns and step edges legible.
    const edges=new T.EdgesGeometry(m.geometry,27)
    const verts=edges.attributes.position
    const a=new T.Vector3(), b=new T.Vector3()
    for(let j=0;j<verts.count;j+=2){
      a.fromBufferAttribute(verts,j).applyMatrix4(m.matrixWorld)
      b.fromBufferAttribute(verts,j+1).applyMatrix4(m.matrixWorld)
      const total=Math.ceil(a.distanceTo(b)*3)
      for(let k=0;k<total;k++){
        p.lerpVectors(a,b,(k+rand())/total)
        pos.push(p.x,p.y,p.z)
        seed.push(normal(),normal(),normal())
        ink.push(.65)
      }
    }
    edges.dispose()
    const sampler=new MeshSurfaceSampler(m).build()
    const area=sampler.distribution.at(-1)
    const shade=1-m.material.color.getRGB(new T.Color(),T.SRGBColorSpace).r
    const count=Math.ceil(area*(10+shade*6))
    for(let i=0;i<count;i++){
      sampler.sample(p,n)
      p.applyMatrix4(m.matrixWorld)
      n.transformDirection(m.matrixWorld)
      pos.push(p.x,p.y,p.z)
      seed.push(normal(),normal(),normal())
      ink.push((.24+.68*shade+.27*(1-n.dot(light)))*(.6+.4*rand()))
    }
  })
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('seed',new T.Float32BufferAttribute(seed,3))
  g.setAttribute('ink',new T.Float32BufferAttribute(ink,1))
  return g
}

const vertexShader=`
attribute vec3 seed;
attribute float ink;
uniform float phase,clock,spread,dotSize;
uniform vec2 cursor;
uniform sampler2D depthMap;
varying float alpha;
void main(){
  vec4 dest=projectionMatrix*modelViewMatrix*vec4(position,1.);
  vec3 ndc=dest.xyz/dest.w;
  float depth=texture2D(depthMap,ndc.xy*.5+.5).x;
  float hidden=smoothstep(.00004,.00055,ndc.z*.5+.5-depth);
  float t=smoothstep(0.,1.,phase);
  float local=1.-smoothstep(0.,6.5,length((ndc.xy-cursor)/vec2(projectionMatrix[0][0],projectionMatrix[1][1])));
  vec3 noise=seed*vec3(24.,17.,21.);
  vec3 p=mix(noise,position,t);
  p+=sin(seed.yzx*3.+phase*7.)*sin(phase*3.14159)*3.;
  p+=seed*local*spread*4.5*t;
  p+=.038*sin(seed.zxy*9.+clock*vec3(1.4,1.8,1.1));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  gl_PointSize=dotSize*(.8+.22*min(abs(seed.x),2.));
  alpha=ink*mix(.16,1.,t*t)*(1.-hidden*smoothstep(.14,.94,t));
}`
const fragmentShader=`
varying float alpha;
void main(){
  float radius=length(gl_PointCoord-.5);
  gl_FragColor=vec4(.055,.06,.058,alpha*(1.-smoothstep(.24,.5,radius)));
}`

function Study(){
  const hall=useRef(), state=useRef()
  const {camera,gl,scene}=useThree()
  useLayoutEffect(()=>{
    const model=hall.current
    const depth=new T.WebGLRenderTarget(1536,1536)
    depth.depthTexture=new T.DepthTexture(1536,1536)
    const mask=new T.MeshBasicMaterial({side:T.DoubleSide})
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    const slider=document.querySelector('#progress')
    const u={phase:{value:reduced?1:0},clock:{value:0},spread:{value:0},cursor:{value:new T.Vector2()},depthMap:{value:depth.depthTexture},dotSize:{value:3}}
    const dots=new T.Points(sample(model),new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader,transparent:true,depthWrite:false}))
    dots.frustumCulled=false
    scene.add(dots)
    const el=gl.domElement, orbit=new OrbitControls(camera,el)
    orbit.enableDamping=true
    orbit.enablePan=false
    orbit.minPolarAngle=.24
    orbit.maxPolarAngle=1.72
    orbit.minZoom=.65
    orbit.maxZoom=3
    orbit.saveState()
    const s=state.current={orbit,depth,mask,dots,u,slider,playing:!reduced,hover:false,reduced,dirty:true}
    orbit.addEventListener('change',()=>s.dirty=true)
    const move=e=>{
      if(e.buttons||e.pointerType==='touch'){s.hover=false;return}
      const r=el.getBoundingClientRect()
      u.cursor.value.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height)
      s.hover=true
    }
    const leave=()=>s.hover=false
    el.onpointermove=move
    el.onpointerdown=el.onpointerleave=leave
    document.querySelector('#reset').onclick=()=>orbit.reset()
    document.querySelector('#replay').onclick=()=>{u.phase.value=0;s.playing=true}
    slider.oninput=()=>{s.playing=false;u.phase.value=+slider.value/1000}
    return ()=>{scene.remove(dots);dots.geometry.dispose();dots.material.dispose();orbit.dispose();depth.dispose();mask.dispose()}
  },[gl,scene,camera])
  useFrame(({size},dt)=>{
    const s=state.current
    if(!s)return
    const {u,depth,mask,dots,orbit}=s
    const zoom=Math.min(size.width/80,size.height/54)
    if(zoom!==s.zoom){
      s.zoom=zoom
      camera.left=-size.width/(2*zoom);camera.right=-camera.left
      camera.top=size.height/(2*zoom);camera.bottom=-camera.top
      camera.updateProjectionMatrix()
      s.dirty=true
    }
    orbit.update()
    if(s.playing){
      u.phase.value=Math.min(1,u.phase.value+Math.min(dt,.1)/4)
      if(u.phase.value===1)s.playing=false
    }
    s.slider.value=Math.round(1000*u.phase.value)
    if(!s.reduced)u.clock.value+=dt
    u.spread.value+=((s.hover?1:0)-u.spread.value)*(1-Math.exp(-dt*7))
    u.dotSize.value=gl.getPixelRatio()*Math.max(1.3,.235*zoom*camera.zoom)
    // A depth-only reference hides samples inside the building from this viewpoint.
    if(s.dirty){
      dots.visible=false
      hall.current.visible=true
      scene.overrideMaterial=mask
      gl.setRenderTarget(depth)
      gl.render(scene,camera)
      gl.setRenderTarget(null)
      scene.overrideMaterial=null
      hall.current.visible=false
      dots.visible=true
      s.dirty=false
    }
    gl.render(scene,camera)
  },1)
  return <group ref={hall}><Hall position={[0,-11,11]} scale={[1,1,1]}/></group>
}

createRoot(document.getElementById('scene')).render(
  <Canvas orthographic camera={{position:[34,29,94],near:1,far:230,manual:true}} dpr={[1,2]}>
    <Study/>
  </Canvas>
)
