"""Compare greedy JS actions and hidden states to PyTorch on identical trajectories."""
import subprocess
from assess import load,ROOT,torch,json,np

names=json.loads((ROOT/'selection.json').read_text())['names']
nets=[load(name)[i] for i,name in enumerate(names)]
js="""
import {readFileSync} from 'node:fs'
import {episode} from './env.mjs'
import {loadActors} from './inference.mjs'
const nets=loadActors(Uint8Array.from(readFileSync('actors.bin')).buffer)
for(const stage of [4,5]){
  const g=episode(99001,stage)
  const memory=[]
  for(let t=0;t<180;t++){
    const actions=g.w.actors.map(a=>{
      const input=g.observe(a)
      const out=nets[Number(a.id>=2)](input,memory[a.id])
      memory[a.id]=out.hidden
      console.log(JSON.stringify([...input.obs,...input.mask,...out.action,...out.hidden]))
      return out.action
    })
    g.step(actions)
  }
}
"""
lines=subprocess.check_output(['node','--input-type=module','-e',js],cwd=ROOT).splitlines()
trace=torch.tensor([json.loads(row) for row in lines]).view(2,180,4,-1)
with torch.no_grad():
    for i,net in enumerate(nets):
        data=trace[:,:,i*2:i*2+2].transpose(0,1).reshape(180,4,-1)
        result=[]
        net.rnn.register_forward_hook(lambda m,x,y:result.append(y[0]))
        logits,_=net(data)
        act=torch.stack([x.argmax(-1) for x in logits.split([9,5,3],-1)],-1)
        assert torch.equal(act,data[...,134:137])
        error=(result[0]-data[...,137:]).abs().max().item()
        print(names[i],i,'720 decisions matched, max GRU error',error)
        assert error<1.e-4
