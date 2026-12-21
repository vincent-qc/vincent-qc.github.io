"""Independent PyTorch forward pass against original, untransposed numeric arrays."""
import json, subprocess
from export import load,root
import torch as t
from torch.nn import functional as F

t.manual_seed(17)
t.set_num_threads(1)
src=load()
w={k:t.tensor(src[k]).float() for k in src.files if k.startswith(('policy/normalize_','policy/policy_net/','policy/policy_out/'))}
def get(s):
    x,=[v for k,v in w.items() if k.endswith(s+':0')]
    return x
def norm(x,name):
    fields={k.split('/')[-1]:v for k,v in w.items() if k.startswith('policy/normalize_'+name+'/')}
    d=fields['debiasing_term:0']
    m=fields['mean:0']/d
    return ((x-m)/(fields['sq:0']/d-m*m).clamp_min(.01).sqrt()).clamp(-5,5).flatten()
def linear(x,name):
    return x@get(name+'/kernel')+get(name+'/bias')
def ln(x,name):
    return F.layer_norm(x,(x.shape[-1],),get(name+'/LayerNorm/gamma'),get(name+'/LayerNorm/beta'),1e-12)
def step(own,rays,entities,h,c):
    x=norm(rays,'lidar').reshape(1,1,30)
    conv=F.conv1d(F.pad(x,(1,1),mode='circular'),get('conv1d/kernel').permute(2,1,0),get('conv1d/bias'))
    main=t.cat([norm(own,'self_obs'),conv.relu().transpose(1,2).flatten()])
    ego=linear(main,'dense6-3').relu()
    tokens=[linear(t.cat([main,norm(row,['agent_qpos_qvel','box_obs','ramp_obs'][k])]),f'dense6-{k}').relu() for k,row in entities]
    x=t.stack(tokens+[ego])
    y=ln(x,'pre_sa_layer_norm')
    q,k=linear(y,'qk_embed').reshape(-1,4,32,2).transpose(0,1).unbind(-1)
    v=linear(y,'v_embed').reshape(-1,4,32).transpose(0,1)
    att=((q@k.transpose(-1,-2))/32**.5).softmax(-1)@v
    pooled=ln(x+linear(att.transpose(0,1).reshape_as(x),'mlp1'),'post_a_layernorm').sum(0)/(len(x)+1e-5)
    y=ln(linear(ln(t.cat([ego,pooled]),'layernorm11'),'dense12-0').relu(),'layernorm13')
    i,j,f,o=linear(t.cat([y,h]),'basic_lstm_cell').chunk(4)
    c=c*(f+1).sigmoid()+i.sigmoid()*j.tanh()
    h=c.tanh()*o.sigmoid()
    z=ln(h,'layernorm15')
    return t.cat([linear(z,f'action_{a}/dense') for a in ['movement','pull','glueall']]),h,c
h=c=t.zeros(256)
inputs=[]; expected=[]
for n in [0,1,4,8,14,3,6,10]:
    own=t.randn(10); rays=t.rand(30)*6
    entities=[(k,t.randn(10 if k==0 else 15)) for k in ([0]*3+[2]*2+[1]*9)[:n]]
    logits,h,c=step(own,rays,entities,h,c)
    inputs.append(dict(own=own.tolist(),rays=rays.tolist(),entities=[[k,v.tolist()] for k,v in entities]))
    expected.append(t.cat([logits,h,c]))
js="""import {actor,memory} from './actor.mjs';import fs from 'node:fs'
const f=actor(fs.readFileSync('full.bin').buffer),s=memory()
console.log(JSON.stringify(JSON.parse(fs.readFileSync(0)).map(x=>[...f(x,s),...s.h,...s.c])))"""
actual=t.tensor(json.loads(subprocess.check_output(['node','--input-type=module','-e',js],input=json.dumps(inputs).encode(),cwd=root)))
print('Maximum absolute error:',(actual-t.stack(expected)).abs().max().item())
t.testing.assert_close(actual,t.stack(expected),rtol=1e-4,atol=1e-4)
