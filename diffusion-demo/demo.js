const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const slider = document.querySelector('input')
const play = document.querySelector('#play')
const hint = document.querySelector('#hint')
const N = 72000, steps = 108
const clamp = (v,hi=1) => Math.max(0,Math.min(v,hi))
const fields = []
const path = new Float32Array(2*N*(steps+1))
const jitter = new Float32Array(2*N), heat = new Float32Array(N)

function gaussian() {
  return Math.sqrt(-2*Math.log(1-Math.random())) * Math.cos(2*Math.PI*Math.random())
}

// Bilinear sample of sigma times the density score, with Gaussian tails.
function sample(f,x,y,c) {
  const {w,h,d,s,data} = f
  const u=clamp(x/d-.5,w-1.001), v=clamp(y/d-.5,h-1.001)
  const i=u|0, j=v|0, k=2*(j*w+i)+c, t=k+2*w
  const a=data[k]+(u-i)*(data[k+2]-data[k])
  const b=data[t]+(u-i)*(data[t+2]-data[t])
  const outside=c ? y-(v+.5)*d : x-(u+.5)*d
  return (a+(v-j)*(b-a))/21 - outside/s
}

async function prepare() {
  const res = await fetch('scores.bin')
  if (!res.ok) throw Error('Missing scores.bin')
  const buffer = await res.arrayBuffer()
  let offset=0
  for(let i=0;i<=18;i++){
    const s=192*2**(-i/2), d=Math.max(1,clamp(2**Math.floor(Math.log2(s/3)),16))
    const stride=d, w=640/stride,h=448/stride
    fields.push({w,h,d:stride,s,data:new Int8Array(buffer,offset,2*w*h)})
    offset+=2*w*h
  }
  for(let i=0;i<2*N;i+=2){
    path[i]=346+240*gaussian()
    path[i+1]=280+211*gaussian()
    jitter[i]=gaussian()
    jitter[i+1]=gaussian()
  }
  // Integrate dx/dsigma = -sigma grad log p. Cache for reversible scrubbing.
  for(let n=0;n<steps;n++){
    const level=(n+.5)/6, l=Math.floor(level), weight=level-l
    const a=fields[l], b=fields[l+1]
    const ds=192*(2**(-n/12)-2**(-(n+1)/12))
    for(let k=n*2*N;k<(n+1)*2*N;k+=2){
      const x=path[k], y=path[k+1]
      for(let c=0;c<2;c++){
        path[k+2*N+c]=path[k+c]+ds*((1-weight)*sample(a,x,y,c)+weight*sample(b,x,y,c))
      }
    }
    if(n%18===0) await new Promise(requestAnimationFrame)
  }
}

let px=-999,py=-999, time=0, playing=true, last=0, active=false
canvas.onpointermove=canvas.onpointerdown=e=>{
  const r=canvas.getBoundingClientRect()
  px=640*(e.clientX-r.left)/r.width
  py=448*(e.clientY-r.top)/r.height
  wake()
}
canvas.onpointerleave=canvas.onpointercancel=canvas.onpointerup=()=>{px=py=-999;wake()}
function wake(){
  if(!active){active=true; last=performance.now(); requestAnimationFrame(draw)}
}
const drift = new Float32Array(2*N)
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let idle=false
function draw(now){
  if(idle && playing && time===1 && now-last<40){
    requestAnimationFrame(draw)
    return
  }
  const dt=clamp((now-last)/1000,.05)
  last=now
  if(playing) time=clamp(time+dt/4.5)
  if(time===1 && reduced.matches) playing=false
  // Mean-reverting noise keeps each axis within roughly a quarter pixel RMS.
  const decay=Math.exp(-dt*3)
  const noise=.24*Math.sqrt(12*(1-decay*decay))
  play.textContent=playing?'Pause':'Play'
  slider.value=Math.round(time*1000)
  const frame=steps*(1-(1-time)**1.55), n=Math.min(steps-1,Math.floor(frame))
  const mix=frame-n
  ctx.clearRect(0,0,1600,1120)
  let moving=false
  for(let i=0;i<N;i++){
    if(i%12000===0)ctx.fillStyle='rgba(12,12,12,'+(.36+.095*i/12000)+')'
    const k=n*2*N+2*i
    const x=path[k]+mix*(path[k+2*N]-path[k])
    const y=path[k+1]+mix*(path[k+2*N+1]-path[k+1])
    const target=clamp(1-((x-px)**2+(y-py)**2)/3100)**2
    // Local Gaussian perturbation with a smooth return to the sampled trajectory.
    heat[i]+=(target-heat[i])*(1-Math.exp(-dt*(target>heat[i]?15:6)))
    if(Math.abs(heat[i]-target)>.001)moving=true
    else heat[i]=target
    const radius=heat[i]*43
    const size=1.55+i%5*.36
    const j=2*i
    if(playing && time===1){
      drift[j]=drift[j]*decay+noise*(Math.random()-.5)
      drift[j+1]=drift[j+1]*decay+noise*(Math.random()-.5)
    }
    ctx.fillRect((x+radius*jitter[j]+time*drift[j])*2.5,
                 (y+radius*jitter[j+1]+time*drift[j+1])*2.5,size,size)
  }
  idle=!moving && time===1
  active=playing||moving
  if(active)requestAnimationFrame(draw)
}

prepare().then(()=>{
  hint.textContent='Move your pointer or drag across the hall to scatter the dots.'
  if(reduced.matches){time=1;playing=false}
  play.onclick=()=>{if(time===1 && reduced.matches)time=0;playing=!playing;wake()}
  document.querySelector('#replay').onclick=()=>{time=0;playing=true;wake()}
  slider.oninput=()=>{time=slider.value/1000;playing=false;wake()}
  wake()
}).catch(err=>{hint.textContent='Could not load the score field.';console.error(err)})
