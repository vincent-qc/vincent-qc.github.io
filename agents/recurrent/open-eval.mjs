import {readFileSync} from 'node:fs'
import {arena,repeat} from './open.mjs'
import {fromState,controller} from './open-policy.mjs'
import {loadActors} from './inference.mjs'

const old=loadActors(Uint8Array.from(readFileSync(new URL('./actors.bin',import.meta.url))).buffer)
const [name='open-5',temp='0',count='16',start='90000',which='both']=process.argv.slice(2)
const nets=JSON.parse(readFileSync(new URL(name+'.json',import.meta.url))).map(fromState)
const stats=[0,1].map(()=>({stopped:0,last:0,idle:0,path:0,cells:0,reverse:0}))
let hidden=0,wins=0
for(let seed=+start;seed<+start+ +count;seed++){
  const env=arena(seed),g=env.game,act=controller(env,nets,+temp)
  const mem=[],prev=[],foot=g.w.actors.map(()=>new Set())
  for(let t=0;t<180;t+=repeat){
    const actions=g.w.actors.map(act)
    const oldSide=a=>which==='old'||(which==='blue'&&a.id>=2)||(which==='orange'&&a.id<2)
    env.advance(actions,0,repeat,(i,commands)=>{
      for(const a of g.w.actors){
        const j=a.id
        if(oldSide(a)){
          const output=old[Number(j>=2)](g.observe(a),mem[j])
          mem[j]=output.hidden
          commands[j]=output.action
        }
      }
    },()=>{
      for(const a of g.w.actors){
        const j=a.id
        if(t>=60){
          const s=stats[Number(j>=2)],p=prev[j]
          const x=a.x-p.x,z=a.z-p.z,delta=Math.hypot(x,z)
          if(delta<.01){s.stopped++;if(t>=120)s.last++}
          if(a.last[0]===0)s.idle++
          if(x*p.dx+z*p.dz<-.055)s.reverse++
          s.path+=delta
          foot[j].add(Math.floor(a.x/2)+Math.floor(a.z/2)*20)
        }
        prev[j]={x:a.x,z:a.z,dx:a.x-(prev[j]?.x??a.x),dz:a.z-(prev[j]?.z??a.z)}
      }
    })
  }
  foot.forEach((v,i)=>stats[Number(i>=2)].cells+=v.size)
  hidden+=g.hidden/120
  wins+=+(g.hidden>60)
}
const fmt=n=>+(n/count).toFixed(3)
console.log(name,temp,which,'hidden',fmt(hidden),'wins',wins,'[stopped%, final half%, idle%, path, cells, reversals]',stats.map(s=>[s.stopped/2.4,s.last/1.2,s.idle/2.4,s.path/2,s.cells/2,s.reverse/2].map(fmt)))
