"""Full recurrent PPO. Matter.js samples actions, Metal trains both teams."""
import json, subprocess, time, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import mlx.core as m
import mlx.optimizers as optim
from mlx.utils import tree_flatten, tree_unflatten

ROOT = Path(__file__).resolve().parent
BASE = ROOT/'full.bin'
INDEX = json.loads((ROOT/'index.json').read_text())
RAW = np.fromfile(BASE, '<f4')
STATS = {}
INIT = {}
for name,(i,n) in INDEX.items():
    x = m.array(RAW[i:i+n])
    if i < 102:
        STATS[name] = x
    else:
        INIT[name] = x
T = 16


def actor(p, obs, state):
    def norm(x, key):
        return m.clip((x-STATS[key+'/mean'])/STATS[key+'/std'], -5, 5)

    def dense(x, key):
        b = p[key+'/bias']
        return x @ p[key+'/kernel'].reshape(b.size,-1).T + b

    def ln(x, key):
        return m.fast.layer_norm(x, p[key+'/gamma'], p[key+'/beta'], 1e-12)

    r = norm(obs[:,10:40], 'lidar')
    windows = m.stack([m.roll(r, i, axis=1) for i in (1,0,-1)], -1)
    conv = windows @ p['conv1d/kernel'].reshape(3,9) + p['conv1d/bias']
    main = m.concatenate([norm(obs[:,:10],'self_obs'),m.maximum(conv,0).reshape(-1,270)],1)
    ego = m.maximum(dense(main,'dense6-3'),0)
    tokens = []
    for i,(name,start,count,d) in enumerate([('agent_qpos_qvel',54,3,10),
                                            ('box_obs',84,9,15),('ramp_obs',219,2,15)]):
        row = norm(obs[:,start:start+count*d].reshape(-1,count,d),name)
        key = f'dense6-{i}'
        w = p[key+'/kernel'].reshape(128,-1).T
        tokens.append(m.maximum((main@w[:280]+p[key+'/bias'])[:,None,:]+row@w[280:],0))
    x = m.concatenate(tokens+[ego[:,None,:]],1)
    mask = m.concatenate([obs[:,40:54],m.ones((obs.shape[0],1))],1)
    y = ln(x,'pre_sa_layer_norm')
    qk = dense(y,'qk_embed').reshape(-1,15,4,32,2).transpose(0,2,1,3,4)
    v = dense(y,'v_embed').reshape(-1,15,4,32).transpose(0,2,1,3)
    scores = qk[...,0] @ qk[...,1].swapaxes(-1,-2) / 32**.5
    att = m.softmax(scores+(mask[:,None,None,:]-1)*1e6,axis=-1) @ v
    out = ln(x+dense(att.transpose(0,2,1,3).reshape(-1,15,128),'mlp1'),'post_a_layernorm')
    pool = (out*mask[:,:,None]).sum(1)/(mask.sum(1,keepdims=True)+1e-5)
    y = ln(m.concatenate([ego,pool],1),'layernorm11')
    y = ln(m.maximum(dense(y,'dense12-0'),0),'layernorm13')
    w = p['basic_lstm_cell/kernel'].reshape(1024,512).T
    inputs = (y@w[:256]+p['basic_lstm_cell/bias']).reshape(-1,T,1024)
    h,c = m.split(state,2,axis=1)
    seq = []
    for t in range(T):
        i,j,f,o = m.split(inputs[:,t]+h@w[256:],4,axis=1)
        c = m.sigmoid(f+1)*c+m.sigmoid(i)*m.tanh(j)
        h = m.tanh(c)*m.sigmoid(o)
        seq.append(h)
    z = ln(m.stack(seq,1).reshape(-1,256),'layernorm15')
    return m.concatenate([dense(z,'action_'+a) for a in ('movement','pull','glueall')],1)


def logp(y,a):
    return sum(m.take_along_axis(x,a[:,i:i+1],axis=1)-m.logsumexp(x,axis=1,keepdims=True)
               for i,x in enumerate(m.split(y,[11,22,33,35],axis=1))).flatten()


def policy_loss(p,x,state,a,old,adv):
    delta = logp(actor(p,x,state),a)-old
    ratio = m.exp(delta)
    return -m.minimum(ratio*adv,m.clip(ratio,.85,1.15)*adv).mean()


def value(v,x):
    return (m.maximum(x@v['w']+v['b'],0)@v['out']+v['bias']).flatten()


