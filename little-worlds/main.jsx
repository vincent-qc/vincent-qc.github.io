import * as T from 'three'
import {createRoot} from 'react-dom/client'
import {Canvas,useThree,useFrame,useLoader} from '@react-three/fiber'
import {useLayoutEffect,useRef} from 'react'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {ramp,width,halfRun,rampZ} from './ramp'
import {sequence,stage} from './sequence'
import {game} from './play'
import {batch} from './batch'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import Hall from '../old/src/scenes/about/hammerschlag/hammerschlag'
import {spread,halfWidth,halfDepth,limitX,limitZ} from './dimensions'
import {place} from './places'
import {group,gpu,books,die,pencil,mug,keyboard} from './models'

const objects=[
  ['Graphics card',gpu,2.85,1.52],['Coffee',mug,1.95,1.26],
  ['Textbooks',books,2.12,1.66],['Die',die,1.26,1.26],
  ['Pencil',pencil,3.78,.48],['Keyboard',keyboard,2.8,1.34],
  ['Ramp',ramp,halfRun*2,width]
]
const slots=[[-5.35,.85,-.11],[.05,.32,.15],[4.74,.74,-.33],
             [-4.22,3.85,-.23],[-.05,4.55,-.12],[4.86,3.76,.07]]
const label=document.querySelector('#label'), caption=label.textContent
const shuffle=document.querySelector('#shuffle')
const params=new URLSearchParams(location.search)
const sf=params.get('place')==='sf'
const fixedDemo=!params.has('free')
const closeup=fixedDemo&&params.has('ramp')
const link=(isBay,free)=>'./gallery.html?place='+(isBay?'sf':'cmu')+(free?'&free':'')
for(const a of document.querySelectorAll('#places a')){
  const isBay=a.dataset.place==='sf'
  a.href=link(isBay,!fixedDemo)+(closeup?'&ramp':'')
  if(isBay===sf)a.setAttribute('aria-current','page')
}
const rampLink=document.querySelector('#ramp')
rampLink.href=link(sf,false)+(closeup?'':'&ramp')
rampLink.textContent=closeup?'Full round':'Ramp close-up'
document.querySelector('#mode').href=link(sf,fixedDemo)
if(fixedDemo){
  if(closeup)label.textContent='Wooden ramp'
  shuffle.textContent='Replay'
  document.querySelector('#help').textContent='Drag to rotate · Scroll to zoom'
  document.querySelector('#scene').setAttribute('aria-label',closeup?'A dragon crossing a wooden ramp':'A looping hide-and-seek scene with four dragons')
}else{
  const mode=document.querySelector('#mode')
  mode.textContent='Watch demo'
}
const V=T.Vector3

