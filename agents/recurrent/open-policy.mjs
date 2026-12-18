import {affine} from './inference.mjs'
import {rng} from '../game.mjs'
import {arena,size,repeat} from './open.mjs'

const sigmoid=x=>1/(1+Math.exp(-x))
export function score(weights,obs,prev=new Float32Array(16)){
  const ctx=new Float32Array(20)
  for(let d=0;d<9;d++)for(let i=0;i<12;i++)ctx[i]+=obs[d*12+i]/9
  ctx.set(obs.slice(113),12)
  const x=affine(weights.wi,weights.bi,ctx),h=affine(weights.wh,weights.bh,prev)
  const hidden=new Float32Array(16)
  for(let i=0;i<16;i++){
    const r=sigmoid(x[i]+h[i]),z=sigmoid(x[16+i]+h[16+i])
    hidden[i]=z*prev[i]+(1-z)*Math.tanh(x[32+i]+r*h[32+i])
  }
  const y=affine(weights.head,weights.bias,hidden)
  const move=new Float32Array(9)
  for(let d=0;d<9;d++)for(let i=0;i<12;i++)move[d]+=obs[d*12+i]*y[i]
  const key=y.slice(12,17),turn=y.slice(17)
  for(let i=1;i<5;i++)if(!obs[i+108])key[i]=-1e8
  if(!obs[113])turn[1]=turn[2]=-1e8
  return {hidden,parts:[move,key,turn]}
}

export function fromState(net){
  return Object.fromEntries(Object.entries({wi:'gru.weight_ih_l0',wh:'gru.weight_hh_l0',
    bi:'gru.bias_ih_l0',bh:'gru.bias_hh_l0',head:'policy.weight',bias:'policy.bias'})
    .map(([key,name])=>[key,Float32Array.from(net[name].flat())]))
}

export function controller(env,nets,temperature){
  const rand=rng(env.game.seed^0x54798),mem=[]
  const pick=values=>{
    let best=-Infinity,at=0
    for(let j=0;j<values.length;j++){
      const v=values[j]-temperature*Math.log(-Math.log(Math.max(1e-12,rand())))
      if(v>best){best=v;at=j}
    }
    return at
  }
  return a=>{
    const obs=new Float32Array(size)
    env.features(a,obs)
    const {hidden,parts}=score(nets[Number(a.id>=2)],obs,mem[a.id])
    mem[a.id]=hidden
    return parts.map(pick)
  }
}

export function unpack(buffer){
  const data=new Float32Array(buffer)
  let at=0
  const take=n=>data.subarray(at,(at+=n))
  const nets=[0,1].map(()=>({wi:take(960),wh:take(768),bi:take(48),bh:take(48),head:take(320),bias:take(20)}))
  if(at!==data.length)throw Error('Incorrect open checkpoint size')
  return nets
}
