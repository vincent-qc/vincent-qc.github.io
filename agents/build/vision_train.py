"""Learn gap selection from per-dragon angular scans and hedge observations."""
from train import ROOT, N, WORKERS, torch, nn, np, json, subprocess, time
from quad_train import Builders, update
from team_train import TeamWorlds

class VisionWorlds(TeamWorlds):
    def __init__(self):
        self.ps=[subprocess.Popen(['node','team_worker.mjs','--vision'],cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE) for _ in range(WORKERS)]
    def run(self,**kw):
        n=N//WORKERS
        for i,p in enumerate(self.ps):
            req={k:v[i*n:(i+1)*n] if isinstance(v,list) else v for k,v in kw.items()}
            p.stdin.write((json.dumps(req)+'\n').encode())
            p.stdin.flush()
        stride=18 if "chase" in kw else 1+7*69+512
        buf=b''.join(p.stdout.read(stride*4*n) for p in self.ps)
        data=torch.from_numpy(np.frombuffer(buf,dtype=np.float32).copy()).view(N,stride)
        return data[:,1:],data[:,0]

class Vision(Builders):
    def __init__(self):
        super().__init__(True)
        self.emb=nn.Linear(53,24)
        self.head=nn.Linear(24,9)
        self.scan=nn.Sequential(nn.Conv1d(4,8,3,padding=1,padding_mode='circular'),nn.ReLU(),
                                nn.Conv1d(8,8,3,padding=1,padding_mode='circular'),nn.ReLU())
        self.context=nn.Linear(8,24,bias=False)
        self.opening=nn.Linear(10,1)
        nn.init.zeros_(self.context.weight)
        with torch.no_grad():
            self.opening.weight[0,8:]=torch.tensor([1.,-1.])
            self.opening.bias.fill_(-.25)
    def forward(self,data):
        shape=data.shape[:-1]
        x=data[...,:483].reshape(-1,7,69)
        rays=data[...,483:].reshape(-1,128,4).transpose(1,2)
        encoded=self.scan(rays).transpose(1,2)
        valid=x[...,10:11]!=2
        e=(self.emb(x[...,:53])+self.context(encoded.mean(1))[:,None,:]).tanh()
        att=(self.q(e)@self.k(e).transpose(-1,-2)/12**.5).masked_fill(~valid.transpose(-1,-2),-1e8)
        y=self.fc(torch.cat((e,att.softmax(-1)@e),-1)).tanh()
        avg=(y*valid).sum(-2)/valid.sum(-2)
        scores=self.head(y)
        goals=x[...,57:].reshape(-1,7,4,3)
        local=encoded[torch.arange(x.size(0))[:,None,None],goals[...,0].long()]
        delta=self.opening(torch.cat((local,goals[...,1:]),-1)).squeeze(-1)
        extra=scores[...,2:6]+delta
        mask=torch.cat((x[...,38:47],x[...,53:57]),-1)==0
        scores=torch.cat((scores,extra),-1).masked_fill(mask,-1e8)
        logits=torch.cat((scores.flatten(-2),self.wait(avg)),-1)
        return logits.reshape(*shape,92),self.value(avg).reshape(shape)

def train(pool,precision=False):
    start=time.time()
    net=Vision()
    prior=json.loads((ROOT/('vision.json' if precision else 'drive.json')).read_text())
    if precision:
        from quad_train import Seeker
        seeker=Seeker()
        seeker.load_state_dict({k[5:]:torch.tensor(v) for k,v in prior.items() if k.startswith('hunt.')},strict=False)
        so=torch.optim.Adam(seeker.parameters(),lr=.002)
        prior['motor']=dict(json.loads((ROOT/'snap-precision.json').read_text()),precision=True)
    net.load_state_dict({k:torch.tensor(v) for k,v in prior.items() if k in net.state_dict()},strict=False)
    # Keep the existing planner close to its initial policy during the exercises.
    new=list(net.scan.parameters())+list(net.context.parameters())+list(net.opening.parameters())
    old=[p for p in net.parameters() if all(p is not q for q in new)]
    batch=0
    stages=[(1,24,3),(2,24,4),(3,32,5),(4,40,7),(5,128,7)]
    if precision:stages=[(1,24,3),(2,32,5),(3,64,7),(5,32,7)]
    for level,epochs,steps in stages:
        rate=[]
        gate={1:.6,2:.4,3:.1,5:0}[level] if precision else 0
        opt=torch.optim.Adam([dict(params=old,lr=.00014 if level==5 else .000055),
                              dict(params=new,lr=.0015)])
        for j in range(epochs):
            seed=(5500000 if precision else 4100000)+batch*N
            obs,_=pool.run(reset=list(range(seed,seed+N)),lesson=level,horizon=steps*20,motor=prior['motor'])
            history=[]
            duel=precision and level==5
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
                        else:obs,r=pool.run(first=first,second=a.tolist(),duel=duel)
                    if t%2:decisions.reverse()
                    pair=[torch.stack(z,dim=1) for z in zip(*decisions)]
                    history.append((*pair,r[:,None].expand(-1,2).clone(),torch.ones_like(pair[-1])))
                if duel:
                    sh=[]
                    closed=obs[:,16].mean().item()
                    eye=obs[:,:16]
                    mask=torch.ones(N)
                    for _ in range(10):
                        logits,v=seeker(eye)
                        dist=torch.distributions.Categorical(logits=logits)
                        act=dist.sample()
                        result,bonus=pool.run(chase=act.tolist())
                        sh.append((eye,act,dist.log_prob(act),v,bonus+.03*result[:,0],mask))
                        history[-1][-2].sub_((.34*bonus+.018*result[:,0])[:,None])
                        eye=result[:,1:]
                        mask=(result[:,0]<2).float()
                else:closed=obs[:,0].mean().item()
            if duel:update(seeker,so,sh,epochs=3)
            update(net,opt,history,epochs=3)
            batch+=1
            rate.append(closed)
            if precision:
                if (j+1)%4==0:
                    avg=sum(rate[-4:])/4
                    print(level,j+1,batch*N,'success',avg,flush=True)
                    if duel:
                        out={**prior,**{k:v.tolist() for k,v in net.state_dict().items() if not k.startswith('value')}}
                        out.update({'hunt.'+k:v.tolist() for k,v in seeker.state_dict().items() if not k.startswith('value')})
                        (ROOT/f'snap-duel-{j+1}.json').write_text(json.dumps(out,separators=(',',':')))
                    elif avg>=gate:break
                    elif j+1==epochs:raise RuntimeError('builder gate missed')
                continue
            if (j+1)%8==0:
                print('stage',level,'batch',j+1,'rounds',batch*N,'gap',round(obs[:,1].mean().item(),3),
                      'closed',int(obs[:,0].sum()),'seconds',round(time.time()-start,1),flush=True)
            if j+1==epochs or level==5 and (j+1)%32==0:
                out={**prior,**{k:v.tolist() for k,v in net.state_dict().items() if not k.startswith('value')}}
                (ROOT/f'snap-scan-{level}-{j+1}.json').write_text(json.dumps(out,separators=(',',':')))

if __name__=='__main__':
    pool=VisionWorlds()
    import sys
    try:train(pool,"--precision" in sys.argv)
    finally:pool.close()
