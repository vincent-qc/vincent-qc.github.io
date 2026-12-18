"""Fresh construction curriculum on the 25-unit Quad."""
from partners import ROOT,N,torch,random,Partners,Hiders,MixedPool,improve,update,play,time
import argparse

def stage_for(episodes):
    return 1+sum(episodes>=k for k in (20000,40000,70000,100000,250000,400000))

def train(pool,out,smoke):
    out.mkdir(parents=True,exist_ok=True)
    path=out/'latest.pt'
    h,s=Hiders(True),Partners(True,bearings=True)
    ho=torch.optim.Adam(h.parameters(),lr=.00035)
    so=torch.optim.Adam([p for k,p in s.named_parameters() if k!='bearing.weight'],lr=.00014)
    def add_bearings():so.add_param_group(dict(params=s.bearing.parameters(),lr=.001))
    def load_pair(d):
        if not d.get('bearings'):d['s']['bearing.weight']=torch.zeros_like(s.bearing.weight)
        s.load_state_dict(d['s'])
    start=0
    if path.exists():
        d=torch.load(path,weights_only=True)
        load_pair(d)
        h.load_state_dict(d['h'])
        ho.load_state_dict(d['ho'])
        if d.get('bearings'):add_bearings()
        so.load_state_dict(d['so'])
        start=d['batch']
        torch.set_rng_state(d['rng'])
        random.setstate(d['random'])
    else:
        d=torch.load(ROOT/'league-runs/partners/pair-600000.pt',weights_only=True)
        load_pair(d)
    if not d.get('bearings'):add_bearings()
    now=time.time()
    stop=7 if smoke else 500000//N
    print('bearings ±5deg','start',start*N,'target',stop*N,'duo 32 trio 48',flush=True)
    for i in range(start,stop):
        stage=i+1 if smoke else stage_for(i*N)
        bh,sh,duo,_,grabs,closed,trio,home=play(pool,12000000+i*N,h,s,pressure=True,trios=True,territory=True,stage=stage)
        improve(h,ho,bh)
        for name,param in s.named_parameters():
            param.requires_grad_(stage>=5 or name=='bearing.weight')
        update(s,so,sh,epochs=3)
        n=i+1
        print('episodes',n*N,'stage',stage,'duo_seen',round(duo,4),'trio_seen',round(trio,4),'grabs',round(grabs,2),'closed',closed,'home_hidden',round(home,4),'seconds',round(time.time()-now,1),flush=True)
        if n==start+1 or n%10==0 or n==stop:
            state=dict(moveScale=1.25,bearings=True,batch=n,stage=stage,trios=True,pressure=True,territory=True,h=h.state_dict(),s=s.state_dict(),
                ho=ho.state_dict(),so=so.state_dict(),rng=torch.get_rng_state(),random=random.getstate())
            tmp=out/'pending.pt'
            torch.save(state,tmp)
            tmp.replace(path)
            if n%250==0 or stage_for(n*N)!=stage or n==stop:
                torch.save({k:v for k,v in state.items() if k not in ('ho','so','rng','random')},out/f'pair-{n*N}.pt')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--smoke',action='store_true')
    args=parser.parse_args()
    pool=MixedPool()
    pool.stride=359
    try:train(pool,ROOT/'league-runs'/('quad25-smoke' if args.smoke else 'quad25'),args.smoke)
    finally:pool.close()
