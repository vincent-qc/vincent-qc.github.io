"""Continue a direct checkpoint with shared observations and mixed team sizes."""
from direct import Direct,Memory,Pool,N,ROOT,torch,nn,improve,update,sample,random,time
import argparse

class MixedPool(Pool):
    stride=337

class Hiders(Direct):
    def __init__(self):
        super().__init__()
        self.extra=nn.Linear(3,149,bias=False)
        nn.init.zeros_(self.extra.weight)
    def forward(self,x,state=None,a=None):
        # Preserve the exact interaction mask in the original input.
        residual=self.extra(x[...,149:])
        residual[...,16:21]=0
        return super().forward(x[...,:149]+residual,state,a)

class Partners(Memory):
    def __init__(self):
        super().__init__(False)
        self.extra=nn.Linear(26,16,bias=False)
        nn.init.zeros_(self.extra.weight)
    def forward(self,x,h=None,step=False):
        return super().forward(x[...,:16]+self.extra(x[...,16:]),h,step)

def shared(data,duo):
    own=torch.stack((data[:,4:20],data[:,318:334]),1)
    peer=own.flip(1)
    rel=peer[:,:,:2]-own[:,:,:2]
    prev=data[:,334:336].flip(1)
    action=(prev.unsqueeze(-1)==torch.arange(7)).float()
    present=duo[:,None,None].expand(-1,2,1)
    channel=torch.cat((peer,rel,action,present),-1)*present
    return torch.cat((own,channel),-1).reshape(2*N,42)

@torch.no_grad()
def play(pool,seed,h,s,old=None,pressure=False):
    prep=50 if pressure else 30
    duo=torch.randperm(N)<60
    active=torch.stack((torch.ones_like(duo),duo),1)
    if old is not None:active[~duo]=False
    data=pool.run(reset=list(range(seed,seed+N)),duos=duo.tolist(),pressure=pressure)
    hs=ss=os=None
    bh,sh=[],[]
    seen=torch.zeros(N)
    grabs=0
    for tick in range(prep+60):
        raw=data[:,20:318].reshape(N,2,149)
        extra=torch.cat((data[:,318:320],duo[:,None]),1)[:,None,:].expand(-1,2,3)
        if pressure:
            # Mask only the hider inputs. The seekers still share observations.
            extra=extra.clone()
            extra[:,:,:2]*=data[:,337:339,None]
        x=torch.cat((raw,extra),2).reshape(1,2*N,152)
        a,p,v,_,hs=h(x,hs)
        cmd=a[0].clone()
        cmd[:,:3]=cmd[:,:3].tanh()
        modes=None
        if tick>=prep and tick%2==0:
            row,ss=sample(s,shared(data,duo),ss)
            ids=row[1].reshape(N,2).clone()
            if old is not None:
                other,os=sample(old,data[~duo,4:20],os)
                ids[~duo,0]=other[1]
            modes=ids.tolist()
            hits=torch.zeros(N)
        data=pool.run(actions=cmd.reshape(N,2,4).tolist(),modes=modes)
        if tick==prep-1:closed=float(data[:,3].mean())
        r=.025*data[:,2]
        if tick>=prep:
            hits+=data[:,0]
            seen+=data[:,0]
            r=r+.1*(1-.4*data[:,0])
            if tick%2:
                reward=hits/5-1+.025*data[:,336]
                sh.append((*row,reward.repeat_interleave(2),active.flatten().float()))
        grabs+=float(data[:,1].mean())
        bh.append((x[0],a[0],p[0],v[0],r.repeat_interleave(2)))
    return bh,sh,float(seen[duo].mean()/300),float(seen[~duo].mean()/300),grabs,closed

def train(pool,args):
    out=ROOT/'league-runs'/args.name
    out.mkdir(parents=True,exist_ok=True)
    path=out/'latest.pt'
    resume=path.exists()
    d=torch.load(path if resume else out/'handoff.pt',weights_only=True)
    args.pressure=args.pressure or d.get('pressure',False)
    pool.stride=339 if args.pressure else 337
    h,s=Hiders(),Partners()
    rivals=d['rivals']
    h.load_state_dict(d['h'],strict=resume)
    s.load_state_dict(d['s'] if resume else rivals[0][2],strict=resume)
    ho=torch.optim.Adam([p for k,p in h.named_parameters() if not k.startswith('extra.')],lr=.00035)
    if not resume:ho.load_state_dict(d['ho'])
    ho.add_param_group(dict(params=h.extra.parameters()))
    so=torch.optim.Adam(s.parameters(),lr=.00014)
    if resume:
        ho.load_state_dict(d['ho'])
        so.load_state_dict(d['so'])
    old=Memory(False)
    torch.set_rng_state(d['rng'])
    random.setstate(d['random'])
    start=d['batch']
    stop=start+args.test if args.test else 500000//N
    print('pressure',args.pressure,'start',start*N,'target',stop*N,'leader',rivals[0][1],'duo 60 solo 20',flush=True)
    now=time.time()
    for i in range(start,stop):
        if i%2:old.load_state_dict(random.choice(rivals[:3])[2])
        bh,sh,duo,solo,grabs,closed=play(pool,8000000+i*N,h,s,old if i%2 else None,args.pressure)
        improve(h,ho,bh)
        update(s,so,sh,epochs=3)
        n=i+1
        print('episodes',n*N,'duo_seen',round(duo,4),'solo_seen',round(solo,4),'grabs',round(grabs,2),'closed',round(closed,4),'seconds',round(time.time()-now,1),flush=True)
        if i==start or n%10==0 or n==stop:
            state=dict(pressure=args.pressure,batch=n,h=h.state_dict(),s=s.state_dict(),ho=ho.state_dict(),so=so.state_dict(),
                       rivals=rivals,rng=torch.get_rng_state(),random=random.getstate())
            tmp=out/'pending.pt'
            torch.save(state,tmp)
            tmp.replace(path)
            if n%250==0 or n==stop:
                torch.save(dict(pressure=args.pressure,h=state['h'],s=state['s']),out/f'pair-{n*N}.pt')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--name',default='partners')
    parser.add_argument('--pressure',action='store_true')
    parser.add_argument('--test',type=int,default=0)
    args=parser.parse_args()
    pool=MixedPool()
    try:train(pool,args)
    finally:pool.close()
