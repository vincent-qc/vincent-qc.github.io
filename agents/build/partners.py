"""Continue a direct checkpoint with shared observations and mixed team sizes."""
from direct import Direct,Memory,Pool,N,ROOT,torch,nn,improve,update,sample,random,time
import argparse

class MixedPool(Pool):
    stride=337

class Hiders(Direct):
    def __init__(self,trios=False):
        super().__init__()
        self.extra=nn.Linear(6 if trios else 3,149,bias=False)
        nn.init.zeros_(self.extra.weight)
    def forward(self,x,state=None,a=None):
        # Preserve the exact interaction mask in the original input.
        residual=self.extra(x[...,149:])
        residual[...,16:21]=0
        return super().forward(x[...,:149]+residual,state,a)

class Partners(Memory):
    def __init__(self,trios=False,bearings=False):
        super().__init__(False)
        self.bearing=nn.Linear(12,16,bias=False) if bearings else None
        if bearings:nn.init.zeros_(self.bearing.weight)
        self.extra=nn.Linear(52 if trios else 26,16,bias=False)
        nn.init.zeros_(self.extra.weight)
    def forward(self,x,h=None,step=False):
        if self.bearing is None:
            return super().forward(x[...,:16]+self.extra(x[...,16:]),h,step)
        return super().forward(x[...,:16]+self.extra(x[...,16:-12])+self.bearing(x[...,-12:]),h,step)

def directions(data,own,present):
    # Both actors' positions are in the same /10 units. Only transmit angles.
    targets=torch.stack([data[:,20:22],data[:,169:171]],1)
    delta=targets[:,None]-own[:,:,None,:2]
    yaw=torch.atan2(own[:,:,14],own[:,:,15])
    angle=torch.atan2(delta[...,0],delta[...,1])-yaw[:,:,None]
    angle+=(torch.rand_like(angle)*2-1)*(torch.pi/36)
    return torch.stack((angle.sin(),angle.cos()),-1).flatten(2)*present[:,:,None]

def shared(data,present,bearings=False):
    # Give each active seat its own observation first, followed by all
    # other active seats in index order. Missing channels are zeroed.
    count=present.size(1)
    own=torch.stack([data[:,i:i+16] for i in [4,318,339][:count]],1)
    prev=data[:,[334,335,355][:count]]
    parts=[own]
    if bearings:angles=directions(data,own,present)
    channels=[]
    for j in range(count-1):
        ids=[j+int(j>=i) for i in range(count)]
        peer=own[:,ids]
        rel=peer[:,:,:2]-own[:,:,:2]
        action=(prev[:,ids,None]==torch.arange(7)).float()
        mask=present[:,ids,None].float()
        parts.append(torch.cat((peer,rel,action,mask),-1)*mask)
        if bearings:channels.append(angles[:,ids])
    if bearings:parts.extend([angles,*channels])
    return torch.cat(parts,-1).reshape(N*count,-1)

def widen(t,cols):
    return nn.functional.pad(t,(0,cols-t.shape[1]))

def migrate(model,optimizer):
    # Preserve Adam moments for all existing channels on expansion.
    param=model.extra.weight
    for key,val in optimizer.state[param].items():
        if val.ndim==2:optimizer.state[param][key]=widen(val,param.size(1))

