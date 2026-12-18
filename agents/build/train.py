"""Reverse curriculum and shared attention PPO for two builders."""
import argparse
import torch, subprocess, random, time,json
import numpy as np
from torch import nn
from pathlib import Path
ROOT=Path(__file__).resolve().parent
torch.manual_seed(97)
torch.set_num_threads(1)
random.seed(97)
N,WORKERS=96,8

class Actor(nn.Module):
    def __init__(self,place=False):
        super().__init__()
        self.emb=nn.Linear(16,24)
        self.q=nn.Linear(24,12)
        self.k=nn.Linear(24,12)
        self.fc=nn.Linear(48,24)
        self.head=nn.Linear(24,6 if place else 4)
        self.wait=nn.Linear(24,1)
        self.value=nn.Linear(24,1)
    def forward(self,x):
        e=self.emb(x).tanh()
        mix=(self.q(e)@self.k(e).transpose(-1,-2)/12**.5).softmax(-1)@e
        y=self.fc(torch.cat((e,mix),-1)).tanh()
        scores=self.head(y).masked_fill(x[...,10:11]>0,-1e8)
        logits=torch.cat((scores.flatten(-2),self.wait(y.mean(-2))),-1)
        return logits,self.value(y.mean(-2)).squeeze(-1)

class Pool:
    def __init__(self):
        self.ps=[subprocess.Popen(['node','worker.mjs'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE) for _ in range(WORKERS)]
    def run(self,**kw):
        batch=N//WORKERS
        for i,p in enumerate(self.ps):
            req={k:v[i*batch:(i+1)*batch] if isinstance(v,list) else v for k,v in kw.items()}
            p.stdin.write((json.dumps(req)+'\n').encode())
            p.stdin.flush()
        buf=b''.join(p.stdout.read(164*4*batch) for p in self.ps)
        data=torch.from_numpy(np.frombuffer(buf,dtype=np.float32).copy()).view(N,164)
        return data[:,4:].reshape(N,2,5,16),data[:,:4]
    def close(self):
        for p in self.ps:
            p.stdin.close();p.wait()

def train(pool,extend=False,place=False):
    start=time.time()
    net=Actor(place)
    extend=extend or place
    if extend:
        state=json.loads((ROOT/('mixed.json' if place else 'builder.json')).read_text())
        if place:
            for key in ('head.weight','head.bias'):
                state[key].extend([state[key][3],state[key][2]])
            # Start with a preference for the new carry skills to ensure exploration.
            state['head.bias'][4]+=3
            state['head.bias'][5]+=1
        net.load_state_dict({**net.state_dict(),**{k:torch.tensor(v) for k,v in state.items()}})
    opt=torch.optim.Adam(net.parameters(),lr=.001 if extend else .003)
    prefix='snap-mix' if extend else 'snap'
    base=810000 if extend else 500000
    if place:
        prefix,base='snap-carry',910000
    level=1
    rounds=0
    for j in range(120 if place else 80 if extend else 132):
        # Rehearse easier levels, then mix freely scattered and radial starts.
        levels=[level if i<72 or level==1 else (5 if level==6 else random.randrange(1,level)) for i in range(N)]
        if extend:
            levels=[5,6,6,7,8,9,10,random.randrange(6,11)]*(N//8)
            random.shuffle(levels)
        x,_=pool.run(reset=[[base+j*N+i,l] for i,l in enumerate(levels)])
        weight=1.6*min(1,max(0,(118-j)/58))
        if extend:weight=1.6*min(1,max(0,(68-j)/30))
        if place:weight=2*min(1,max(0,(108-j)/40))
        history=[]
        with torch.no_grad():
            for t in range(5):
                logits,v=net(x)
                dist=torch.distributions.Categorical(logits=logits)
                a=dist.sample()
                nxt,info=pool.run(actions=a.tolist(),weight=weight)
                history.append((x,a,dist.log_prob(a),v,info[:,0]))
                x=nxt
        x,a,old,v,reward=[torch.stack(z) for z in zip(*history)]
        adv=torch.zeros_like(v)
        gae=0
        for t in reversed(range(5)):
            gae=reward[t,:,None]+(.99*v[t+1] if t<4 else 0)-v[t]+.95*gae
            adv[t]=gae
        ret=adv+v
        adv=(adv-adv.mean())/(adv.std()+1e-6)
        for _ in range(5):
            logits,val=net(x)
            dist=torch.distributions.Categorical(logits=logits)
            ratio=(dist.log_prob(a)-old).exp()
            loss=-torch.minimum(ratio*adv,ratio.clamp(.8,1.2)*adv).mean()+.45*(val-ret).square().mean()-.012*dist.entropy().mean()
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(net.parameters(),.7)
            opt.step()
        rounds+=1
        success=float(info[:72,1].mean())
        print(j+1,"mixed" if extend else level,round(weight,2),info[:N if extend else 72,1:].mean(0).numpy().round(3),round(time.time()-start,1),flush=True)
        if (j+1)%10==0 or j==131:
            params={k:v.detach().numpy().tolist() for k,v in net.state_dict().items() if not k.startswith('value')}
            (ROOT/f'{prefix}-{j+1}.json').write_text(json.dumps(params,separators=(',',':')))
        if not extend and level<6 and ((rounds>=5 and success>=[0,.85,.75,.65,.5,.32][level]) or rounds>=17):
            level+=1
            rounds=0
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--extend',action='store_true')
    parser.add_argument("--place",action="store_true")
    args=parser.parse_args()
    pool=Pool()
    try:train(pool,args.extend,args.place)
    finally:pool.close()