// Oriented ground footprints, with separate rectangles for the hall and its portico.
function bounds(x,z,w,d,a){
  const c=Math.cos(a),s=Math.sin(a)
  return {x,z,axis:[[c,-s],[s,c]],half:[w/2,d/2]}
}
function extent(b,x,z){
  return b.axis.reduce((r,[u,v],i)=>r+b.half[i]*Math.abs(u*x+v*z),0)
}
function overlaps(a,b){
  return [...a.axis,...b.axis].every(([x,z])=>
    Math.abs((a.x-b.x)*x+(a.z-b.z)*z)<extent(a,x,z)+extent(b,x,z)+.09)
}
function shade(root,w,d,x=0,z=0){
  const plane=new T.Mesh(new T.PlaneGeometry(w*1.6,d*1.65),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p; void main(){p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p; void main(){vec2 q=max(abs(p)-.26,0.);gl_FragColor=vec4(.18,.13,.07,.24*exp(-9.*dot(q,q)));}'
  }))
  plane.rotation.x=-Math.PI/2
  plane.position.set(x,.008,z)
  root.add(plane)
  return plane
}
function Scene(){
  const template=useLoader(GLTFLoader,"./body.glb").scene.getObjectByName("Dragon")
  const hall=useRef(), root=useRef()
  const {camera,gl,invalidate,size,setDpr}=useThree()
  const runtime=useRef()
  const portrait=useRef(null)
  useFrame((_,dt)=>{
    const s=runtime.current
    if(!s)return
    if(!s.paused){
      s.game.tick(Math.min(dt,.05))
      invalidate()
    }
    if(s.controls.enabled)s.controls.update()
    // Adapt resolution only after sustained fast or slow frames.
    if(dt<.08){
      s.elapsed+=dt
      s.frames++
      if(s.frames>=60){
        const ms=s.elapsed*1000/s.frames
        const cap=Math.min(devicePixelRatio,1.75)
        const next=Math.min(cap,Math.max(1,s.dpr+(ms>19?-.25:ms<17?.25:0)))
        if(next!==s.dpr)setDpr(s.dpr=next)
        s.elapsed=s.frames=0
      }
    }
  })
  useLayoutEffect(()=>{
    const narrow=size.height>size.width*1.18
    if(portrait.current!==narrow){
      portrait.current=narrow
      if(closeup)camera.position.set(2,7,24+rampZ)
      else if(narrow)camera.position.set(-18,31,1.2)
      else camera.position.set(4,20,26)
      runtime.current?.controls.update()
    }
    const fit=closeup?Math.min(size.width/11.8,size.height/6.5):narrow?Math.min(size.width/22.2,size.height/27):Math.min(size.width/29.8,size.height/17.6)
    document.querySelector('#help').textContent=narrow?'Drag to rotate · Pinch to zoom':fixedDemo?'Drag to rotate · Scroll to zoom':'Drag a keepsake to move it · Drag the ground to rotate'
    camera.zoom=fit
    if(runtime.current){
      runtime.current.controls.minZoom=fit*.66
      runtime.current.controls.maxZoom=fit*2.4
    }
    camera.updateProjectionMatrix()
    invalidate()
  },[camera,size,invalidate])
  useLayoutEffect(()=>{
    const arena=root.current
    const el=gl.domElement
    const controls=new OrbitControls(camera,el)
    controls.enablePan=false
    controls.touches.TWO=T.TOUCH.DOLLY_ROTATE
    controls.minZoom=camera.zoom*.66
    controls.maxZoom=camera.zoom*2.4
    controls.zoomSpeed=.65
    controls.target.set(0,closeup?1.25:.2,closeup?rampZ:0)
    controls.minPolarAngle=.38
    controls.maxPolarAngle=1.25
    controls.update()
    controls.enableDamping=true
    controls.dampingFactor=.17
    controls.addEventListener('change',()=>invalidate())
    gl.shadowMap.autoUpdate=false
    runtime.current={controls,dpr:gl.getPixelRatio(),frames:0,elapsed:0}
    const palette={'068a79':'#548e82','a0a0a0':'#90b5a9','e7d1b1':'#ffe3b6','d3d3d3':'#dfd5c4','000000':'#45585b'}
    hall.current.traverse(m=>{
      if(!m.geometry?.attributes.position)return
      m.castShadow=m.receiveShadow=true
      const c=palette[m.material.color.getHexString()]
      if(c)m.material.color.set(c)
      m.material.roughness=.85
      m.material.metalness=0
    })
    batch(hall.current)
    hall.current.visible=!sf
    place(arena,sf)
    shade(arena,6.2,2.35,-3.52*spread,-3.44*spread)
    shade(arena,2.4,2,-3.52*spread,-3.44*spread+1.88)
    const baseShade=group(arena,0,-.65,0)
    shade(baseShade,halfWidth*2,halfDepth*2)
    const fixed=[
      bounds(-3.52*spread,-3.44*spread,6.12,2.33,0),
      bounds(-3.52*spread,-3.44*spread+1.88,2.32,2.04,0),
      bounds(-10.87,-5.6,2.25,3.16,0),
      sf ? bounds(5.04*spread,-4.72*spread,8.5*spread,6.46*spread,-.32)
         : bounds(3.55*spread,-2.97*spread,6.6,1.9,-.32)
    ]
    if(!sf)fixed.push(bounds(10.9,-6.1,1.95,2.56,0))
    const items=objects.map(([name,build,w,d])=>{
      const mesh=group(arena)
      const model=group(mesh)
      build(model)
      const scale=build===ramp?1:1.16
      mesh.scale.setScalar(scale)
      if(closeup && build!==ramp)mesh.visible=false
      batch(model)
      shade(mesh,w,d)
      return {mesh,model,name,w:w*scale,d:d*scale}
    })
    function layout(random){
      const order=random?slots.slice():stage
      if(random)for(let i=order.length-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1))
        ;[order[i],order[j]]=[order[j],order[i]]
      }
      items.forEach((o,i)=>{
        const [x,z,a]=i===6?[0,rampZ/spread,0]:order[i]
        const angle=a+(random&&i!==6?(Math.random()-.5)*.12:0)
        o.mesh.rotation.y=angle
        o.mesh.position.set(x*spread,0,z*spread)
        o.bound=bounds(x*spread,z*spread,o.w,o.d,angle)
      })
      gl.shadowMap.needsUpdate=true
      invalidate()
    }
    layout(!fixedDemo)
    const s=runtime.current
    s.game=fixedDemo?sequence(arena,shade,template,closeup):game(arena,shade,template,()=>[...fixed,...items.map(o=>o.bound)])
    const pause=document.querySelector('#pause')
    function toggle(paused){
      s.paused=paused
      pause.textContent=paused?'Play':'Pause'
      invalidate()
    }
    s.game.tick(closeup ? .28 : 0)
    toggle(matchMedia('(prefers-reduced-motion: reduce)').matches)
    pause.onclick=()=>toggle(!s.paused)
    if(fixedDemo){
      el.style.cursor='grab'
      shuffle.onclick=()=>{s.game.reset();toggle(false)}
      return ()=>{controls.dispose();arena.clear()}
    }
    const ray=new T.Raycaster(), ground=new T.Plane(new V(0,1,0),0)
    const hit=new V(), offset=new V()
    let held=null
    function pick(e){
      const r=el.getBoundingClientRect()
      ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera)
      ray.ray.intersectPlane(ground,hit)
      if(held)return held
      let obj=ray.intersectObjects(items.map(o=>o.model),true)[0]?.object
      while(obj&&obj.parent?.parent!==arena)obj=obj.parent
      return items.find(o=>o.model===obj)
    }
    function down(e){
      if(held||e.button!==0)return
      held=pick(e)
      if(!held)return
      e.stopImmediatePropagation()
      controls.enabled=false
      el.setPointerCapture(e.pointerId)
      offset.subVectors(held.mesh.position,hit)
      el.style.cursor='grabbing'
      label.textContent=held.name
    }
    function move(e){
      if(!held && e.buttons)return
      const o=pick(e)
      if(!held){
        el.style.cursor=o?'grab':'default'
        if(label.textContent!==(o?.name||caption))label.textContent=o?.name||caption
        return
      }
      const p=hit.add(offset), b=o.bound
      for(const axis of ['x','z']){
        const limit=axis==='x'?limitX-extent(b,1,0):limitZ-extent(b,0,1)
        const target=T.MathUtils.clamp(p[axis],-limit,limit)
        // Sweep in small steps to avoid jumping through skinny objects.
        const n=Math.ceil(Math.abs(target-b[axis])/.12)
        if(!n)continue
        const step=(target-b[axis])/n
        for(let i=0;i<n;i++){
          b[axis]+=step
          if(s.game.occupied(b)||fixed.some(f=>overlaps(f,b))||items.some(t=>t!==o&&overlaps(t.bound,b))){
            b[axis]-=step
            break
          }
        }
      }
      if(b.x===o.mesh.position.x && b.z===o.mesh.position.z)return
      o.mesh.position.set(b.x,0,b.z)
      s.game.refresh()
      gl.shadowMap.needsUpdate=true
      invalidate()
    }
    function release(){
      held=null
      controls.enabled=true
      el.style.cursor='default'
      label.textContent=caption
    }
    el.addEventListener('pointerdown',down,true)
    el.onpointermove=move
    el.onpointerup=el.onpointercancel=el.onlostpointercapture=release
    el.onpointerleave=()=>{if(!held)label.textContent=caption}
    shuffle.onclick=()=>{release();layout(true);s.game.reset();s.game.tick(0)}
    return ()=>{controls.dispose();el.removeEventListener('pointerdown',down,true);arena.clear()}
  },[camera,gl,invalidate,template])
  return <>
    <hemisphereLight args={['#fff9ed','#e1e6ed',1.9]}/>
    <directionalLight position={[-6,12,7]} intensity={2.1} color="#fff3df" castShadow
      shadow-mapSize={[1024,1024]} shadow-camera-left={-17} shadow-camera-right={17}
      shadow-camera-top={17} shadow-camera-bottom={-17} shadow-normalBias={.019} shadow-radius={3} shadow-blurSamples={6}/>
    <mesh position-y={-.65} rotation-x={-Math.PI/2} receiveShadow>
      <planeGeometry args={[80,80]}/>
      <shadowMaterial color="#695f58" opacity={.19} transparent/>
    </mesh>
    <group ref={hall}><Hall position={[-3.52*spread,.3,-3.44*spread+2.1]} scale={[.1,.1,.1]}/></group>
    <group ref={root}/>
  </>
}
createRoot(document.querySelector('#scene')).render(
  <Canvas orthographic frameloop="demand" shadows="variance" dpr={[1,1.75]}
    camera={{position:[4,20,26],near:.1,far:100}} gl={{antialias:true}}>
    <Scene/>
  </Canvas>
)
