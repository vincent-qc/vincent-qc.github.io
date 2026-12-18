"""Recurrent PPO with full-sequence updates and frozen historical rivals."""
from vision_train import Vision,VisionWorlds,ROOT,N,torch,nn,json,time,update
from quad_train import Seeker
import argparse,copy,random

class Memory(nn.Module):
    def __init__(self,build):
        super().__init__()
        self.build=build
        self.base=Vision() if build else Seeker()
        if not build:self.base.action=nn.Linear(32,7)
        self.gru=nn.GRU(53 if build else 16,32)
        self.policy=nn.Linear(32,92 if build else 7)
        self.critic=nn.Linear(32,1)
        nn.init.zeros_(self.policy.weight)
        nn.init.zeros_(self.policy.bias)

    def forward(self,x,h=None,step=False):
        logits,val=self.base(x)
        if self.build:
            rows=x[...,:483].reshape(*x.shape[:-1],7,69)
            valid=rows[...,10:11]!=2
            x=(rows[...,:53]*valid).sum(-2)/valid.sum(-2).clamp_min(1)
        if step:x=x.unsqueeze(0)
        seq,h=self.gru(x.reshape(x.size(0),-1,x.size(-1)),h)
        seq=seq.reshape(*val.shape,32)
        result=(logits+self.policy(seq),val+self.critic(seq).squeeze(-1))
        return (*result,h) if step else result

def init():
    weights=json.loads((ROOT/'duel.json').read_text())
    h,s=Memory(True),Memory(False)
    h.base.load_state_dict({k:torch.tensor(v) for k,v in weights.items() if k in h.base.state_dict()},strict=False)
    with torch.no_grad():
        for k,p in s.base.named_parameters():
            if 'hunt.'+k in weights:
                v=torch.tensor(weights['hunt.'+k])
                p[:len(v)].copy_(v)
    return h,s,weights['motor']

def sample(net,x,h):
    logits,v,h=net(x,h,True)
    dist=torch.distributions.Categorical(logits=logits)
    a=dist.sample()
    return (x,a,dist.log_prob(a),v),h

@torch.no_grad()
def rollout(pool,h,s,motor,seed):
    obs,_=pool.run(reset=list(range(seed,seed+N)),motor=motor,league=True)
    bh,sh=[],[]
    memory=[None,None]
    for t in range(7):
        pair=[None,None]
        for seat in range(2):
            i=(t+seat)%2
            pair[i],memory[i]=sample(h,obs,memory[i])
            ids=pair[i][1].tolist()
            if seat==0:
                first=ids
                obs,_=pool.run(first=first)
            else:obs,r=pool.run(first=first,second=ids,duel=True)
        bh.append((*[torch.stack(z,1) for z in zip(*pair)],r[:,None].repeat(1,2),torch.ones(N,2)))
    closed=obs[:,16].mean().item()
    eye,state=obs[:,:16],None
    total=torch.zeros(N)
    for _ in range(30):
        row,state=sample(s,eye,state)
        data,r=pool.run(chase=row[1].tolist())
        eye=data[:,1:]
        total+=r
        sh.append((*row,r,torch.ones(N)))
    bh[-1][-2].sub_(total[:,None]/30)
    return bh,sh,closed,float((total.mean()/30+1)/2)

def run(pool,args):
    h,s,motor=init()
    ho=torch.optim.Adam(h.parameters(),lr=.00012)
    so=torch.optim.Adam(s.parameters(),lr=.00045)
    past=[copy.deepcopy((h,s))]
    out=ROOT/'league-runs'/args.name
    out.mkdir(parents=True,exist_ok=True)
    start=0
    path=out/'latest.pt'
    if path.exists():
        d=torch.load(path,weights_only=True)
        start=d['batch']
        for k,m in zip(['h','s','ho','so'],[h,s,ho,so]):m.load_state_dict(d[k])
        for ph,ps in d['past']:
            a,b=copy.deepcopy((h,s))
            a.load_state_dict(ph);b.load_state_dict(ps)
            past.append((a,b))
        torch.set_rng_state(d['rng'])
        random.setstate(d['random'])
    now=time.time()
    batches=(args.episodes+N-1)//N
    print('start',start,'target',N*batches,flush=True)
    for i in range(start,batches):
        ph,ps=random.choice(past)
        bh,sh,closed,seen=rollout(pool,ph if i%4==1 else h,ps if i%4==3 else s,motor,6100000+i*N)
        if i%4!=1:update(h,ho,bh,epochs=3)
        if i%4!=3:update(s,so,sh,epochs=3)
        n=i+1
        print('episodes',n*N,'seen',round(seen,4),'closed',round(closed,4),'seconds',round(time.time()-now,1),flush=True)
        if n%32==0:
            past.append(copy.deepcopy((h,s)))
            if len(past)>9:past.pop(1)
        if n%10==0 or n==batches or n==1:
            state=dict(batch=n,h=h.state_dict(),s=s.state_dict(),ho=ho.state_dict(),so=so.state_dict(),
                       rng=torch.get_rng_state(),random=random.getstate(),
                       past=[(a.state_dict(),b.state_dict()) for a,b in past[1:]])
            tmp=out/'pending.pt'
            torch.save(state,tmp)
            tmp.replace(path)
            if n%64==0 or n==batches:
                torch.save(dict(h=state['h'],s=state['s']),out/f'pair-{n*N}.pt')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--episodes',type=int,default=100000)
    parser.add_argument('--name',default='visibility')
    args=parser.parse_args()
    pool=VisionWorlds()
    try:run(pool,args)
    finally:pool.close()
