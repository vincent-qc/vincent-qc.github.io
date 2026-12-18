"""Record the live pair's sampled controls without touching its optimizer."""
from direct import ROOT,Direct,Memory,Pool,N,play,torch,json
import sys
d=torch.load(ROOT/'league-runs/direct/preview.pt',weights_only=True)
h,s=Direct(),Memory(False)
h.load_state_dict(d['h'])
s.load_state_dict(d['s'])
pool=Pool()
class Recorder:
    def run(self,**kwargs):
        data=pool.run(**kwargs)
        if 'actions' in kwargs:
            for i,r in enumerate(records):
                r['commands'].append(kwargs['actions'][i])
                if kwargs['modes'] is not None:r['hunt'].append(kwargs['modes'][i])
                r['seen']+=int(data[i,0])
                r['grabs']+=int(data[i,1])
        return data
base=9400000
records=[dict(seed=base+i,commands=[],hunt=[],seen=0,grabs=0) for i in range(N)]
try:play(Recorder(),base,h,s)
finally:pool.close()
records.sort(key=lambda r:r['seen'])
selected=[max(records[:-1],key=lambda r:r['grabs']),records[N//2],records[-1],records[0],records[3*N//4]]
print(d['batch']*N,[(r['seed'],r['seen'],r['grabs']) for r in selected],sum(r['seen'] for r in records)/24000)
with open(sys.argv[1],'w') as f:json.dump(dict(replays=selected,episodes=d['batch']*N),f,separators=(',',':'))
