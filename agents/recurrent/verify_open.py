"""Verify the shipped JS actor against the PyTorch export on a real trajectory."""
import json, subprocess
from train_open import ROOT, OpenNet, torch

js="""
import {readFileSync} from 'node:fs'
import {arena,size} from './open.mjs'
import {controller,unpack,score} from './open-policy.mjs'
const env=arena(118), nets=unpack(Uint8Array.from(readFileSync('open.bin')).buffer)
const act=controller(env,nets,1), memory=[]
for(let t=0;t<60;t++){
  for(const a of env.game.w.actors){
    const x=new Float32Array(size)
    env.features(a,x)
    const {hidden,parts}=score(nets[Number(a.id>=2)],x,memory[a.id])
    memory[a.id]=hidden
    console.log(JSON.stringify([...x,...parts.flatMap(p=>Array.from(p))]))
  }
  env.advance(env.game.w.actors.map(act))
}
"""
lines=subprocess.check_output(['node','--input-type=module','-e',js],cwd=ROOT).splitlines()
data=torch.tensor([json.loads(line) for line in lines]).reshape(60,4,-1)
for i,params in enumerate(json.loads((ROOT/'open-80.json').read_text())):
    model=OpenNet()
    model.load_state_dict({k:torch.tensor(v) for k,v in params.items()})
    batch=data[:,2*i:2*i+2]
    with torch.no_grad():
        parts,_,_=model(batch[:,:,:121])
    error=(torch.cat(parts,-1)-batch[:,:,121:]).abs().max().item()
    print('side',i,'max logit error',error)
    assert error<1e-4
