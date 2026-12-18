"""Demonstration warm start and alternating recurrent PPO on the browser simulation."""
import argparse, json, subprocess, time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from copy import deepcopy

ROOT = Path(__file__).resolve().parent
T, D, H = 180, 129, 64
torch.set_num_threads(1)


class Worlds:
    def __init__(self):
        self.p = subprocess.Popen(['node','worker.mjs'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    def call(self, **data):
        self.p.stdin.write((json.dumps(data)+'\n').encode())
        self.p.stdin.flush()
        if 'stats' in data:
            return np.array(json.loads(self.p.stdout.readline()),float)
        if 'reset' in data:
            self.n = len(data['reset'])
        buf = self.p.stdout.read(self.n*553*4)
        raw = torch.from_numpy(np.frombuffer(buf,dtype=np.float32).copy()).view(self.n,553)
        return raw[:,:-1].reshape(self.n,4,138), raw[:,-1]
    def close(self):
        self.p.stdin.close()
        self.p.wait()


class Actor(nn.Module):
    def __init__(self):
        super().__init__()
        self.embed = nn.Linear(11,12)
        self.pre = nn.Linear(30+3*12,H)
        self.rnn = nn.GRU(H,H)
        self.out = nn.Linear(H,17)
    def forward(self,x,h=None):
        entities = x[...,30:D].reshape(*x.shape[:-1],9,11)
        v = torch.tanh(self.embed(entities))*entities[...,2:3]
        groups = [v[...,i:j,:].mean(-2) for i,j in [(0,3),(3,5),(5,9)]]
        z = torch.cat([x[...,:30]]+groups,-1)
        y,h = self.rnn(torch.tanh(self.pre(z)),h)
        logits = self.out(y)
        logits[...,9:14] = logits[...,9:14].masked_fill(x[...,D:D+5]==0,-1e8)
        logits[...,15:] = logits[...,15:].masked_fill(x[...,3:4]==0,-1e8)
        return logits,h


def sample(logits,greedy=False):
    return torch.stack([v.argmax(-1) if greedy else torch.multinomial(v.softmax(-1),1).squeeze(-1)
                        for v in logits.split([9,5,3],-1)],-1)


def logprob(logits,actions):
    return sum(part.log_softmax(-1).gather(-1,a[...,None]).squeeze(-1)
               for part,a in zip(logits.split([9,5,3],-1),actions.unbind(-1)))


def imitation(net,batch,side):
    x=batch[:,:,side*2:side*2+2].flatten(1,2)
    logits,_=net(x)
    a=x[...,134:137].long()
    weight=x[...,-1]*(1+8*(a[...,1]>0)+2*(x[...,3]>0)+2*(a[...,2]>0))
    return -(logprob(logits,a)*weight).sum()/weight.sum().clamp_min(1)


@torch.no_grad()
def rollout(pool,config,policies=None,side=None,teacher=False):
    state,_=pool.call(reset=config)
    memory=[None,None]
    history=[]; actions=[]; rewards=[]; logs=[]
    for t in range(T):
        history.append(state)
        act=state[...,134:137].long().clone()
        if policies:
            for i,net in enumerate(policies):
                if net is None: continue
                x=state[:,2*i:2*i+2].reshape(1,-1,138)
                logits,memory[i]=net(x,memory[i])
                logits=logits[0]
                choice=sample(logits,i!=side)
                if i==side:
                    logs.append(logprob(logits,choice).reshape(-1,2))
                act[:,2*i:2*i+2]=choice.view(-1,2,3)
        actions.append(act)
        state,r=pool.call(actions=act.tolist())
        rewards.append(r)
    return (torch.stack(history),torch.stack(actions),torch.stack(rewards),
            torch.stack(logs) if logs else None,pool.call(stats=True))


def update(data,net,critic,opt,side,bc):
    states,actions,r,old,_=data
    x=states[:,:,side*2:side*2+2].flatten(1,2)
    a=actions[:,:,side*2:side*2+2].flatten(1,2)
    live=x[...,-1]
    full=states[...,:D].flatten(2)
    if side: r=1-r
    r[:60]=0
    r=r*.05
    with torch.no_grad():
        v=critic(full).squeeze(-1)
        adv=torch.zeros_like(v)
        gae=0.
        for t in reversed(range(T)):
            delta=r[t]+(.997*v[t+1] if t+1<T else 0)-v[t]
            gae=delta+.997*.95*gae
            adv[t]=gae
        ret=adv+v
        adv=adv.repeat_interleave(2,1)
        valid=adv[live.bool()]
        adv=(adv-valid.mean())/(valid.std()+1e-6)
    # Full episodes preserve hidden state and credit across the preparation phase.
    for _ in range(4):
        logits,_=net(x)
        ratio=(logprob(logits,a)-old.flatten(1)).exp()
        objective=torch.minimum(ratio*adv,ratio.clamp(.8,1.2)*adv)
        policy=-(objective*live).sum()/live.sum()
        value=F.mse_loss(critic(full).squeeze(-1),ret)
        loss=policy+.5*value+.08*imitation(net,bc,side)
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(),.5)
        opt.step()


def export(nets,path):
    params=[{k:v.detach().numpy().round(6).tolist() for k,v in net.state_dict().items()} for net in nets]
    path.write_text(json.dumps(params,separators=(',',':'))+'\n')


def train(args,pool):
    torch.manual_seed(args.seed)
    base=10000*args.seed
    n=args.worlds
    nets=[Actor(),Actor()]
    critics=[nn.Sequential(nn.Linear(D*4,64),nn.Tanh(),nn.Linear(64,1)) for _ in nets]
    mode='move' if args.move else 'full'
    start=time.time()
    demos=[]
    for j in range(2):
        config=[[base+i+j*n,1+i%5,mode] for i in range(n)]
        demos.append(rollout(pool,config)[0])
    bc=torch.cat(demos,1)
    print('demonstrations',bc.shape,round(time.time()-start,1),flush=True)
    for side,net in enumerate(nets):
        opt=torch.optim.Adam(net.parameters(),lr=.006)
        for epoch in range(args.epochs):
            idx=torch.randperm(n*2)[:8]
            loss=imitation(net,bc[:,idx],side)
            opt.zero_grad()
            loss.backward()
            opt.step()
            if epoch%40==0:print('BC',side,epoch,round(loss.item(),3),flush=True)
    export(nets,ROOT/(args.name+'-bc.json'))
    opts=[torch.optim.Adam([*net.parameters(),*critic.parameters()],lr=.0004)
          for net,critic in zip(nets,critics)]
    past=[deepcopy(nets)]
    for j,(stage,side) in enumerate([(1,0),(2,0),(3,1),(4,0),(4,1),(5,0),(5,1),(4,0),(4,1)]*args.cycles):
        config=[[base+1000+j*n+i,stage if i%5 else max(1,stage-1),mode] for i in range(n)]
        pair=nets.copy()
        pair[1-side]=None if stage<4 or j%5==0 else past[j%len(past)][1-side]
        data=rollout(pool,config,pair,side)
        update(data,nets[side],critics[side],opts[side],side,bc[:,j%8:j%8+6])
        if j%2==0:past.append(deepcopy(nets))
        print('PPO',j,stage,side,data[-1].mean(0).round(2),round(time.time()-start,1),flush=True)
    export(nets,ROOT/(args.name+'.json'))


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--seed',type=int,default=1)
    parser.add_argument('--worlds',type=int,default=16)
    parser.add_argument('--epochs',type=int,default=160)
    parser.add_argument('--cycles',type=int,default=1)
    parser.add_argument('--move',action='store_true')
    parser.add_argument('--name',default='model')
    pool=Worlds()
    try:train(parser.parse_args(),pool)
    finally:pool.close()
