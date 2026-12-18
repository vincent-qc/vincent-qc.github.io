import {rays} from './lidar.mjs'
import {affine} from '../recurrent/inference.mjs'

// PyTorch stores kernels as [out, in, offset]. The browser stores each
// angle's channels together. Adjacent bins wrap at the 0/2π boundary.
function convolution(weights,name){
  const kernel=weights[name+'.weight'],inputs=kernel[0].length
  const matrix=Float32Array.from(kernel.flat(2)),bias=Float32Array.from(weights[name+'.bias'])
  return x=>{
    const result=new Float32Array(rays*bias.length)
    for(let i=0;i<rays;i++){
      const left=((i+rays-1)%rays)*inputs,mid=i*inputs,right=((i+1)%rays)*inputs
      let at=0
      for(let j=0;j<bias.length;j++){
        let sum=bias[j]
        for(let k=0;k<inputs;k++)sum+=matrix[at++]*x[left+k]+matrix[at++]*x[mid+k]+matrix[at++]*x[right+k]
        result[i*bias.length+j]=Math.max(0,sum)
      }
    }
    return result
  }
}

export function scanNet(weights){
  const conv1=convolution(weights,'scan.0'),conv2=convolution(weights,'scan.2')
  const matrix=Float32Array.from(weights['context.weight'].flat())
  const gap=weights['opening.weight'][0],bias=weights['opening.bias'][0]
  return raysIn=>{
    const values=conv2(conv1(raysIn)),mean=new Float32Array(8)
    for(let i=0;i<values.length;i++)mean[i%8]+=values[i]/rays
    function score(ray,width,distance){
      let s=bias+gap[8]*width+gap[9]*distance
      for(let i=0;i<8;i++)s+=gap[i]*values[ray*8+i]
      return s
    }
    return {context:affine(matrix,new Float32Array(24),mean),score}
  }
}
