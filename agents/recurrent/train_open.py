"""Open-only recurrent PPO. One update uses 60 decisions across 144 worlds."""
from pathlib import Path
import json, time, subprocess, random
import torch
from torch import nn
import numpy as np
from copy import deepcopy
ROOT=Path(__file__).resolve().parent
torch.set_num_threads(1)
torch.manual_seed(83)
random.seed(83)
N,WORKERS,T,D=144,6,60,121


class Pool:
    def __init__(self,anti_camp=False):
        self.anti_camp=anti_camp
        self.ps=[subprocess.Popen(['node','open-worker.mjs'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE) for _ in range(WORKERS)]
    def run(self,data,fade=0,reset=False):
        batch=N//WORKERS
        for i,p in enumerate(self.ps):
            req={'reset' if reset else 'a':data[i*batch:(i+1)*batch],'fade':fade,'antiCamp':self.anti_camp}
            p.stdin.write((json.dumps(req,separators=(',',':'))+'\n').encode())
            p.stdin.flush()
        raw=b''.join(p.stdout.read(batch*4*(D+1)*4) for p in self.ps)
        x=torch.from_numpy(np.frombuffer(raw,dtype=np.float32).copy()).view(N,4,D+1)
        return x[:,:,1:],x[:,:,0]
    def close(self):
        for p in self.ps:
            p.stdin.close()
            p.wait()


class OpenNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.gru=nn.GRU(20,16)
        self.policy=nn.Linear(16,20)
        # A neutral locomotion prior for both teams. No imitation updates.
        with torch.no_grad():
            self.policy.weight.mul_(.15)
            self.policy.bias.copy_(torch.tensor([-.4,.35,-.55,.95,0,0,0,0,0,.15,-.4,0,2.,0.,0.,-.5,-1.,1.,0.,0.]))
        self.value=nn.Linear(16,1)
    def forward(self,x,h=None):
        directions=x[...,:108].reshape(*x.shape[:-1],9,12)
        context=torch.cat([directions.mean(-2),x[...,113:]],-1)
        state,h=self.gru(context,h)
        y=self.policy(state)
        move=(directions*y[...,:12].unsqueeze(-2)).sum(-1)
        key=y[...,12:17].masked_fill(x[...,108:113]==0,-1e8)
        turn=y[...,17:].clone()
        turn[...,1:]=turn[...,1:].masked_fill(x[...,113:114]==0,-1e8)
        return (move,key,turn),self.value(state).squeeze(-1),h


def likelihood(parts,a):
    return sum(y.log_softmax(-1).gather(-1,b.unsqueeze(-1)).squeeze(-1) for y,b in zip(parts,a.unbind(-1)))


def collect(env,nets,update):
    x,_=env.run(list(range(200000+update*N,200000+(update+1)*N)),reset=True)
    memory=[None,None]
    history=[]
    fade=max(0.,1-update/60)
    with torch.no_grad():
        for t in range(T):
            actions=[];logs=[];values=[]
            for side,net in enumerate(nets):
                inp=x[:,side*2:side*2+2].reshape(1,-1,D)
                parts,v,memory[side]=net(inp,memory[side])
                parts=[part[0] for part in parts]
                a=torch.stack([torch.multinomial(y.softmax(-1),1).squeeze(1) for y in parts],-1)
                actions.append(a.view(N,2,3))
                logs.append(likelihood(parts,a).view(N,2))
                values.append(v.view(N,2))
            a=torch.cat(actions,1)
            nxt,r=env.run(a.tolist(),fade)
            history.append((x,a,r,torch.cat(logs,1),torch.cat(values,1)))
            x=nxt
    return [torch.stack(column) for column in zip(*history)]


def optimize(side,net,opt,batch):
    x,a,r,old,v=[y[:, :,side*2:side*2+2].flatten(1,2) for y in batch]
    start=20 if side else 0
    adv=torch.zeros_like(v)
    gae=0
    for t in reversed(range(start,T)):
        err=.1*r[t]+(.98*v[t+1] if t+1<T else 0)-v[t]
        gae=err+.98*.93*gae
        adv[t]=gae
    ret=adv+v
    adv=(adv-adv[start:].mean())/(adv[start:].std()+1e-6)
    for _ in range(3):
        for ids in torch.randperm(N*2).chunk(3):
            parts,val,_=net(x[:,ids])
            ratio=(likelihood(parts,a[:,ids])-old[:,ids]).exp()
            surrogate=torch.minimum(adv[:,ids]*ratio,adv[:,ids]*ratio.clamp(.8,1.2))
            entropy=sum(-(z.log_softmax(-1)*z.softmax(-1)).sum(-1) for z in parts)
            loss=(-surrogate+.5*(val-ret[:,ids]).square()-.009*entropy)[start:].mean()
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(net.parameters(),.6)
            opt.step()


def train(pool):
    nets=[OpenNet(),OpenNet()]
    opts=[torch.optim.Adam(net.parameters(),lr=.003) for net in nets]
    past=[deepcopy(nets)]
    start=time.time()
    for j in range(80):
        pair=nets.copy()
        frozen=j%2 if j%5 in (2,3) else -1
        if frozen>=0:pair[frozen]=random.choice(past)[frozen]
        batch=collect(pool,pair,j)
        for i in range(2):
            if i!=frozen:optimize(i,nets[i],opts[i],batch)
        if (j+1)%5==0 or j==0:
            past.append(deepcopy(nets))
            weights=[{k:v.detach().numpy().tolist() for k,v in n.state_dict().items()} for n in nets]
            (ROOT/f'open-{j+1}.json').write_text(json.dumps(weights,separators=(',',':')))
            print('updates',j+1,'steps',(j+1)*N*180,'seconds',round(time.time()-start,1),
                  'reward',batch[2][20:].mean((0,1)).numpy().round(3),flush=True)


if __name__=='__main__':
    pool=Pool()
    try:train(pool)
    finally:pool.close()
