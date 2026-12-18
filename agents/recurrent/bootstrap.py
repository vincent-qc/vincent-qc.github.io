"""Generate demonstrations with actual contacts in random arenas, then fine-tune with PPO."""
import time, json
from copy import deepcopy
import torch
from train_open import ROOT, N, T, D, Pool, OpenNet, likelihood, collect, optimize, random

def expert(x,age):
    # [world, actor, direction, feature]. Only use the same sensors as the learner.
    directions=x[...,:108].view(N,4,9,12)
    still,free,collision,momentum,progress,sight,split,edge,cover,fresh,retry,center=directions.unbind(-1)
    hiding=torch.tensor([True,True,False,False])[None,:,None]
    visible=x[...,114:115].bool()
    contact=x[...,115:116].bool()
    escaping=x[...,116:117].bool()
    # Seekers patrol new ground until they can pursue a sighting. Hiders
    # follow cover, breaking sight while retaining an exit away from edges.
    patrol=2.4*fresh+.55*split+.8*center
    chase=4.6*progress+1.6*sight+.55*fresh
    evade=-2.5*progress-4*sight+1.15*fresh-.6*cover
    hide=2.7*fresh+.45*split-.95*cover
    role=torch.where(hiding,torch.where(contact,evade,hide),torch.where(contact,chase,patrol))
    safe=1.3*free-4.2*collision+1.6*edge-4*retry-4*still
    score=role+safe+torch.where(escaping,0.,2.1)*momentum
    # Select examples stochastically to include recovery from suboptimal steps.
    move=torch.multinomial((score/.65).flatten(0,1).softmax(-1),1).reshape(N,4)
    holding=x[...,113].bool()
    grab=x[...,109].bool() & ~visible.squeeze(-1) & ~escaping.squeeze(-1)
    finish=holding & ((age>=3)|escaping.squeeze(-1))
    lock=finish & hiding.squeeze(-1) & ~escaping.squeeze(-1)
    key=grab.long()+2*finish.long()+lock.long()
    turn=(holding & ~finish & (age==2) & (torch.rand(N,4)<.25)).long()
    return torch.stack([move,key,turn],-1)


@torch.no_grad()
def demonstrate(pool,base):
    x,_=pool.run(list(range(base,base+N)),reset=True)
    age=torch.zeros(N,4)
    obs=[];labels=[]
    for _ in range(T):
        age=(age+1)*x[...,113]
        a=expert(x,age)
        obs.append(x);labels.append(a)
        x,_=pool.run(a.tolist())
    return torch.stack(obs),torch.stack(labels)


def bc(net,x,a,side):
    parts,_,_=net(x)
    start=20 if side else 0
    return -likelihood(parts,a)[start:].mean()


def train(pool):
    start=time.time()
    demos=[demonstrate(pool,350000+i*N) for i in range(3)]
    nets=[OpenNet(),OpenNet()]
    for side,net in enumerate(nets):
        x,a=[torch.cat([d[k][:,:,2*side:2*side+2].flatten(1,2) for d in demos],1)
             for k in range(2)]
        opt=torch.optim.Adam(net.parameters(),lr=.012)
        for i in range(120):
            ids=torch.randperm(x.shape[1])[:64]
            loss=bc(net,x[:,ids],a[:,ids],side)
            opt.zero_grad()
            loss.backward()
            opt.step()
        print('BC',side,loss.item(),'time',time.time()-start,flush=True)
    def save(j):
        weights=[{k:v.detach().numpy().tolist() for k,v in n.state_dict().items()} for n in nets]
        (ROOT/f'boot-{j}.json').write_text(json.dumps(weights,separators=(',',':')))
    save(0)
    past=[deepcopy(nets)]
    opts=[torch.optim.Adam(net.parameters(),lr=.00065) for net in nets]
    for j in range(80):
        pair=nets.copy()
        frozen=j%2 if j%5 in (2,3) else -1
        if frozen>=0:pair[frozen]=random.choice(past)[frozen]
        batch=collect(pool,pair,j)
        for side in range(2):
            if side==frozen:continue
            optimize(side,nets[side],opts[side],batch)
        if (j+1)%5==0:
            past.append(deepcopy(nets))
            save(j+1)
            print('PPO',j+1,'steps',(j+1)*N*180,'elapsed',round(time.time()-start,1),flush=True)

if __name__=='__main__':
    pool=Pool(anti_camp=True)
    try:train(pool)
    finally:pool.close()
