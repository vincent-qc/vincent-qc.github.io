"""Distill successful endpoint trajectories before gated motor PPO."""
from motor_train import network, export, improve, ROOT, torch, json, subprocess
def train():
    net=network()
    prior=json.loads((ROOT/'vision.json').read_text())['motor']
    net.load_state_dict({k:torch.tensor(v) for k,v in prior.items()})
    pool=[subprocess.Popen(['node','drills.mjs'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) for _ in range(6)]
    def run(stage,seed,weights,std=0):
        for i,p in enumerate(pool):
            print(json.dumps(dict(start=seed+i*24,n=24,stage=stage,weights=weights,std=std)),file=p.stdin,flush=True)
        return [e for p in pool for e in json.loads(p.stdout.readline())]
    try:
        demos=[row for s in [2,3,1,4] for j in range(5) for ep,e in run(s,5000000+s*10000+j*144,prior,.055) if e<.18 for row in ep]
        print('successful demonstrations',len(demos)//8,flush=True)
        x,y,_=map(torch.tensor,zip(*demos))
        opt=torch.optim.Adam(net.parameters(),lr=.00025)
        for _ in range(6):
            for ix in torch.randperm(len(x)).split(256):
                loss=(net(x[ix])-y[ix]).square().mean()
                opt.zero_grad();loss.backward();opt.step()
        for s,minimum in [(2,.55),(3,.45),(1,.55),(4,.30)]:
            opt=torch.optim.Adam(net.parameters(),lr=.00012)
            best=-1
            for j in range(32):
                episodes=run(s,5200000+s*10000+j*144,export(net),.07)
                x,y,r=map(torch.tensor,zip(*(row for ep,e in episodes for row in ep)))
                r=r.reshape(-1,8)
                for t in range(6,-1,-1):r[:,t]+=.92*r[:,t+1]
                improve(net,opt,x,y,(r-r.mean(0)).flatten(),.07)
                if j%4==3:
                    val=run(s,5300000+s*1000,export(net))
                    rate=sum(e<.32 for _,e in val)/len(val)
                    print('stage',s,j+1,rate,flush=True)
                    if rate>best:best,params=rate,export(net)
                    if best>=minimum:break
            net.load_state_dict({k:torch.tensor(v) for k,v in params.items()})
            (ROOT/'snap-precision.json').write_text(json.dumps(params))
            if best<minimum:raise RuntimeError('motor gate missed')
    finally:
        for p in pool:p.stdin.close();p.wait()
if __name__=='__main__':train()
