"""Record sampled decisions from the final league pair on unseen layouts."""
from league import init,rollout,VisionWorlds,torch,ROOT,N,json
import sys
h,s,motor=init()
pair=torch.load(ROOT/'league-runs/visibility/pair-100032.pt',weights_only=True)
h.load_state_dict(pair['h'])
s.load_state_dict(pair['s'])
pool=VisionWorlds()
class Recorder:
    def run(self,**kw):
        x,r=pool.run(**kw)
        if kw.get('duel'):self.closed=x[:,16]
        return x,r
rec=Recorder()
try:
    bh,sh,_,_=rollout(rec,h,s,motor,7300000)
finally:pool.close()
seen=torch.stack([t[4] for t in sh]).mean(0)/2+.5
order=sorted(range(N),key=lambda i:(-float(rec.closed[i]),float(seen[i])))
ids=order[:3]+[int((seen-.5).abs().argmin()),int(seen.argmax())]
data=json.loads((ROOT/'duel.json').read_text())
data['replays']=[]
for i in ids:
    print(7300000+i,float(rec.closed[i]),float(seen[i]))
    data['replays'].append(dict(seed=7300000+i,plan=[t[1][i].tolist() for t in bh]+[[91,91]],hunt=[int(t[1][i]) for t in sh]))
with open(sys.argv[1],'w') as f:json.dump(data,f,separators=(',',':'))
