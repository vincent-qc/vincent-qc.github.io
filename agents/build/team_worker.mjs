import {scanDim,rays,scanCommands} from './lidar.mjs'
import {loadMotor} from './motor.mjs'
import {rng} from '../game.mjs'
import {relativeDim,maxGap} from './relative.mjs'
import {lockDim,decisionEnd} from './construction.mjs'
import {createInterface} from 'node:readline'
import {readFileSync} from 'node:fs'
import {match,flood} from './arena.mjs'
import {pursuit} from './policy.mjs'
import {priority,teamView} from './team.mjs'
const seek=pursuit(JSON.parse(readFileSync(new URL('./fountain.json',import.meta.url))))
const vision=process.argv.includes('--vision'),relative=vision||process.argv.includes('--relative')
const teamDim=vision?scanDim:relative?relativeDim:lockDim,wait=vision?7*scanCommands:relative?63:42
let continuous=false,games,controller,samples,level=5,stop=decisionEnd
const stride=7*teamDim+1+(vision?4*rays:0)
for await(const line of createInterface({input:process.stdin})){
  const {reset,first,second,lesson,horizon,motor,std,duel,chase,league}=JSON.parse(line)
  if(chase){
    const reply=new Float32Array(games.length*18)
    games.forEach((g,i)=>{
      const before=g.found
      g.hunt.choose(chase[i])
      if(continuous){
        let seen=0
        for(let j=0;j<10;j++){g.step();seen+=g.visible}
        reply.set([seen/5-1,seen,...g.hunt.observe()],18*i)
        return
      }
      for(let j=0;j<30&&g.found<2;j++)g.step()
      reply.set([g.found-before,g.found,...g.hunt.observe()],18*i)
    })
    process.stdout.write(Buffer.from(reply.buffer))
    continue
  }
  if(reset){
    continuous=!!league
    level=lesson??5
    stop=horizon??decisionEnd
    controller=loadMotor(motor)
    games=reset.map((seed,index)=>{
      const random=rng(seed^543122)
      const sample=x=>{
        const y=Array.from(controller(x),m=>m+std*Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random()))
        samples.push([index,x,y])
        return y
      }
      return match(seed,11,vision?'vision':relative?'relative':true,level,vision?controller:controller?sample:null,continuous)
    })
  }
  samples=[]
  const data=new Float32Array(games.length*stride)
  games.forEach((g,i)=>{
    const k=i*stride
    if(second){
      const lead=priority(g)
      const ids=lead?[second[i],first[i]]:[first[i],second[i]]
      data[k]=g.build(ids,1.35,lead)
      if(g.t===stop){
        if(level<5){
          const gap=maxGap(g.w,g.center)
          const complete=g.w.pieces.every(p=>p.lock)&&gap<.5&&flood(g.w,.2).closed
          data[k]+=Number(complete)*2-.2*gap
          data[k+1]=Number(complete)
          data[k+2]=gap
          return
        }
        data[k]+=g.build([wait,wait],1.35)
        if(duel){
          data.set(g.hunt.observe(),k+1)
          data[k+17]=Number(g.closed)
          return
        }
        while(g.t<g.end&&g.found<2){
          g.hunt.choose(seek(g.hunt.observe()))
          for(let j=0;j<30;j++)g.step()
        }
        data[k]+=g.hidden/300-.55*g.found
        if(relative){
          data[k+1]=Number(g.closed)
          data[k+2]=maxGap(g.w,g.center)
        }
        return
      }
    }
    const follower=first&&!second
    const obs=teamView(g,follower?1-priority(g):priority(g),follower?first[i]:wait)
    if(vision)data.set(obs.splice(-4*rays),k+1+7*teamDim)
    data.set(obs,k+1)
    for(let j=g.w.pieces.length;j<7;j++)data[k+1+j*teamDim+10]=2
  })
  process.stdout.write(Buffer.from(data.buffer))
  if(controller&&!vision&&second)console.log(JSON.stringify(samples))
}
