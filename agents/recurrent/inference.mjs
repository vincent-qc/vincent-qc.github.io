// PyTorch GRU gate order is reset, update, candidate. Weights are row-major.
export function affine(matrix,bias,input){
  const y=new Float32Array(bias.length)
  for(let i=0,k=0;i<y.length;i++){
    let sum=bias[i]
    for(let j=0;j<input.length;j++)sum+=matrix[k++]*input[j]
    y[i]=sum
  }
  return y
}
const tanh=x=>Math.tanh(x),sig=x=>1/(1+Math.exp(-x))
export function loadActors(buffer){
  const data=new Float32Array(buffer)
  let start=0
  const take=n=>data.subarray(start,(start+=n))
  const actors=[0,1].map(()=>{
    const emb=take(132),eb=take(12),pre=take(66*64),pb=take(64)
    const wi=take(192*64),wh=take(192*64),bi=take(192),bh=take(192)
    const output=take(17*64),ob=take(17)
    return function infer({obs,mask},memory=new Float32Array(64)){
      const z=new Float32Array(66)
      z.set(obs.slice(0,30))
      for(let j=0;j<9;j++){
        const o=obs.slice(30+j*11,41+j*11)
        if(!o[2])continue
        const v=affine(emb,eb,o)
        const offset=j<3?30:j<5?42:54
        for(let k=0;k<12;k++)z[offset+k]+=tanh(v[k])/(j<3?3:j<5?2:4)
      }
      const x=affine(pre,pb,z).map(tanh)
      const u=affine(wi,bi,x),v=affine(wh,bh,memory)
      const hidden=new Float32Array(64)
      for(let i=0;i<64;i++){
        const r=sig(u[i]+v[i]),keep=sig(u[64+i]+v[64+i])
        hidden[i]=keep*memory[i]+(1-keep)*tanh(u[128+i]+r*v[128+i])
      }
      const logits=affine(output,ob,hidden)
      function best(start,n,allowed){
        let at=0
        for(let i=1;i<n;i++)if((!allowed||allowed[i])&&logits[start+i]>logits[start+at])at=i
        return at
      }
      const action=[best(0,9),best(9,5,mask),obs[3]?best(14,3):0]
      return {action,hidden,logits}
    }
  })
  if(start!==data.length)throw Error('Incorrect actor checkpoint size')
  return actors
}
