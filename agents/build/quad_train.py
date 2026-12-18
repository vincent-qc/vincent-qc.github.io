"""Joint PPO on the Quad. Five builder and ten pursuit decisions per round."""
from train import ROOT, N, WORKERS, Actor, torch, nn, np, json, time, subprocess, Pool

class Builders(Actor):
    def forward(self,x):
        valid=x[...,10:11]!=2
        e=self.emb(x).tanh()
        keymask=~valid.transpose(-1,-2)
        att=(self.q(e)@self.k(e).transpose(-1,-2)/12**.5).masked_fill(keymask,-1e8)
        y=self.fc(torch.cat((e,att.softmax(-1)@e),-1)).tanh()
        avg=(y*valid).sum(-2)/valid.sum(-2)
        illegal=x[...,38:38+self.head.out_features]==0 if x.size(-1)>=44 else x[...,10:11]>0
        scores=self.head(y).masked_fill(illegal,-1e8)
        return torch.cat((scores.flatten(-2),self.wait(avg)),-1),self.value(avg).squeeze(-1)

class Seeker(nn.Module):
    def __init__(self):
        super().__init__()
        self.enc=nn.Linear(16,32)
        self.action=nn.Linear(32,6)
        self.value=nn.Linear(32,1)
    def forward(self,x):
        y=self.enc(x).tanh()
        return self.action(y),self.value(y).squeeze(-1)

class Worlds(Pool):
    def __init__(self):
        self.ps=[subprocess.Popen(['node','quad_worker.mjs'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE) for _ in range(WORKERS)]
    def examples(self,start):
        size=N//WORKERS
        for i,p in enumerate(self.ps):
            seeds=list(range(start+i*size,start+(i+1)*size))
            p.stdin.write((json.dumps(dict(demos=seeds))+'\n').encode())
            p.stdin.flush()
        rows=[row for p in self.ps for row in json.loads(p.stdout.readline())]
        x,a=zip(*rows)
        return torch.tensor(x,dtype=torch.float32).reshape(-1,7,16),torch.tensor(a)

    def run(self,**kw):
        n=N//WORKERS
        for i,p in enumerate(self.ps):
            req={k:v[i*n:(i+1)*n] if isinstance(v,list) else v for k,v in kw.items()}
            p.stdin.write((json.dumps(req)+'\n').encode())
            p.stdin.flush()
        buf=b''.join(p.stdout.read(244*4*n) for p in self.ps)
        data=torch.from_numpy(np.frombuffer(buf,dtype=np.float32).copy()).view(N,244)
        return data[:,4:228].reshape(N,2,7,16),data[:,228:],data[:,:4]

def update(net,opt,history,epochs=5):
    x,a,old,v,r,mask=[torch.stack(z) for z in zip(*history)]
    adv=torch.zeros_like(v)
    gae=0
    for t in reversed(range(len(r))):
        gae=(r[t]+(.99*v[t+1] if t+1<len(r) else 0)-v[t]+.95*gae)*mask[t]
        adv[t]=gae
    ret=adv+v
    active=mask.bool()
    adv=(adv-adv[active].mean())/(adv[active].std()+1e-6)
    for _ in range(epochs):
        logits,val=net(x)
        dist=torch.distributions.Categorical(logits=logits)
        ratio=(dist.log_prob(a)-old).exp()
        loss=-torch.minimum(ratio*adv,ratio.clamp(.8,1.2)*adv)+.4*(val-ret).square()-.015*dist.entropy()
        opt.zero_grad()
        loss[active].mean().backward()
        nn.utils.clip_grad_norm_(net.parameters(),.7)
        opt.step()

def train(pool):
    start=time.time()
    h,s=Builders(True),Seeker()
    prior=json.loads((ROOT/'quad.json').read_text())
    h.load_state_dict({k:torch.tensor(v) for k,v in prior.items()},strict=False)
    s.load_state_dict({k[5:]:torch.tensor(v) for k,v in prior.items() if k.startswith('hunt.')},strict=False)
    ho,so=torch.optim.Adam(h.parameters(),lr=.0008),torch.optim.Adam(s.parameters(),lr=.0015)
    examples=0
    for j in range(12):
        obs,ids=pool.examples(1550000+j*N)
        examples+=len(ids)
        for _ in range(3):
            loss=nn.functional.cross_entropy(h(obs)[0],ids)
            ho.zero_grad()
            loss.backward()
            ho.step()
        print('imitation',j+1,examples,round(loss.item(),3),flush=True)
    for j in range(120):
        x,y,info=pool.run(reset=list(range(1560000+j*N,1560000+(j+1)*N)))
        bh,sh=[],[]
        with torch.no_grad():
            for t in range(15):
                net,obs,hist=(h,x,bh) if t<5 else (s,y,sh)
                logits,v=net(obs)
                dist=torch.distributions.Categorical(logits=logits)
                a=dist.sample()
                x,y,info=pool.run(actions=a.tolist(),weight=1.6-.8*j/120)
                r,mask=(info[:,0:1].expand_as(v).clone(),torch.ones_like(v)) if t<5 else (info[:,0],info[:,3])
                hist.append((obs,a,dist.log_prob(a),v,r,mask))
            bh[-1][4].add_((info[:,1]-.55*info[:,2])[:,None])
        update(h,ho,bh)
        update(s,so,sh)
        print(j+1,'survival, found',info[:,1:3].mean(0).numpy().round(3),round(time.time()-start,1),flush=True)
        if (j+1)%10==0:
            out={prefix+k:v.tolist() for net,prefix in [(h,''),(s,'hunt.')] for k,v in net.state_dict().items() if not k.startswith('value')}
            (ROOT/f'snap-fountain-{j+1}.json').write_text(json.dumps(out,separators=(',',':')))

if __name__=='__main__':
    pool=Worlds()
    try:train(pool)
    finally:pool.close()
