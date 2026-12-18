"""Balanced construction imitation followed by shared-reward PPO."""
import argparse
from train import ROOT, N, WORKERS, torch, nn, np, json, subprocess, Pool
from quad_train import Builders, update

DIM=44
class TeamWorlds(Pool):
    def __init__(self,dim=DIM):
        self.dim=dim
        args=['node','team_worker.mjs']+(['--relative'] if dim!=DIM else [])
        self.ps=[subprocess.Popen(args,cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE) for _ in range(WORKERS)]
    def run(self,**kw):
        n=N//WORKERS
        for i,p in enumerate(self.ps):
            req={k:v[i*n:(i+1)*n] if isinstance(v,list) else v for k,v in kw.items()}
            p.stdin.write((json.dumps(req)+'\n').encode())
            p.stdin.flush()
        stride=1+7*self.dim
        buf=b''.join(p.stdout.read(stride*4*n) for p in self.ps)
        data=torch.from_numpy(np.frombuffer(buf,dtype=np.float32).copy()).view(N,stride)
        return data[:,1:].reshape(N,7,self.dim),data[:,0]

def train(pool,refine=False):
    net=Builders(True)
    net.emb=nn.Linear(DIM,24)
    source='locks.json' if refine else 'fountain.json'
    prefix='snap-tip' if refine else 'snap-pose'
    prior=json.loads((ROOT/source).read_text())
    state={k:torch.tensor(v) for k,v in prior.items() if not k.startswith('hunt.')}
    if not refine:
        state['emb.weight']=nn.functional.pad(state['emb.weight'],(0,DIM-16))
        for key in ('head.weight','head.bias','wait.weight','wait.bias'):
            del state[key]
    net.load_state_dict(state,strict=False)
    def save(j):
        out={**prior,**{k:v.tolist() for k,v in net.state_dict().items() if not k.startswith('value')}}
        (ROOT/f'{prefix}-{j}.json').write_text(json.dumps(out,separators=(',',':')))
    if not refine:
        demos=[json.loads(line) for line in (ROOT/'snap-pose-demos.json').open()]
        assert len(demos)==1512
        rows=[(x,a,(1+3*d['closed']+min(2,d['joins']))*(4 if a%6==1 else 1)) for d in demos for x,a in d['rows']]
        print('plans, closed, decisions',len(demos),sum(d['closed'] for d in demos),len(rows),flush=True)
        x=torch.zeros(len(rows),7,DIM)
        x[:,:,10]=2
        for i,(obs,_,_) in enumerate(rows):
            x[i,:len(obs)//DIM]=torch.tensor(obs).reshape(-1,DIM)
        ids=torch.tensor([r[1] for r in rows])
        weights=torch.tensor([r[2] for r in rows],dtype=torch.float32)
        opt=torch.optim.Adam(net.parameters(),lr=.002)
        for epoch in range(9):
            for idx in torch.randperm(len(rows)).split(256):
                loss=nn.functional.cross_entropy(net(x[idx])[0],ids[idx],reduction='none')
                opt.zero_grad()
                (loss*weights[idx]).mean().backward()
                opt.step()
            print('bc',epoch+1,loss.mean().item(),flush=True)
    save(0)
    opt=torch.optim.Adam(net.parameters(),lr=.00045 if refine else .00065)
    base=2600000 if refine else 2400000
    for j in range(60 if refine else 80):
        obs,_=pool.run(reset=list(range(base+j*N,base+(j+1)*N)))
        history=[]
        with torch.no_grad():
            for t in range(7):
                decisions=[]
                for seat in range(2):
                    logits,v=net(obs)
                    dist=torch.distributions.Categorical(logits=logits)
                    a=dist.sample()
                    decisions.append((obs,a,dist.log_prob(a),v))
                    if not seat:
                        first=a.tolist()
                        obs,_=pool.run(first=first)
                    else:
                        obs,r=pool.run(first=first,second=a.tolist())
                # Swap back to dragon order so each value follows the same actor.
                pair=[torch.stack(z,dim=1) for z in zip(*decisions[::1 if t%2==0 else -1])]
                history.append((*pair,r[:,None].expand(-1,2),torch.ones_like(pair[-1])))
        update(net,opt,history)
        print('ppo',j+1,sum(h[4] for h in history).mean().item(),flush=True)
        if (j+1)%10==0:save(j+1)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument("--refine",action="store_true")
    args=parser.parse_args()
    pool=TeamWorlds()
    try:train(pool,args.refine)
    finally:pool.close()
