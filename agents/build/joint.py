"""Joint PPO for the shared 2-second planner and the 250 ms carry policy."""
from train import ROOT,N,WORKERS,nn,torch,json
from team_train import TeamWorlds
from motor_train import network,export,improve
from quad_train import Builders,update

def train(pool):
    planner=Builders(True)
    planner.emb=nn.Linear(53,24)
    planner.head=nn.Linear(24,9)
    prior=json.loads((ROOT/'garden.json').read_text())
    planner.load_state_dict({k:torch.tensor(v) for k,v in prior.items()
                             if k in planner.state_dict()},strict=False)
    motor=network()
    motor.load_state_dict({k:torch.tensor(v) for k,v in json.loads((ROOT/'snap-motor.json').read_text()).items()})
    plan_opt=torch.optim.Adam(planner.parameters(),lr=.00022)
    drive_opt=torch.optim.Adam(motor.parameters(),lr=.000045)
    std=.075
    for j in range(48):
        base=3700000+N*j
        obs,_=pool.run(reset=list(range(base,base+N)),motor=export(motor),std=std)
        history=[]
        trace=[]
        with torch.no_grad():
            for t in range(7):
                decisions=[]
                for seat in range(2):
                    logits,v=planner(obs)
                    dist=torch.distributions.Categorical(logits=logits)
                    a=dist.sample()
                    decisions.append((obs,a,dist.log_prob(a),v))
                    if not seat:
                        first=a.tolist()
                        obs,_=pool.run(first=first)
                    else:
                        obs,r=pool.run(first=first,second=a.tolist())
                        for worker,p in enumerate(pool.ps):
                            for i,x,y in json.loads(p.stdout.readline()):
                                trace.append((t,worker*(N//WORKERS)+i,x,y))
                if t%2:decisions.reverse()
                pair=[torch.stack(z,dim=1) for z in zip(*decisions)]
                history.append((*pair,r[:,None].expand(-1,2),torch.ones_like(pair[-1])))
        # All commands during a carry share that decision's team return.
        returns=torch.stack([entry[4][:,0] for entry in history])
        for t in range(5,-1,-1):returns[t]+=.95*returns[t+1]
        advantage=returns-torch.stack([entry[3].mean(1) for entry in history])
        if trace:
            times,envs,x,y=zip(*trace)
            adv=advantage[list(times),list(envs)]
            improve(motor,drive_opt,torch.tensor(x),torch.tensor(y),adv,std,epochs=2)
        update(planner,plan_opt,history)
        print('joint',j+1,'samples',len(trace),'gap',round(obs[:,0,1].mean().item(),3),flush=True)
        if (j+1)%12==0:
            out={**prior,**{k:v.tolist() for k,v in planner.state_dict().items()
                           if not k.startswith('value')},'motor':export(motor)}
            (ROOT/f'snap-drive-{j+1}.json').write_text(json.dumps(out,separators=(',',':')))

if __name__=='__main__':
    pool=TeamWorlds(53)
    try:train(pool)
    finally:pool.close()
