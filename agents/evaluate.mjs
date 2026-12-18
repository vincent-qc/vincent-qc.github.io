import {readFileSync} from 'node:fs'
import {features,play} from './game.mjs'
const {blue,orange}=JSON.parse(readFileSync(new URL('./policy.json',import.meta.url)))
const flee=features.map((_,i)=>Number(i===1)), chase=flee.map(x=>-x)
const games=[['baseline',flee,chase],['trained hiders',blue,chase],['trained seekers',flee,orange],['both trained',blue,orange]]
for(const [name,h,s] of games){
  const results=Array.from({length:128},(_,i)=>play(5000+i,h,s))
  const average=j=>results.reduce((acc,row)=>acc+row[j],0)/results.length
  console.log(name,'hider reward',average(0).toFixed(4),'hidden time',(100*average(1)).toFixed(2)+'%')
}
