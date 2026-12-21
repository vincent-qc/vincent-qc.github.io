"""Train a joint plan ranker and a goal-conditioned continuous feedback policy."""
import json
import subprocess
import torch
from torch import nn
from torch.nn import functional as F
from train import ROOT, call

run = ROOT/'runs'/'dagger1'
torch.manual_seed(21)
torch.set_num_threads(2)
rank = nn.Sequential(nn.Linear(23, 48), nn.SiLU(), nn.Linear(48, 24), nn.SiLU(), nn.Linear(24, 1))
motor = nn.Sequential(nn.Linear(8, 48), nn.SiLU(), nn.Linear(48, 48), nn.SiLU(), nn.Linear(48, 5))


def fit_rank():
    samples = torch.tensor([json.loads(line) for p in sorted(run.glob('plans*.jsonl'))
                            for line in p.read_text().splitlines()])
    assert samples.shape == (192, 8, 24)
    opt = torch.optim.AdamW(rank.parameters(), lr=.005)
    for _ in range(300):
        y = rank(samples[..., :-1]).squeeze(-1)
        loss = F.mse_loss(y, samples[..., -1])
        opt.zero_grad()
        loss.backward()
        opt.step()
    print('plan MSE', loss.item())


def policy(x):
    delta, angle, held, route, grab, speed = x.split([2,1,1,1,1,1], dim=-1)
    d = delta.norm(dim=-1, keepdim=True)
    features = torch.cat([d.clamp(max=3), (d*10).clamp(max=4), angle.abs(),
                          (angle.abs()*40).clamp(max=4), held, route, grab, speed.clamp(max=2)], -1)
    raw = motor(features)
    # Learn speed and turning gains in the local error frame. Clamp to engine limits.
    move = delta * torch.minimum(F.softplus(raw[:, :1])*3, 5.4/d.clamp_min(1e-6))
    turn = (angle*F.softplus(raw[:, 1:2])*3).clamp(-1,1)
    legal = torch.cat([torch.ones_like(grab),grab,held],-1)
    return torch.cat([move,turn],-1), raw[:,2:].masked_fill(legal==0,-1e6)


@torch.no_grad()
def rollout(worker,start,n,beta=None):
    choices = torch.tensor(call(worker,dict(start=start,n=n,train=beta is not None)))
    idx = rank(choices).squeeze(-1).argmax(1)
    rows = call(worker,dict(ids=idx.tolist()))
    examples = []
    while isinstance(rows[0],list):
        data = torch.tensor(rows,dtype=torch.float32)
        motion, logits = policy(data[:,:7])
        action = torch.cat([motion,logits.argmax(1,keepdim=True)],-1)
        if beta is not None:
            examples.append(data)
            action = torch.where(torch.rand(len(data),1)<beta,data[:,7:],action)
        rows=call(worker,action.tolist())
    if examples:
        return torch.cat(examples)
    return dict(n=n,grabs=sum(r['grabs'] for r in rows),locks=sum(r['locks'] for r in rows),
                closed=sum(r['closed'] for r in rows),
                forts=sum(r['locks']==4 and r['closed'] and r['both'] for r in rows),
                hidden=round(sum(r['hidden'] for r in rows)/n,4),wins=sum(r['won'] for r in rows))


def train(worker):
    fit_rank()
    opt = torch.optim.AdamW(motor.parameters(),lr=.004)
    history=[]
    best=None
    for i,beta in enumerate([1.,.6,.25,.1,0.,0.]):
        history.append(rollout(worker,5200000+i*64,64,beta))
        data=torch.cat(history)
        for _ in range(900):
            batch=data[torch.randint(len(data),(512,))]
            motion,logits=policy(batch[:,:7])
            loss=F.mse_loss(motion,batch[:,7:10])+F.cross_entropy(
                logits,batch[:,10].long(),weight=torch.tensor([1.,3.,3.]))
            opt.zero_grad()
            loss.backward()
            opt.step()
        valid=rollout(worker,3000000,24)
        print('round',i,'beta',beta,'examples',len(data),'loss',loss.item(),'validation',valid)
        torch.save(dict(rank=rank.state_dict(),motor=motor.state_dict()),run/f'round{i}.pt')
        key=(valid['forts'],valid['closed'],valid['hidden'])
        if i==0 or key>best:
            best=key
            selected=i
    print('selected',selected)
    for i in sorted({0,selected,5}):
        motor.load_state_dict(torch.load(run/f'round{i}.pt',weights_only=True)['motor'])
        print('test',i,rollout(worker,4000000,80))


if __name__=='__main__':
    with subprocess.Popen(['node','hierarchy.mjs'],cwd=ROOT,stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE,text=True) as worker:
        train(worker)
