import {round} from '../agents/live.mjs'
import * as T from 'three'
import {createRoot} from 'react-dom/client'
import {Canvas,useFrame,useLoader,useThree} from '@react-three/fiber'
import {useRef,useLayoutEffect} from 'react'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import Hall from '../old/src/scenes/about/hammerschlag/hammerschlag'
import {batch} from './batch'
import {island,furniture} from './island'
import {dragon} from './bots'
import {create,move,act,beats,script,height,level} from './fort.mjs'

const $=selector=>document.querySelector(selector)
function shade(parent,w,d){
  const plane=new T.Mesh(new T.PlaneGeometry(w*1.6,d*1.65),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p; void main(){p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p; void main(){gl_FragColor=vec4(.10,.14,.08,.29*exp(-4.*dot(p,p)));}'
  }))
  plane.rotation.x=-Math.PI/2
  plane.position.y=.015
  parent.add(plane)
  return plane
}

function Arena(){
  const hall=useRef(),root=useRef(),loop=useRef()
  const {camera,gl,invalidate,size}=useThree()
  const asset=useLoader(GLTFLoader,'body.glb').scene.getObjectByName('Dragon')
  useFrame((_,dt)=>loop.current?.frame(dt))
  useLayoutEffect(()=>{
    camera.zoom=Math.min(size.width/31.8,size.height/25.6)
    camera.updateProjectionMatrix()
    if(loop.current){
      loop.current.controls.minZoom=camera.zoom*.6
      loop.current.controls.maxZoom=camera.zoom*3.2
    }
    invalidate()
  },[camera,size,invalidate])
  useLayoutEffect(()=>{
    const g=root.current
    const controls=new OrbitControls(camera,gl.domElement)
    controls.target.set(0,-2.85,0)
    controls.enableDamping=true
    controls.dampingFactor=.16
    controls.minZoom=camera.zoom*.6
    controls.maxZoom=camera.zoom*3.2
    controls.minPolarAngle=.16
    controls.maxPolarAngle=1.51
    controls.enablePan=false
    controls.update()
    controls.addEventListener('change',()=>invalidate())
    gl.shadowMap.autoUpdate=false
    gl.shadowMap.needsUpdate=true
    hall.current.traverse(m=>{
      if(!m.geometry?.attributes.position)return
      const c={'068a79':'#548e82','a0a0a0':'#90b5a9','e7d1b1':'#ffe3b6','000000':'#45585b'}[m.material.color.getHexString()]
      if(c)m.material.color.set(c)
    })
    batch(hall.current)
    island(g)
    const abyss=shade(g,17,12)
    abyss.position.y=-14.2
    const params=new URLSearchParams(location.search)
    const live=params.has('agents')
    const legacy=live&&params.has('first')
    let seed=Number(params.get('agents'))||Math.floor(Math.random()*1000000)
    let match=live?round(seed,legacy):null,summary='Live · Hiders preparing'
    if(live){
      $('#agents').href='./'
      $('#agents').textContent='Fort demo'
      $('#mode').textContent='New layout'
    }
    let world=match?.view??create(),time=0,manual=false,selected=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
    const objects=furniture(g,world.pieces)
    const dragons=world.actors.map(a=>dragon(g,a.id,shade,asset))
    if(live&&!legacy)for(const d of dragons)d.root.scale.setScalar(.86)
    const cursor=new T.Mesh(new T.RingGeometry(.78,.88,48),new T.MeshBasicMaterial({color:'#fff6b5',side:T.DoubleSide}))
    cursor.rotation.x=-Math.PI/2
    g.add(cursor)
    const pressed=new Set()
    let message='',until=0
    function reset(){
      if(live)match=round(seed,legacy)
      world=match?.view??create();time=0;until=0;pressed.clear()
      dragons.forEach((d,i)=>{d.resetPose();d.root.rotation.y=world.actors[i].heading})
      gl.shadowMap.needsUpdate=true
      invalidate()
    }
    function key(k){
      if(!manual||paused)return
      if(k==='Tab'){selected=(selected+1)%4;until=0;return}
      const command={e:'grab',l:'lock',r:'rotate'}[k]
      if(command){
        message=act(world,world.actors[selected],command)
        until=time+1.25
      }else pressed.add(k)
    }
    const normalize=e=>e.key.length===1?e.key.toLowerCase():e.key
    function down(e){
      const k=normalize(e)
      if(!manual||!['w','a','s','d','e','r','l','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))return
      e.preventDefault()
      if(!e.repeat)key(k)
    }
    const up=e=>pressed.delete(normalize(e))
    const blur=()=>pressed.clear()
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur)
    for(const b of document.querySelectorAll('aside button')){
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);key(b.dataset.key)}
      b.onlostpointercapture=()=>pressed.delete(b.dataset.key)
      b.onclick=e=>{if(!e.detail){key(b.dataset.key);pressed.delete(b.dataset.key)}}
    }
    function pause(value){
      paused=value;pressed.clear()
      $('#pause').textContent=paused?'Play':'Pause'
      invalidate()
    }
    pause(paused)
    $('#pause').onclick=()=>pause(!paused)
    $('#reset').onclick=()=>{reset();pause(false)}
    $('#mode').onclick=()=>{
      if(live){seed++;reset();pause(false);return}
      manual=!manual
      $('aside').hidden=!manual
      $('#mode').textContent=manual?'Watch demo':'Take control'
      $('#reset').textContent=manual?'Reset':'Replay'
      $('#help').textContent=manual?'WASD to move · E grab · L lock · R turn':'Drag to rotate · Scroll to zoom'
      if(!manual)reset()
      pause(false)
    }
    const dir=(a,b)=>Number(pressed.has(a)||pressed.has(b))
    function input(dt){
      const x=dir('d','ArrowRight')-dir('a','ArrowLeft')
      const z=dir('s','ArrowDown')-dir('w','ArrowUp')
      const angle=controls.getAzimuthalAngle(),c=Math.cos(angle),s=Math.sin(angle)
      const distance=dt*3.6/Math.max(1,Math.hypot(x,z))
      world.actors.forEach((a,i)=>{
        const step=i===selected?distance:0
        move(world,a,(x*c+z*s)*step,(z*c-x*s)*step,dt)
      })
    }
    function frame(delta){
      const dt=Math.min(live&&!legacy ? .125 : .05,delta)
      controls.update()
      if(!paused){
        time+=dt
        if(live&&time>=match.duration){seed++;reset()}
        if(!live&&!manual&&time>=26)reset()
        if(manual)input(dt)
        else if(live)summary=match.sample(time)
        else script(world,time,dt)
        invalidate()
      }
      const who=world.actors[selected]
      const title=live?summary:manual?(time<until?message:(who.team==='blue'?'Hider ':'Seeker ')+(1+selected%2)+(who.held?' · Holding '+(who.held.stair?'stairs':'hedge'):'')):beats.findLast(([at])=>time>=at)[1]
      if($('#status').textContent!==title)$('#status').textContent=title
      world.pieces.forEach((p,i)=>{
        const {root,icon,locks}=objects[i]
        if(root.position.x!==p.x||root.position.z!==p.z||root.rotation.y!==p.angle*Math.PI/2)gl.shadowMap.needsUpdate=true
        root.position.set(p.x,0,p.z)
        root.rotation.y=p.angle*Math.PI/2
        icon.visible=!!p.lock
        if(p.lock)icon.material=locks[p.lock]
        root.children[0].material.emissive.setHex(p.held?0x463312:0)
      })
      cursor.visible=manual
      cursor.position.set(who.x,who.y+.032,who.z)
      world.actors.forEach((a,i)=>{
        const d=dragons[i]
        const elapsed=paused?0:dt
        const climbing=world.pieces.find(p=>p.stair&&Math.abs(a.x-p.x)<p.w/2&&Math.abs(a.z-p.z)<p.d/2)
        let y=a.y
        if(climbing&&a.y<=level(climbing,a.x,a.z)+.001){
          const along=[climbing.z-a.z,climbing.x-a.x,a.z-climbing.z,a.x-climbing.x][climbing.angle]
          y=Math.min(height,(along+1.8)*height/3.6+.14)
        }
        d.root.position.set(a.x,y,a.z)
        d.heading=a.heading
        d.caught=!manual&&time>=23.2&&!d.seeker
        // Cap the running cadence instead of cycling the paws five times per second.
        const gait=live&&!legacy?Math.min(a.speed,3.65):a.speed
        d.pose(time,elapsed,gait,!manual&&time>=23.2&&d.seeker,!manual&&time<(live?2:12.5)&&d.seeker,!live&&!manual&&!d.seeker&&time>=12.3&&time<21)
        if(climbing){
          const tilt=.38*Math.cos(a.heading-climbing.angle*Math.PI/2)
          d.back.rotation.x+=tilt
          for(const paw of d.paws)paw.position.y-=tilt*paw.position.z
        }
        d.shadow.visible=!climbing
      })
    }
    loop.current={frame,controls}
    return ()=>{controls.dispose();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur)}
  },[camera,gl,invalidate,asset])
  return <>
    <hemisphereLight args={['#fff9ed','#f2e9dd',1.92]}/>
    <directionalLight position={[-9,23,12]} intensity={2.05} color="#fff3df" castShadow shadow-mapSize={[1024,1024]}
      shadow-camera-left={-18} shadow-camera-right={18} shadow-camera-top={18} shadow-camera-bottom={-18}
      shadow-normalBias={.026} shadow-radius={3} shadow-blurSamples={6}/>
    <group ref={hall}><Hall position={[0,.435,-8.94]} scale={[.145,.145,.145]}/></group>
    <group ref={root}/>
  </>
}
createRoot(document.querySelector('#scene')).render(
  <Canvas orthographic frameloop="demand" shadows="variance" dpr={[1,1.65]}
    camera={{position:[10,20,39],near:.1,far:110}} gl={{antialias:true}}>
    <Arena/>
  </Canvas>
)
