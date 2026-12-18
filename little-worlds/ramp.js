import * as T from 'three'
import {box} from './models'
import {spread} from './dimensions'

// Both the wooden profile and paw placement use these world-space measurements.
export const rampZ=2.48*spread
export const halfRun=3.15, halfDeck=.65, rise=1.45, width=2.04
const slope=rise/(halfRun-halfDeck)
export function surface(x){
  const edge=halfRun-Math.abs(x)
  return Math.max(0,Math.min(rise,edge*slope))
}
export function ramp(g){
  const profile=new T.Shape()
  profile.moveTo(-halfRun,0)
  profile.lineTo(-halfDeck,rise)
  profile.lineTo(halfDeck,rise)
  profile.lineTo(halfRun,0)
  profile.closePath()
  const end=new T.ExtrudeGeometry(profile,{depth:width,bevelEnabled:false})
  const block=new T.Mesh(end,new T.MeshStandardMaterial({color:'#c78c54'}))
  block.position.z=-width/2
  g.add(block)
  const angle=Math.atan(slope)
  // Maple treads and painted edging.
  for(const side of [-1,1]){
    const step=(halfRun-halfDeck)/8
    for(let i=0;i<8;i++){
      const x=side*(halfDeck+step*(i+.5))
      box(g,i%2?'#f4cf91':'#edc184',x,surface(x)+.008,0,step/Math.cos(angle)-.009,.046,width+.025,.012).rotation.z=-side*angle
    }
    for(const z of [-1,1]){
      box(g,'#42897c',side*(halfRun+halfDeck)/2,rise/2+.038,z*width/2,
        (halfRun-halfDeck)/Math.cos(angle),.108,.099,.025).rotation.z=-side*angle
    }
    box(g,'#42897c',0,rise+.038,side*width/2,halfDeck*2+.04,.108,.099,.022)
    for(const x of [-1.45,0,1.45]){
      const stud=new T.Mesh(new T.CylinderGeometry(.075,.075,.035,12),new T.MeshStandardMaterial({color:'#ffe1a1'}))
      stud.position.set(x,surface(x)*.52,side*width/2)
      stud.rotation.x=Math.PI/2
      g.add(stud)
    }
  }
  box(g,'#f6d79d',0,rise+.008,0,halfDeck*2,.048,width)
}

// The dragon travels towards -X. Align the torso with the height between
// the two axles and fit each paw separately at transitions onto the deck.
export function climb(a,x){
  const top=u=>surface(u)+.032*Math.max(0,Math.min(1,(halfRun-Math.abs(u))*10))
  const y=top(x)
  a.root.position.set(x,y,rampZ)
  const dx=Math.sin(a.root.rotation.y)
  const dz=Math.cos(a.root.rotation.y)
  const height=(z,side=0)=>top(x+dx*z+dz*side)
  const front=height(.32), rear=height(-.32)
  const tilt=-Math.atan2(front-rear,.64)
  a.back.rotation.x+=tilt
  a.back.position.y+=(front+rear)/2-y
  a.head.rotation.x-=tilt*.6
  for(const paw of a.paws){
    const z=paw.position.z+.045
    const left=height(z-.095,paw.position.x),right=height(z+.095,paw.position.x)
    paw.position.y+=(left+right)/2-y
    paw.rotation.x-=Math.atan2(right-left,.19)
  }
  a.shadow.rotation.x=-Math.PI/2+tilt
  a.shadow.position.y=.009+(front+rear)/2-y
}
