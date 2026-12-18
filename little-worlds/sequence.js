import {climb} from './ramp'
import {spread} from './dimensions'
import {CatmullRomCurve3,Vector3} from 'three'
import {dragon} from './bots'

// Object order matches the gallery in main.jsx. Keep the paths and set together.
export const stage=[
  [-5.2,4.65,-.1],[-4.55,1.45,.1],[4.55,1.05,-.17],
  [0,-.14,.11],[0,4.95,-.06],[5.1,4.7,.15]
]

// Each run uses arc length so uneven waypoint spacing doesn't change the gait.
// Ease only at the endpoints, leaving the dragon free to run through turns.
function run(start,end,...points){
  const curve=new CatmullRomCurve3(points.map(([x,z])=>new Vector3(x*spread,0,z*spread)))
  const length=curve.getLength()
  const duration=end-start, ramp=Math.min(.28/duration,.32)
  return {start,end,curve,length,duration,ramp}
}
const paths=[
  [run(.95,4.2,[-2.86,2.48],[-2.94,1.61],[-2.97,.36],[-4.08,.13],[-4.94,-.01]),
   run(7.5,8.36,[-4.94,-.01],[-5.71,.05])],
  [run(1.32,4.67,[3.32,2.48],[2.83,1.78],[2.7,-.2],[3.39,-.64],[4.7,-.62]),
   run(9.65,16.9,[4.7,-.62],[6.18,-.41],[6.73,.43],[6.57,2.36],[5.71,3.03],
     [3.48,3.12],[2.94,2.44],[2.57,1.58],[1.72,.82],[1.61,-.68],[1.22,-1.42],[-.12,-1.63],[-1.43,-1.27],[-1.53,.37],[-.65,1.18])],
  [run(5.55,7.4,[-2.62,4.56],[-3.07,3.19],[-4.68,2.96]),
   run(8.05,9.54,[-4.68,2.96],[-6.03,2.81],[-6.48,1.98],[-6.24,.46])],
  [run(5.95,8.67,[2.62,4.56],[2.67,3.04],[2.64,1.31],[2.62,-.09]),
   run(9.45,17.58,[2.62,-.09],[3.15,-.67],[4.84,-.7],[6.46,-.22],[6.82,1.41],
     [6.26,2.98],[4.3,3.21],[2.76,2.94],[2.79,1.85],[1.85,.91],[1.57,-.9],[1.12,-1.47],
     [-.17,-1.62],[-1.51,-1.27],[-1.65,.15],[-1.29,.99])]
]

function follow(actor,track,time,restHeading){
  let speed=0
  actor.heading=restHeading
  for(const leg of track){
    const {start,end,curve,length,duration,ramp}=leg
    if(time<start){if(leg===track[0])curve.getPointAt(0,actor.root.position);break}
    if(time>=end){curve.getPointAt(1,actor.root.position);continue}
    const u=(time-start)/duration
    const s=(u<ramp?u*u/(2*ramp):u>1-ramp?1-ramp-(1-u)**2/(2*ramp):u-ramp/2)/(1-ramp)
    curve.getPointAt(s,actor.root.position)
    const dir=curve.getTangentAt(Math.min(1,s+.019))
    actor.heading=Math.atan2(dir.x,dir.z)
    speed=length*Math.min(1,u/ramp,(1-u)/ramp)/(duration*(1-ramp))
    break
  }
  return speed
}

const beats=[
  [0,'Hide'],[5.5,'Seek'],[9.54,'One found'],[10.85,'Chase'],
  [17.58,'Both found!'],[18.5,'Seekers win!']
]
// Smooth acceleration and braking with a steady middle stride.
function walk(t){
  const u=Math.max(0,Math.min(1,t))
  return u*u*(3-2*u)
}
function crossing(a,t,dt){
  const start=2.86*spread
  const up=walk((t-.32)/2.55),down=walk((t-3.47)/2.55)
  const x=start*(1-up-down)
  const u=Math.max(0,Math.min(1,(t<3.47?t-.32:t-3.47)/2.55))
  const speed=start*6*u*(1-u)/2.55
  const glance=walk((t-2.55)/.56)-walk((t-3.17)/.56)
  a.heading=-Math.PI/2+glance*.72
  a.pose(t,dt,speed,false,false,false)
  climb(a,x)
  return t<2.87?'Climb':t<3.47?'Peek':t<6.02?'Descend':'Across!'
}
export function sequence(parent,shade,template,closeup){
  const status=document.querySelector('#round')
  const cast=(closeup?paths.slice(0,1):paths).map((_,i)=>dragon(parent,i,shade,template))
  let time=0
  function reset(){
    time=0
    cast.forEach((a,i)=>{
      a.resetPose()
      a.root.rotation.y=[-Math.PI/2,-.56,.87,-.52][i]
      a.root.scale.setScalar(1)
    })
  }
  function tick(dt){
    time+=dt
    if(time>=(closeup?6.9:6.2+21*1.4))reset()
    if(time<6.2||closeup){
      const text=crossing(cast[0],time,dt)
      if(status.textContent!==text)status.textContent=text
      if(closeup){
        const scale=Math.max(.001,walk(time/.25)*walk((6.9-time)/.42))
        cast[0].root.scale.setScalar(scale)
      }
      for(let i=1;i<cast.length;i++){
        const a=cast[i]
        follow(a,paths[i],0,i===1?-.98:i===2?.87:-.52)
        a.pose(time,dt,0,false,a.seeker,false)
      }
      return
    }
    const t=(time-6.2)/1.4
    const text=beats.findLast(([at])=>t>=at)[1]
    if(status.textContent!==text)status.textContent=text
    const scan=Math.sin((t-5.5)*4.1)
    const facing=t<2?[.93,-.56,.87,-.52]:[
      t<7.5 ? .66 : -.71,t<9.65 ? -.61 : 1.1,
      t<5.55?3.5:t<8.05?3.4+scan*.5:t<11?2.16:.94,
      t<5.95?2.8:t<9.45?1.55+scan*.48:t<18.5?1.02:.25
    ]
    for(const [i,a] of cast.entries()){
      const speed=follow(a,paths[i],t,facing[i])/1.4
      a.caught=(i===0&&t>=9.54)||(i===1&&t>=17.58)
      const hiding=(i===0&&t>4.2&&t<7.5)||(i===1&&t>4.67&&t<9.65)
      a.pose(t*1.4,dt,speed,t>18.5&&a.seeker,a.seeker&&t<5.5,hiding)
      const scale=Math.max(.001,Math.min(1,(21-t)/.4))
      a.root.scale.setScalar(scale*scale*(3-2*scale))
    }
  }
  reset()
  return {tick,reset}
}
