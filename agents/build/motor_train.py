"""Imitate a damped controller and refine continuous commands with Gaussian PPO."""
from train import ROOT,torch,nn,json,subprocess

def network():
    return nn.Sequential(nn.Linear(24,64),nn.Tanh(),nn.Linear(64,64),nn.Tanh(),nn.Linear(64,3),nn.Tanh())

def export(net):
    return {k:v.tolist() for k,v in net.state_dict().items()}

def improve(net,opt,x,y,adv,std,epochs=3):
    with torch.no_grad():
        old=net(x)
        adv=(adv-adv.mean())/(adv.std()+1e-6)
    for _ in range(epochs):
        pred=net(x)
        log_ratio=((old-y).square()-(pred-y).square()).sum(-1)/(2*std**2)
        ratio=log_ratio.clamp(-10,10).exp()
        loss=-torch.minimum(ratio*adv,ratio.clamp(.8,1.2)*adv).mean()
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(),1.)
        opt.step()

def run():
    net=network()
    workers=[subprocess.Popen(['node','drills.mjs'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) for _ in range(6)]
    def batch(seed,stage,weights=None,std=0):
        for i,p in enumerate(workers):
            p.stdin.write(json.dumps(dict(start=seed+i*24,n=24,stage=stage,weights=weights,std=std))+'\n')
            p.stdin.flush()
        episodes=[e for p in workers for e in json.loads(p.stdout.readline())]
        rows=[row for ep,_ in episodes for row in ep]
        x,y,r=[torch.tensor(v,dtype=torch.float32) for v in zip(*rows)]
        return x,y,r.reshape(-1,8),sum(e for _,e in episodes)/len(episodes)
    try:
        demos=[]
        for stage in range(1,5):
            for j in range(6):
                x,y,_,_=batch(stage*10000+j*144,stage,std=.13)
                demos.append((x,y))
        x,y=[torch.cat(col) for col in zip(*demos)]
        opt=torch.optim.Adam(net.parameters(),lr=.003)
        for _ in range(18):
            for idx in torch.randperm(len(x)).split(256):
                loss=(net(x[idx])-y[idx]).square().mean()
                opt.zero_grad()
                loss.backward()
                opt.step()
        print('imitation',len(x),float(loss.detach()),flush=True)
        opt=torch.optim.Adam(net.parameters(),lr=.00025)
        best=float('inf')
        for stage in range(5):
            if stage:
                for j in range(24):
                    x,y,r,_=batch(300000+stage*10000+j*144,stage,export(net),.095)
                    for t in range(6,-1,-1):r[:,t]+=.92*r[:,t+1]
                    adv=r-r.mean(0)
                    improve(net,opt,x,y,adv.flatten(),.095)
            val=[batch(700000+i*144,i,export(net))[3] for i in range(1,5)]
            print('stage',stage,'mean pose error',val,flush=True)
            if sum(val)<best:
                best=sum(val)
                (ROOT/'snap-motor.json').write_text(json.dumps(export(net)))
    finally:
        for p in workers:p.stdin.close();p.wait()

if __name__=='__main__':run()
