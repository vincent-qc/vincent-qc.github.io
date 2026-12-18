"""Record the live pair's sampled controls without touching its optimizer."""
from partners import ROOT,Hiders,Partners,MixedPool,N,play,torch
import json
import sys
folder='quad25' if '--curriculum' in sys.argv else 'partners'
d=torch.load(ROOT/'league-runs'/folder/'preview.pt',weights_only=True)
stage=d.get('stage',0)
if '--full' in sys.argv:stage=7
trios=d.get('trios',False)
h,s=Hiders(trios),Partners(trios,bearings=d.get("bearings",False))
h.load_state_dict(d['h'])
s.load_state_dict(d['s'])
pressure=d.get('pressure',False)
pool=MixedPool()
if pressure:pool.stride=358 if trios else 339
class Recorder:
    def run(self,**kwargs):
        data=pool.run(**kwargs)
        if 'duos' in kwargs:
            for r,duo in zip(records,kwargs['duos']):r['duo']=duo
        if kwargs.get('trios') is not None:
            for r,trio in zip(records,kwargs['trios']):r['trio']=trio
        if 'actions' in kwargs:
            for i,r in enumerate(records):
                r['commands'].append(kwargs['actions'][i])
                if kwargs['modes'] is not None:r['hunt'].append(kwargs['modes'][i])
                r['closed']|=int(data[i,3])
                r['seen']+=int(data[i,0])
                r['grabs']+=int(data[i,1])
        return data
base=9600000
records=[dict(moveScale=1.25 if stage else 1,stage=stage,pressure=pressure,seed=base+i,commands=[],hunt=[],closed=0,seen=0,grabs=0) for i in range(N)]
try:play(Recorder(),base,h,s,pressure=pressure,trios=trios,stage=stage)
finally:pool.close()
records=[r for r in records if r["trio" if trios else "duo"]]
records.sort(key=lambda r:r['seen'])
selected=[]
for key in [lambda r:(r['closed'],-abs(r['seen']-90)),lambda r:r['grabs'],lambda r:-r['seen'],lambda r:r['seen'],lambda r:-abs(r['seen']-35)]:
    selected.append(max((r for r in records if r not in selected),key=key))
print(d['batch']*N,[(r['seed'],r['seen'],r['grabs'],r['closed']) for r in selected])
with open(sys.argv[1],'w') as f:json.dump(dict(replays=selected,episodes=d['batch']*N),f,separators=(',',':'))
