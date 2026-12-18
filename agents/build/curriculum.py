"""Train relative placement skills from near-complete boxes to random Quads."""
import argparse
from train import ROOT, N, torch, nn, json, time
from quad_train import Builders, update
from team_train import TeamWorlds

def demonstrate(pool,net):
    # Start with the two side walls. Then each dragon finishes one end.
    samples=[]
    for j in range(24):
        base=3200000+j*N
        x,_=pool.run(reset=list(range(base,base+N)),lesson=4,horizon=140)
        rows=[]
        for t in range(7):
            for seat in range(2):
                right=bool((t+seat)%2)
                side=torch.where((x[:,0,29]>0)==right,3,1)
                piece=side if t<2 else torch.full_like(side,0 if right else 2)
                action=piece*9+(piece+2 if t in (0,2) else 0)
                legal=x[torch.arange(N),piece,38+action%9]>0
                action=torch.where(legal,action,63)
                rows.append((x,action))
                if not seat:
                    first=action.tolist()
                    x,_=pool.run(first=first)
                else:x,_=pool.run(first=first,second=action.tolist())
        success=x[:,0,0].bool()
        samples.extend((obs[success],ids[success]) for obs,ids in rows)
    obs,ids=[torch.cat(parts) for parts in zip(*samples)]
    print('successful demonstration rounds',len(ids)//14,flush=True)
    assert len(ids)>=14*N
    opt=torch.optim.Adam(net.parameters(),lr=.0015)
    for epoch in range(14):
        for idx in torch.randperm(len(ids)).split(128):
            loss=nn.functional.cross_entropy(net(obs[idx])[0],ids[idx])
            opt.zero_grad()
            loss.backward()
            opt.step()
    print('imitation loss',round(loss.item(),3),flush=True)

def train(pool,resume):
    net=Builders(True)
    net.emb=nn.Linear(53,24)
    net.head=nn.Linear(24,9)
    prior=json.loads((ROOT/'overlap.json').read_text())
    state={k:torch.tensor(v) for k,v in prior.items() if not k.startswith('hunt.')}
    state['emb.weight']=nn.functional.pad(state['emb.weight'],(0,9))
    for k in ['head.weight','head.bias']:
        state[k]=torch.cat((state[k],state[k][[2,3,2]].clone()))
    state['head.bias'][6:]-=.6
    net.load_state_dict(state,strict=False)
    start=time.time()
    batch=0
    for level,(minimum,steps) in enumerate([(96,3),(96,4),(80,5),(80,7),(176,7)],1):
        if resume and level<4:continue
        if level==4:
            if resume:
                saved=json.loads((ROOT/'snap-relative-3-80.json').read_text())
                net.load_state_dict({k:torch.tensor(v) for k,v in saved.items() if not k.startswith('hunt.')},strict=False)
            batch=272
            torch.manual_seed(784)
            nn.init.zeros_(net.value.weight)
            nn.init.zeros_(net.value.bias)
            demonstrate(pool,net)
        opt=torch.optim.Adam(net.parameters(),lr=.00032 if level<5 else .00025)
        completed=0
        for j in range(minimum+40):
            seed=3000000+batch*N
            obs,_=pool.run(reset=list(range(seed,seed+N)),lesson=level,horizon=steps*20)
            history=[]
            with torch.no_grad():
                for t in range(steps):
                    decisions=[]
                    for seat in range(2):
                        logits,v=net(obs)
                        dist=torch.distributions.Categorical(logits=logits)
                        a=dist.sample()
                        decisions.append((obs,a,dist.log_prob(a),v))
                        if not seat:
                            first=a.tolist()
                            obs,_=pool.run(first=first)
                        else:obs,r=pool.run(first=first,second=a.tolist())
                    if t%2:decisions.reverse()
                    pair=[torch.stack(z,dim=1) for z in zip(*decisions)]
                    history.append((*pair,r[:,None].expand(-1,2),torch.ones_like(pair[-1])))
            update(net,opt,history)
            batch+=1
            completed+=int(obs[:,0,0].sum())
            if (j+1)%8==0:
                print('level',level,'batch',j+1,'rounds',batch*N,'successes',completed,
                      'gap',round(obs[:,0,1].mean().item(),3),'elapsed',round(time.time()-start,1),flush=True)
            if (j+1)%32==0 or j+1>=minimum:
                out={**prior,**{k:v.tolist() for k,v in net.state_dict().items() if not k.startswith('value')}}
                (ROOT/f'snap-relative-{level}-{j+1}.json').write_text(json.dumps(out,separators=(',',':')))
            if j+1>=minimum and (completed>=N or level==5):break
        else:raise RuntimeError(f'Insufficient completed forts on level {level}')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--resume',action='store_true')
    args=parser.parse_args()
    pool=TeamWorlds(53)
    try:train(pool,args.resume)
    finally:pool.close()
