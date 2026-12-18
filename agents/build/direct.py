"""Half-second, target-free hider PPO against a ranked seeker league."""
from league import Memory, sample, update, ROOT, torch, nn, json, random, copy, time
import argparse, subprocess
import numpy as np
from torch.distributions import Normal,Categorical

N=80
class Pool:
    stride=318
    def __init__(self):
        self.ps=[subprocess.Popen(['node','direct_worker.mjs'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE) for _ in range(8)]
    def run(self,**args):
        n=N//len(self.ps)
        for i,p in enumerate(self.ps):
            req={k:v[i*n:(i+1)*n] if isinstance(v,list) else v for k,v in args.items()}
            p.stdin.write((json.dumps(req,allow_nan=False)+'\n').encode())
            p.stdin.flush()
        raw=b''.join(p.stdout.read(n*self.stride*4) for p in self.ps)
        return torch.from_numpy(np.frombuffer(raw,dtype=np.float32).copy()).reshape(N,self.stride)
    def close(self):
        for p in self.ps:p.stdin.close()
        for p in self.ps:p.wait()

class Direct(nn.Module):
    def __init__(self):
        super().__init__()
        self.enc=nn.Sequential(nn.Linear(149,64),nn.Tanh())
        self.gru=nn.GRU(64,64)
        self.head=nn.Linear(64,8)
        self.value=nn.Linear(64,1)
        self.std=nn.Parameter(torch.full((3,),-.55))
        with torch.no_grad():self.head.bias[3:]=torch.tensor([1.,.6,-1.,-.6,-1.5])
    def forward(self,x,state=None,a=None):
        y,state=self.gru(self.enc(x),state)
        out=self.head(y)
        motion=Normal(out[...,:3],self.std.clamp(-1.8,-.15).exp())
        op=Categorical(logits=out[...,3:].masked_fill(x[...,16:21]==0,-1e8))
        if a is None:a=torch.cat([motion.sample(),op.sample().unsqueeze(-1)],-1)
        logp=motion.log_prob(a[...,:3]).sum(-1)+op.log_prob(a[...,3].long())
        entropy=motion.entropy().sum(-1)+op.entropy()
        return a,logp,self.value(y).squeeze(-1),entropy,state

def improve(h,opt,history):
    x,a,old,v,r=[torch.stack(z) for z in zip(*history)]
    adv=torch.empty_like(v)
    gae=0
    for i in reversed(range(len(r))):
        gae=r[i]-v[i]+(.995*v[i+1] if i+1<len(r) else 0)+.97*gae
        adv[i]=gae
    ret=adv+v
    adv=(adv-adv.mean())/(adv.std()+1e-6)
    for _ in range(3):
        _,logp,val,ent,_=h(x,a=a)
        ratio=(logp-old).clamp(-12,12).exp()
        loss=(-torch.minimum(ratio*adv,ratio.clamp(.8,1.2)*adv)+.4*(val-ret).square()-.004*ent).mean()
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(h.parameters(),.7,error_if_nonfinite=True)
        opt.step()

@torch.no_grad()
def score(pool,s):
    data=pool.run(reset=list(range(N)),benchmark=True)
    hits=torch.zeros(N)
    state=None
    for _ in range(30):
        logits,_,state=s(data[:,4:20],state,True)
        data=pool.run(modes=logits.argmax(-1).tolist())
        hits+=data[:,0]
    return float(hits.mean()/300)

@torch.no_grad()
def play(pool,seed,h,s):
    data=pool.run(reset=list(range(seed,seed+N)))
    hs=ss=None
    bh,sh=[],[]
    seen=grabs=0
    for tick in range(90):
        x=data[:,20:].reshape(1,2*N,149)
        a,p,v,_,hs=h(x,hs)
        cmd=a[0].clone()
        cmd[:,:3]=cmd[:,:3].tanh()
        modes=None
        if tick>=30 and tick%2==0:
            row,ss=sample(s,data[:,4:20],ss)
            modes=row[1].tolist()
            hits=torch.zeros(N)
        data=pool.run(actions=cmd.reshape(N,2,4).tolist(),modes=modes)
        if tick==29:closed=float(data[:,3].mean())
        r=.025*data[:,2]
        if tick>=30:
            hits+=data[:,0]
            seen+=float(data[:,0].mean())
            r=r+.1*(1-.4*data[:,0])
            if tick%2:sh.append((*row,hits/5-1,torch.ones(N)))
        grabs+=float(data[:,1].mean())
        bh.append((x[0],a[0],p[0],v[0],r.repeat_interleave(2)))
    return bh,sh,seen/300,grabs,closed

def run(pool,args):
    out=ROOT/'league-runs'/args.name
    out.mkdir(parents=True,exist_ok=True)
    h,s=Direct(),Memory(False)
    ho=torch.optim.Adam(h.parameters(),lr=.00035)
    so=torch.optim.Adam(s.parameters(),lr=.00014)
    path=out/'latest.pt'
    start=0
    if path.exists():
        d=torch.load(path,weights_only=True)
        start=d['batch']
        for k,m in zip(['h','s','ho','so'],[h,s,ho,so]):m.load_state_dict(d[k])
        rivals=d['rivals']
        torch.set_rng_state(d['rng'])
        random.setstate(d['random'])
    else:
        rivals=[]
        for file in sorted((ROOT/'league-runs/visibility').glob('pair-*.pt')):
            params=torch.load(file,weights_only=True)['s']
            s.load_state_dict(params)
            rank=score(pool,s)
            print(file.name,'slit visibility',rank,flush=True)
            rivals.append((rank,file.stem,params))
        rivals.sort(key=lambda x:-x[0])
        s.load_state_dict(rivals[0][2])
    rival=Memory(False)
    now=time.time()
    assert args.episodes%N==0
    print('start',start*N,'target',args.episodes,'strongest',rivals[0][1],flush=True)
    for i in range(start,args.episodes//N):
        if i%2:
            _,name,params=random.choice(rivals[:3])
            rival.load_state_dict(params)
        else:name='current'
        bh,sh,seen,grabs,closed=play(pool,8000000+i*N,h,rival if i%2 else s)
        improve(h,ho,bh)
        if i%2==0:update(s,so,sh,epochs=3)
        n=i+1
        print('episodes',n*N,'rival',name,'seen',round(seen,4),'grabs',round(grabs,2),'closed',round(closed,4),'seconds',round(time.time()-now,1),flush=True)
        if n%250==0:
            rank=score(pool,s)
            rivals.append((rank,str(n*N),copy.deepcopy(s.state_dict())))
            rivals=sorted(rivals,key=lambda r:-r[0])[:6]
            print('slit score',rank,'leader',rivals[0][:2],flush=True)
        if n==1 or n%10==0 or n*N==args.episodes:
            state=dict(batch=n,h=h.state_dict(),s=s.state_dict(),ho=ho.state_dict(),so=so.state_dict(),
                       rivals=rivals,rng=torch.get_rng_state(),random=random.getstate())
            tmp=out/'pending.pt'
            torch.save(state,tmp)
            tmp.replace(path)
            if n%250==0 or n*N==args.episodes:
                torch.save(dict(h=state['h'],s=state['s']),out/f'pair-{n*N}.pt')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--episodes',type=int,default=500000)
    parser.add_argument('--name',default='direct')
    args=parser.parse_args()
    pool=Pool()
    try:run(pool,args)
    finally:pool.close()
