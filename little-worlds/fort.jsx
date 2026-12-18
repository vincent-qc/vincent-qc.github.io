import {courtyard,fountain} from './quad'
import {layouts} from '../agents/build/layouts.mjs'
import {builderRound} from '../agents/build/policy.mjs'
import {openRound} from '../agents/recurrent/open-replay.mjs'
import {neuralRound} from '../agents/recurrent/replay.mjs'
import {round} from '../agents/live.mjs'
import * as T from 'three'
import {createRoot} from 'react-dom/client'
import {Canvas,useFrame,useLoader,useThree} from '@react-three/fiber'
import {useRef,useLayoutEffect} from 'react'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import Hall from '../old/src/scenes/about/hammerschlag/hammerschlag'
import {batch} from './batch'
import {island,furniture,stoneWalls} from './island'
import {dragon} from './bots'
import {physics,local} from './physics.mjs'
import {create,beats,script,height,level} from './fort.mjs'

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

const query=new URLSearchParams(location.search)
const liveScale=.98
const building=query.has('build')
const modes=['mixed','ring','scatter','rows','hall','clusters','lanes','quad']
const layoutName=query.get('layout')||(query.has('scatter')?'scatter':'ring')
const mode=modes.includes(layoutName)?layoutName:'ring'
const stageFor=seed=>mode==='mixed'?6+Math.abs(Math.floor(seed))%5:4+modes.indexOf(mode)
const trained=building||query.has('agents')&&!query.has('first')&&!query.has('linear')
const openPolicy=trained&&query.has('open')&&!query.has('previous')
function LearnedArena(){
  const file=building?(mode==='quad'?(query.has('solo')?'fountain.json':'team.json'):'placement.json'):openPolicy?(query.has('scratch')?'open.bin':'bootstrap.bin'):'actors.bin'
  const weights=useLoader(T.FileLoader,file,loader=>loader.setResponseType('arraybuffer'))
  return <Arena weights={building?JSON.parse(new TextDecoder().decode(weights)):weights}/>
}
function Arena({weights}){
  const hall=useRef(),root=useRef(),loop=useRef()
  const {camera,gl,invalidate,size}=useThree()
  const asset=useLoader(GLTFLoader,'body.glb').scene.getObjectByName('Dragon')
  useFrame((_,dt)=>loop.current?.frame(dt))
  useLayoutEffect(()=>{
    camera.zoom=Math.min(size.width/31.8,size.height/25.6)*(building&&mode==="quad"?11/12.5:1)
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
    const isQuad=building&&mode==="quad"
    island(g,isQuad)
    const water=isQuad?fountain(g):null
    const updatePillars=isQuad?courtyard(g):null
    const abyss=shade(g,17,12)
    abyss.position.y=-14.2
    const params=query
    const live=building||params.has('agents')
    const preview=!live&&params.has('physics')
    const joining=preview&&params.get('physics')==='join'
    if(preview){
      $('#physics').href='./'
      $('#physics').textContent='Fort demo'
      if(joining){
        $('#joins').href='?physics'
        $('#joins').textContent='Physics'
      }
    }
    const legacy=live&&params.has('first')
    let seed=Number(params.get(building?'build':'agents'))||Math.floor(Math.random()*1000000)
    const newRound=()=>building?builderRound(seed,weights,stageFor(seed)):openPolicy?openRound(seed,weights):trained?neuralRound(seed,weights,params.has('open')):round(seed,legacy)
    let match=live?newRound():null,summary='Live · Hiders preparing'
    if(trained){
      $('#help').textContent='Recurrent PPO · 2 vs 2'
      $('#joins').textContent=params.has('open')?'Fort layouts':'Open layouts'
      $('#joins').href=params.has('open')?'?agents':'?agents&open'
    }
    if(building){
      $('#help').textContent='2 hiders · 1 seeker · 30s search'
      $('#scene').setAttribute('aria-label','Two blue dragons building cover with movable hedges against one orange seeker')
      const picker=document.createElement('select')
      picker.id='layout'
      picker.setAttribute('aria-label','Hedge layout')
      for(const [i,name] of modes.entries())picker.add(new Option(i?layouts[i+4]:'Mixed layouts',name))
      picker.value=mode
      picker.onchange=()=>{location.search='?build='+seed+'&layout='+picker.value}
      $('#joins').replaceWith(picker)
      $('#physics').href='?agents&open'
      $('#physics').textContent='Open play'
    }
    if(live){
      $('#agents').href='./'
      $('#agents').textContent='Fort demo'
      $('#mode').textContent='New layout'
    }
    let world=match?.view??create(),time=0,manual=false,selected=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches
    let sim
    function enablePhysics(){
      if(sim)return
      // Passing control from a scripted frame releases its kinematic grips.
      for(const a of world.actors)if(a.held){a.held.held=null;a.held=null}
      sim=physics(world)
    }
    function setupPreview(){
      if(joining){
        world.pieces[3].x=-5.1
        world.pieces[5].x=-8.4
        Object.assign(world.actors[0],{x:-5.1,z:5.95,heading:Math.PI})
      }else Object.assign(world.actors[0],{x:-5.4,z:-.35,heading:-Math.PI/2})
      enablePhysics()
      if(!manual)sim.action(world.actors[0],'grab')
    }
    if(preview)setupPreview()
    // Geometry uses the canonical dimensions. A randomized world may already
    // have exchanged width and depth to describe its rotated collision box.
    const objects=furniture(g,building?Array.from({length:isQuad?8:5},()=>({w:5,d:isQuad ? .95 : .8})):create().pieces)
    const wedge=isQuad?furniture(g,world.ramps)[0]:null
    const updateStones=building?stoneWalls(g,isQuad?8:4):null
    function syncLayout(){
      updateStones?.(world.stones)
      updatePillars?.(world.stones)
      if(isQuad)objects.forEach((obj,i)=>{obj.visible=i<world.pieces.length})
    }
    syncLayout()
    const dragons=world.actors.map(a=>dragon(g,a.id,shade,asset))
    for(const d of dragons)d.root.scale.setScalar(sim||live&&!legacy ? liveScale : 1.05)
    const cursor=new T.Mesh(new T.RingGeometry(.78,.88,48),new T.MeshBasicMaterial({color:'#fff6b5',side:T.DoubleSide}))
    cursor.rotation.x=-Math.PI/2
    g.add(cursor)
    const pressed=new Set()
    let message='',until=0
    function reset(){
      if(live)match=newRound()
      world=match?.view??create();time=0;until=0;pressed.clear()
      syncLayout()
      sim=null
      if(preview)setupPreview()
      else if(manual)enablePhysics()
      dragons.forEach((d,i)=>{d.resetPose();d.root.scale.setScalar(sim||live&&!legacy ? liveScale : 1.05);d.root.rotation.y=world.actors[i].heading})
      gl.shadowMap.needsUpdate=true
      invalidate()
    }
    function key(k){
      if(!manual||paused)return
      if(k==='Tab'){sim.release(world.actors[selected]);selected=(selected+1)%4;until=0;return}
      const command={e:'grab',l:'lock'}[k]
      if(command){
        message=sim.action(world.actors[selected],command)
        until=time+1.25
      }else pressed.add(k)
    }
    const normalize=e=>e.key.length===1?e.key.toLowerCase():e.key
    function down(e){
      const k=normalize(e)
      if(!manual||!['w','a','s','d','e','q','r','l','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))return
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
      if(manual)enablePhysics()
      $('aside').hidden=!manual
      $('#mode').textContent=manual?'Watch demo':'Take control'
      $('#reset').textContent=manual?'Reset':'Replay'
      $('#help').textContent=manual?'WASD move · E grab · Q/R turn while held · L lock':'Drag to rotate · Scroll to zoom'
      if(!manual)reset()
      pause(false)
    }
    const dir=(a,b)=>Number(pressed.has(a)||pressed.has(b))
    function input(dt){
      const x=dir('d','ArrowRight')-dir('a','ArrowLeft')
      const z=dir('s','ArrowDown')-dir('w','ArrowUp')
      const angle=controls.getAzimuthalAngle(),c=Math.cos(angle),s=Math.sin(angle)
      const speed=4.6/Math.max(1,Math.hypot(x,z))
      sim.step(dt,{[selected]:{x:(x*c+z*s)*speed,z:(z*c-x*s)*speed,turn:Number(pressed.has('r'))-Number(pressed.has('q'))}})
    }
    function showcase(dt){
      if(joining){
        // Split frames at the release so a slow frame cannot miss the join.
        const elapsed=t=>Math.max(0,Math.min(1.14,t-.6))
        const pull=elapsed(time)-elapsed(time-dt)
        if(pull>0)sim.step(pull,{0:{x:3.6}})
        if(time>=1.74&&world.actors[0].held){
          summary=sim.action(world.actors[0],'grab')
        }else if(time<1.74)summary='Lining up the hedges'
        if(time>=2.45&&!world.pieces[3].lock)summary=sim.action(world.actors[0],'lock')
        sim.step(Math.max(0,dt-pull))
        return
      }
      if(time>=2.64)sim.release(world.actors[0])
      const pull=time>.7&&time<2.45
      sim.step(dt,{0:{x:pull?3.8:0,z:pull ? .35 : 0,turn:time>1.95&&time<2.64?1:0}})
      summary=time<.7?'Grabbing the end':time<1.95?'Pulling the hedge':time<2.64?'Turning the hedge':'Released · coasting to rest'
    }
    function frame(delta){
      const dt=Math.min(live&&!legacy ? .125 : .05,delta)
      controls.update()
      if(!paused){
        time+=dt
        if(live&&time>=match.duration){seed++;reset()}
        if(!live&&!manual&&time>=(preview?5.3:26))reset()
        if(manual)input(dt)
        else if(preview)showcase(dt)
        else if(live)summary=match.sample(time)
        else script(world,time,dt)
        invalidate()
      }
      water?.(time,!!world.fountain)
      const who=world.actors[selected]
      if(sim)for(const d of dragons)d.root.scale.setScalar(liveScale)
      const title=live||(preview&&!manual)?summary:manual?(time<until?message:(who.team==='blue'?'Hider ':'Seeker ')+(1+selected%2)+(who.held?' · Holding '+(who.held.stair?'stairs':'hedge'):'')):beats.findLast(([at])=>time>=at)[1]
      if($('#status').textContent!==title)$('#status').textContent=title
      if(wedge){
        const p=world.ramps[0]
        if(wedge.position.x!==p.x||wedge.position.z!==p.z||wedge.rotation.y!==p.yaw)gl.shadowMap.needsUpdate=true
        wedge.position.set(p.x,0,p.z)
        wedge.rotation.y=p.yaw
      }
      world.pieces.forEach((p,i)=>{
        const root=objects[i]
        if(building)root.children[0].scale.x=p.width/5
        const yaw=p.yaw??p.angle*Math.PI/2
        if(root.position.x!==p.x||root.position.z!==p.z||root.rotation.y!==yaw)gl.shadowMap.needsUpdate=true
        root.position.set(p.x,0,p.z)
        root.rotation.y=yaw
        root.children[0].material.emissive.setHex(p.held?0x463312:0)
      })
      cursor.visible=manual
      cursor.position.set(who.x,who.y+.032,who.z)
      world.actors.forEach((a,i)=>{
        const d=dragons[i]
        const elapsed=paused?0:dt
        const climbing=world.ramps?.find(p=>local(p,a).gap===0)??world.pieces.find(p=>p.stair&&(sim||trained?local(p,a).gap===0:Math.abs(a.x-p.x)<p.w/2&&Math.abs(a.z-p.z)<p.d/2))
        let y=a.y
        if(climbing&&!climbing.wedge&&(sim||trained||a.y<=level(climbing,a.x,a.z)+.001)){
          const along=sim||trained?-local(climbing,a).z:[climbing.z-a.z,climbing.x-a.x,a.z-climbing.z,a.x-climbing.x][climbing.angle]
          y=Math.max(a.y-.16,Math.min(height,(along+1.8)*height/3.6+.14))
        }
        d.root.position.set(a.x,y,a.z)
        d.heading=a.heading
        d.caught=building?!!a.found:(!manual&&time>=23.2||trained&&summary.startsWith('Seeker'))&&!d.seeker
        // Cap the running cadence instead of cycling the paws five times per second.
        const gait=live&&!legacy?Math.min(a.speed,3.65):a.speed
        d.pose(time,elapsed,gait,(!live&&!manual&&time>=23.2||trained&&summary.startsWith('Seeker'))&&d.seeker,
          !manual&&(trained?summary.startsWith('Building'):time<(live?2:12.5))&&d.seeker,
          !d.seeker&&(trained?summary.startsWith('Cover ready'):!live&&!manual&&time>=12.3&&time<21))
        if(climbing&&!a.found){
          const tilt=(climbing.wedge ? .7 : .38)*Math.cos(a.heading-(climbing.yaw??climbing.angle*Math.PI/2))
          d.back.rotation.x+=tilt
          for(const paw of d.paws)paw.position.y-=tilt*paw.position.z
        }
        d.shadow.visible=!climbing
      })
    }
    loop.current={frame,controls}
    return ()=>{controls.dispose();window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur)}
  },[camera,gl,invalidate,asset,weights])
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
    {trained?<LearnedArena/>:<Arena/>}
  </Canvas>
)