def update(team, data, check):
    p,v,opt,critic = team
    rows = data.transpose(0,2,1,3)
    returns = np.zeros(rows.shape[:3],np.float32)
    future = 0
    for t in reversed(range(rows.shape[2])):
        future = rows[:,:,t,291]/100 + .995*future
        returns[:,:,t] = future
    flat = rows.reshape(-1,932)
    state = m.array(flat[::T,420:])
    x = m.array(flat[:,:249])
    privileged = m.array(flat[:,292:420])
    target = m.array(returns.flatten())
    a = m.array(flat[:,286:291].astype(np.int32))
    behavior = m.array(flat[:,249:286])
    old = logp(behavior,a)
    if check:
        error = m.max(m.abs(actor(p,x,state)-behavior)).item()
        print('max rollout logit error',error)
        assert error < .003
    adv = target-value(v,privileged)
    adv = (adv-adv.mean())/(adv.std()+1e-6)
    for _ in range(2):
        loss,g = m.value_and_grad(policy_loss)(p,x,state,a,old,adv)
        g,n = optim.clip_grad_norm(g,.5)
        p = opt.apply_gradients(g,p)
        mse,dv = m.value_and_grad(lambda q: m.mean(m.square(value(q,privileged)-target)))(v)
        v = critic.apply_gradients(dv,v)
        m.eval(p,v,opt.state,critic.state,loss,n,mse)
        if not np.isfinite([loss.item(),n.item(),mse.item()]).all():
            raise ArithmeticError('nonfinite training')
    team[:2] = p,v
    return [round(z.item(),6) for z in (loss,n,mse)]


def collect(worker,files,seeds):
    worker.stdin.write((json.dumps(dict(files=files,seeds=seeds))+'\n').encode())
    worker.stdin.flush()
    size = len(seeds)*240*4*932*4
    buf = worker.stdout.read(size)
    if len(buf)!=size:
        raise RuntimeError('rollout worker stopped')
    return np.frombuffer(buf,'<f4').reshape(-1,240,4,932)


def export(p,path):
    data = RAW.copy()
    for key,x in p.items():
        i,n = INDEX[key]
        data[i:i+n] = np.asarray(x)
    if not np.isfinite(data).all():
        raise ArithmeticError('bad weights')
    tmp = path.with_suffix('.tmp')
    data.tofile(tmp)
    tmp.replace(path)


def train(workers,run):
    print(m.device_info()['device_name'],m.default_device(),run)
    m.random.seed(607)
    teams = [[INIT.copy(),dict(w=m.random.normal((128,256))*.08,b=m.zeros(256),
                              out=m.zeros((256,1)),bias=m.zeros(1)),
              optim.Adam(5e-6),optim.Adam(.001)] for _ in range(2)]
    files = [str(run/(role+'.bin')) for role in ('hider','seeker')]
    latest = run/'latest.safetensors'
    start = 0
    if latest.exists():
        saved = tree_unflatten(list(m.load(str(latest)).items()))
        start = saved['episodes'].item()
        for team,s in zip(teams,saved['teams']):
            team[:2] = s[:2]
            team[2].state,team[3].state = s[2:]
    for team,path in zip(teams,files):
        export(team[0],Path(path))
    with ThreadPoolExecutor(len(workers)) as pool:
        def games(paths,seeds):
            tasks = [pool.submit(collect,w,paths,seeds[i::len(workers)]) for i,w in enumerate(workers)]
            data = np.concatenate([f.result() for f in tasks])
            if not np.isfinite(data).all():
                raise ArithmeticError('bad rollout')
            return data
        def hidden(data):
            return round(float((data[:,96:,0,291]>0).mean()),4)
        timer = time.monotonic()
        for count in range(start+16,50001,16):
            data = games(files,list(range(9000000+count-16,9000000+count)))
            stats = [update(team,batch,count==start+16) for team,batch in
                     zip(teams,[data[:,:,:2],data[:,96:,2:]])]
            for team,path in zip(teams,files):
                export(team[0],Path(path))
            if count%160==0 or count==start+16 or count==50000:
                snapshot = dict(episodes=m.array(count),teams=[[p,v,o.state,c.state] for p,v,o,c in teams])
                tmp = run/'tmp.safetensors'
                m.save_safetensors(str(tmp),dict(tree_flatten(snapshot)))
                tmp.replace(latest)
            elapsed = time.monotonic()-timer
            print('episodes',count,'hidden',hidden(data),'loss/grad/mse',stats,
                  'elapsed',round(elapsed,2),'eta_hours',round(elapsed*(50000-count)/(count-start)/3600,2))
            if count%5000==0:
                for team,path in zip(teams,files):
                    export(team[0],run/f'{count}-{Path(path).name}')
                for label,paths in [('baseline',[str(BASE)]*2),('hiders',[files[0],str(BASE)]),
                                    ('seekers',[str(BASE),files[1]]),('both',files)]:
                    print('eval',count,label,hidden(games(paths,list(range(8300000,8300032)))))


if __name__=='__main__':
    run = ROOT/'runs'/'mlx50k'
    run.mkdir(exist_ok=True,parents=True)
    workers = [subprocess.Popen(['node','recurrent.mjs'],cwd=ROOT,stdin=subprocess.PIPE,
                                stdout=subprocess.PIPE) for _ in range(6)]
    try:
        train(workers,run)
    finally:
        for w in workers:
            w.stdin.close()
            w.wait()