@torch.no_grad()
def play(pool,seed,h,s,old=None,pressure=False,trios=False,territory=False,stage=0):
    prep=50 if pressure else 30
    draw=torch.randperm(N)
    duo=draw<(N if stage else 72 if trios else 60)
    trio=draw<48 if trios else torch.zeros_like(duo)
    count=3 if trios else 2
    present=torch.stack([torch.ones_like(duo),duo,trio][:count],1)
    active=present.clone()
    if old is not None:active[~duo]=False
    data=pool.run(reset=list(range(seed,seed+N)),duos=duo.tolist(),pressure=pressure,trios=trio.tolist() if trios else None,home=territory,stage=stage)
    hs=ss=os=None
    bh,sh=[],[]
    seen=torch.zeros(N)
    grabs=home=0
    for tick in range(prep+60):
        raw=data[:,20:318].reshape(N,2,149)
        extra=torch.cat((data[:,318:320],duo[:,None]),1)[:,None,:].expand(-1,2,3)
        if pressure:
            # Mask only the hider inputs. The seekers still share observations.
            extra=extra.clone()
            extra[:,:,:2]*=data[:,337:339,None]
        if trios:
            third=data[:,None,339:341]*data[:,356:358,None]
            extra=torch.cat((extra,third,trio[:,None,None].expand(-1,2,1)),2)
        x=torch.cat((raw,extra),2).reshape(1,2*N,-1)
        a,p,v,_,hs=h(x,hs)
        cmd=a[0].clone()
        cmd[:,:3]=cmd[:,:3].tanh()
        modes=None
        if tick>=prep and tick%2==0:
            row,ss=sample(s,shared(data,present,s.bearing is not None),ss)
            ids=row[1].reshape(N,count).clone()
            if old is not None:
                other,os=sample(old,data[~duo,4:20],os)
                ids[~duo,0]=other[1]
            modes=ids.tolist()
            hits=torch.zeros(N)
        data=pool.run(actions=cmd.reshape(N,2,4).tolist(),modes=modes)
        if tick==prep-1:closed=float(data[:,3].mean())
        r=.025*data[:,2]
        if 0<stage<7 and tick<prep:
            # Fade the construction aid before measuring final self-play.
            weight=(7-stage)/6
            r+=weight*.12*data[:,2]
            if tick==prep-1:r+=weight*data[:,3]
        if tick>=prep:
            hits+=data[:,0]
            seen+=data[:,0]
            if territory:
                # Five ticks per decision. Preserve the original 0.1 reward scale.
                home+=float(data[:,358].mean())
                r=r+.02*territory_points(data[:,0],data[:,358])
            else:r=r+.1*(1-.4*data[:,0])
            if tick%2:
                reward=hits/5-1+.025*data[:,336]
                sh.append((*row,reward.repeat_interleave(count),active.flatten().float()))
        grabs+=float(data[:,1].mean())
        bh.append((x[0],a[0],p[0],v[0],r.repeat_interleave(2)))
    result=(bh,sh,float(seen[duo&~trio].mean()/300),0. if stage else float(seen[~duo].mean()/300),grabs,closed)
    if trios:result+= (float(seen[trio].mean()/300),)
    if territory:result+= (home/300,)
    return result

def territory_points(seen,home):
    return home+.1*(5-seen-home)-seen

def train(pool,args):
    out=ROOT/'league-runs'/args.name
    out.mkdir(parents=True,exist_ok=True)
    path=out/'latest.pt'
    resume=path.exists()
    d=torch.load(path if resume else out/'handoff.pt',weights_only=True)
    args.pressure=args.pressure or d.get('pressure',False)
    args.trios=args.trios or d.get('trios',False)
    if args.trios:
        assert args.pressure and resume
        for key,cols in [('h',6),('s',52)]:
            d[key]['extra.weight']=widen(d[key]['extra.weight'],cols)
    args.territory=args.territory or d.get('territory',False)
    if args.territory:assert args.trios
    pool.stride=359 if args.territory else 358 if args.trios else 339 if args.pressure else 337
    h,s=Hiders(args.trios),Partners(args.trios)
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
        if args.trios:
            migrate(h,ho)
            migrate(s,so)
    old=Memory(False)
    torch.set_rng_state(d['rng'])
    random.setstate(d['random'])
    start=d['batch']
    stop=start+args.test if args.test else (600000 if args.trios else 500000)//N
    print('territory',args.territory,'pressure',args.pressure,'start',start*N,'target',stop*N,'leader',rivals[0][1],'trio 48 duo 24 solo 8' if args.trios else 'duo 60 solo 20',flush=True)
    now=time.time()
    for i in range(start,stop):
        if i%2:old.load_state_dict(random.choice(rivals[:3])[2])
        bh,sh,duo,solo,grabs,closed,*three=play(pool,8000000+i*N,h,s,old if i%2 else None,args.pressure,args.trios,args.territory)
        improve(h,ho,bh)
        update(s,so,sh,epochs=3)
        n=i+1
        print('episodes',n*N,'duo_seen',round(duo,4),'solo_seen',round(solo,4),'grabs',round(grabs,2),'closed',round(closed,4),*(['trio_seen',round(three[0],4)] if three else []),*(['home_hidden',round(three[1],4)] if args.territory else []),'seconds',round(time.time()-now,1),flush=True)
        if i==start or n%10==0 or n==stop:
            state=dict(territory=args.territory,trios=args.trios,pressure=args.pressure,batch=n,h=h.state_dict(),s=s.state_dict(),ho=ho.state_dict(),so=so.state_dict(),
                       rivals=rivals,rng=torch.get_rng_state(),random=random.getstate())
            tmp=out/'pending.pt'
            torch.save(state,tmp)
            tmp.replace(path)
            if n%250==0 or n==stop:
                torch.save(dict(territory=args.territory,trios=args.trios,pressure=args.pressure,h=state['h'],s=state['s']),out/f'pair-{n*N}.pt')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--name',default='partners')
    parser.add_argument('--territory',action='store_true')
    parser.add_argument('--trios',action='store_true')
    parser.add_argument('--pressure',action='store_true')
    parser.add_argument('--test',type=int,default=0)
    args=parser.parse_args()
    pool=MixedPool()
    try:train(pool,args)
    finally:pool.close()
