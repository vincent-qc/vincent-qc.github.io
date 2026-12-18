"""Check exported browser action masks and logits against PyTorch."""
import sys
from vision_train import ROOT,torch,json,subprocess,Vision

def check(name):
    state=json.loads((ROOT/(name+'.json')).read_text())
    net=Vision()
    net.load_state_dict({k:torch.tensor(v) for k,v in state.items() if k in net.state_dict()},strict=False)
    examples=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {match} from './arena.mjs'
import {teamView} from './team.mjs'
import {policy} from './policy.mjs'
import {readFileSync} from 'node:fs'
const act=policy(JSON.parse(readFileSync(process.argv[1]+'.json')))
const rows=[]
for(let seed=0;seed<12;seed++){
 const g=match(seed,11,'vision',5,act.motor)
 for(let t=0;t<4;t++){
  const ids=[91,91]
  for(const i of [t%2,1-t%2]){
    const x=teamView(g,i,ids[1-i])
    const logits=act.logits(x)
    ids[i]=act(x)
    const rays=x.splice(-512)
    while(x.length<483)x.push(...Array.from({length:69},(_,i)=>i===10?2:0))
    const wait=logits.pop()
    while(logits.length<91)logits.push(null)
    rows.push([[...x,...rays],[...logits,wait]])
  }
  g.build(ids,0,t%2)
 }
}
console.log(JSON.stringify(rows))
""",name],cwd=ROOT))
    x,y=zip(*examples)
    expected=torch.tensor([[-1e8 if v is None else v for v in row] for row in y])
    actual=net(torch.tensor(x,dtype=torch.float32))[0].detach()
    err=(actual-expected).abs().max().item()
    assert err<.0001 and torch.equal(actual.argmax(-1),expected.argmax(-1)),err
    print('views',len(y),'max logit error',err)
if __name__=='__main__':check(sys.argv[1] if len(sys.argv)>1 else 'vision')
