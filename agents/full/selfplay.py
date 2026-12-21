"""On-policy PPO on separate Full action heads, using the browser simulator."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import subprocess
import time
import torch
from torch import nn

ROOT = Path(__file__).resolve().parent
RUN = ROOT/'runs'/'larger1'
BASE = ROOT/'full.bin'
ROLES = ['hider','seeker']
DIMS = [11,11,11,2,2]
INDEX = json.loads((ROOT/'index.json').read_text())
torch.manual_seed(607)
torch.set_num_threads(3)


class Policy(nn.Module):
    def __init__(self):
        super().__init__()
        self.heads = nn.ModuleList()
        self.value = nn.Linear(256,1)
        nn.init.zeros_(self.value.weight)
        nn.init.zeros_(self.value.bias)
        for name,size in zip(['movement','pull','glueall'],[33,2,2]):
            head=nn.Linear(256,size)
            for k,p in zip(['kernel','bias'],head.parameters()):
                start,n=INDEX[f'action_{name}/{k}']
                p.data.copy_(torch.frombuffer(bytearray(BASE.read_bytes()),dtype=torch.float32,
                                             count=n,offset=start*4).reshape_as(p))
            self.heads.append(head)

    def export(self,path):
        data=bytearray(BASE.read_bytes())
        for name,head in zip(['movement','pull','glueall'],self.heads):
            for k,p in zip(['kernel','bias'],head.parameters()):
                start,n=INDEX[f'action_{name}/{k}']
                data[start*4:(start+n)*4]=p.detach().numpy().astype('<f4').tobytes()
        tmp=path.with_suffix('.tmp')
        tmp.write_bytes(data)
        tmp.replace(path)

    def logp(self,x,a):
        logits=torch.cat([h(x) for h in self.heads],-1)
        return sum(y.log_softmax(-1).gather(1,k[:,None]).flatten()
                   for y,k in zip(logits.split(DIMS,-1),a.T))


def update(net,opt,batch):
    # Each role shares a policy between its two players.
    rows=batch.transpose(1,2).contiguous()
    x=rows[...,:256].reshape(-1,256)
    a=rows[...,256:261].reshape(-1,5).long()
    rewards=rows[...,261]
    with torch.no_grad():
        old=net.logp(x,a)
        returns=torch.empty_like(rewards)
        future=0
        for t in reversed(range(rewards.size(-1))):
            future=rewards[...,t]+.995*future
            returns[...,t]=future
        target=returns.flatten()/100
        adv=target-net.value(x).flatten()
        adv=(adv-adv.mean())/(adv.std()+1e-6)
    for _ in range(3):
        ratio=(net.logp(x,a)-old).exp()
        loss=-torch.minimum(ratio*adv,ratio.clamp(.85,1.15)*adv).mean()
        loss+=.5*(net.value(x).flatten()-target).square().mean()
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(),.5,error_if_nonfinite=True)
        opt.step()
    return round((net.logp(x,a).detach()-old).abs().mean().item(),5)


def collect(w,files,seeds):
    w.stdin.write((json.dumps(dict(files=files,seeds=seeds))+'\n').encode())
    w.stdin.flush()
    buf=w.stdout.read(len(seeds)*240*4*262*4)
    return torch.frombuffer(bytearray(buf),dtype=torch.float32).reshape(len(seeds),240,4,262)


def train(workers):
    start=time.monotonic()
    nets=[Policy(),Policy()]
    opts=[torch.optim.Adam(net.parameters(),lr=.00012) for net in nets]
    files=[str(RUN/(role+'.bin')) for role in ROLES]
    for net,path in zip(nets,files):
        net.export(Path(path))
        assert Path(path).read_bytes()==BASE.read_bytes()
    with ThreadPoolExecutor(len(workers)) as pool:
        def games(paths,seeds):
            tasks=[pool.submit(collect,w,paths,seeds[i::len(workers)]) for i,w in enumerate(workers)]
            return torch.cat([task.result() for task in tasks])
        def hidden(data):
            return round((data[:,96:,0,-1]>0).float().mean().item(),4)
        for i in range(32):
            data=games(files,list(range(8100000+16*i,8100016+16*i)))
            assert torch.isfinite(data).all()
            shifts=[update(nets[0],opts[0],data[:,:,:2]),update(nets[1],opts[1],data[:,96:,2:])]
            for net,path in zip(nets,files):
                net.export(Path(path))
            torch.save(dict(step=i+1,models=[n.state_dict() for n in nets],
                            optimizers=[o.state_dict() for o in opts]),RUN/'temp.pt')
            (RUN/'temp.pt').replace(RUN/'latest.pt')
            print('episodes',16*(i+1),'hidden',hidden(data),'mean_abs_logp_change',shifts,
                  'elapsed',round(time.monotonic()-start,1))
        for label,paths in [('original',[str(BASE)]*2),('new hiders',[files[0],str(BASE)]),
                            ('new seekers',[str(BASE),files[1]]),('both',files)]:
            print(label,hidden(games(paths,list(range(8300000,8300032)))))
        print('done',time.monotonic()-start)


if __name__=='__main__':
    RUN.mkdir(parents=True,exist_ok=True)
    if (RUN/'latest.pt').exists():
        raise RuntimeError('Choose a fresh run directory')
    workers=[subprocess.Popen(['node','rollout.mjs'],cwd=ROOT,stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE) for _ in range(4)]
    try:
        train(workers)
    finally:
        for worker in workers:
            worker.stdin.close()
            worker.wait()
