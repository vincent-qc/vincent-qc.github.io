import { size, cellSize } from '../../lib/sim/grid.mjs'
import { terrain } from '../../lib/sim/terrain.mjs'
import { bound } from './env.mjs'

export function mapInput(s){
  const data=[]
  for(const [i,c] of s.cells.entries()){
    const half=c.forest==='half', k=i+Math.floor(i/size)
    data.push(1,Number(c.type==='hole'),Number(c.type==='tree'),
      half?c.planes[0][0]:0,half?c.planes[1][1]:0,
      Number(i===s.startIndex),Number(i===s.goalIndex),
      (s.goal.x-c.x)/20,(s.goal.z-c.z)/20,
      (s.heights[k]-s.heights[k+1])/1.52,(s.heights[k]-s.heights[k+9])/1.52)
  }
  return data
}

export function observe(s){
  const col=Math.max(0,Math.min(7,Math.floor(s.x/cellSize+4)))
  const row=Math.max(0,Math.min(7,Math.floor(s.z/cellSize+4)))
  const i=row*8+col,c=s.cells[i]
  const a=terrain(s,s.x,s.z),b=terrain(s,s.x+.25*s.vx,s.z+.25*s.vz)
  return [i,(s.x-c.x)*2/cellSize,(s.z-c.z)*2/cellSize,
    s.vx/5,s.vz/5,Math.hypot(s.vx,s.vz)/5,s.tilt,s.rollRate/3,
    a.gx,a.gz,b.gx,b.gz,(s.goal.x-s.x)/20,(s.goal.z-s.z)/20,
    Math.max(0,2-bound+Math.abs(s.x))*Math.sign(s.x),
    Math.max(0,2-bound+Math.abs(s.z))*Math.sign(s.z)]
}

// PyTorch exports convolution weights in output, input, row, column order.
// Encode the static mountain just once per run.
function encode(s,layers){
  let input=mapInput(s)
  for(const {w,b} of layers){
    const channels=input.length/64
    const output=new Float32Array(64*b.length)
    for(let i=0;i<64;i++){
      const row=i>>3,col=i%8
      for(let j=0;j<b.length;j++){
        let sum=b[j]
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
          if(row+dy<0||row+dy>=8||col+dx<0||col+dx>=8)continue
          let k=(i+dy*8+dx)*channels,p=j*channels*9+(dy+1)*3+dx+1
          for(let c=0;c<channels;c++,p+=9)sum+=input[k+c]*w[p]
        }
        output[i*b.length+j]=Math.max(0,sum)
      }
    }
    input=output
  }
  return input
}

function dense(input,{w,b},relu=true){
  let k=0
  return b.map(bias=>{
    let sum=bias
    for(let i=0;i<input.length;i++)sum+=w[k++]*input[i]
    return relu?Math.max(0,sum):sum
  })
}

export function actor(s,layers){
  const features=encode(s,layers.slice(0,7))
  return ()=>{
    const [i,...state]=observe(s)
    const local=features.subarray(i*32,i*32+32)
    const input=[...local,...state]
    const hidden=dense(dense(input,layers[7]),layers[8])
    const vector=dense(hidden,layers[9],false)
    const [tilt,push]=dense(dense([...hidden,...state,...vector],layers[10]),layers[11],false)
    // Calibrated on validation runs because extra pushes are rare in demonstrations.
    return {input,vector,tilt,pushLogit:push+4}
  }
}

export function skier(s,layers){
  const predict=actor(s,layers)
  const {vector:[x,z]}=predict()
  s.heading=Math.atan2(x,z)
  let action={tilt:0,push:false}
  return ()=>{
    if(s.steps>=30&&s.steps%2===0&&!s.falling){
      const {tilt,pushLogit}=predict()
      action={tilt:Math.tanh(tilt),push:pushLogit>0}
    }
    return action
  }
}
