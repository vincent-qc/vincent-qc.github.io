"""Run matched test seeds after validation. Only hider controls are ablated."""
from assess import load,evaluate,ROOT,Worlds,np,json
import sys
names=json.loads((ROOT/'selection.json').read_text())['names']
nets=[load(name)[i] for i,name in enumerate(names)]
baseline=load('movement')
n=int(sys.argv[1]) if len(sys.argv)>1 else 256
pool=Worlds()
try:
    rows={}
    for key,stage,mode in [('gap',1,'full'),('move',1,'move'),('noGrab',1,'noGrab'),('noLock',1,'noLock'),
                           ('frozen',1,'frozen'),('cooperative',2,'full'),('stairs',3,'full'),
                           ('selfplay',4,'full'),('open',5,'full')]:
        r=evaluate(pool,baseline if key=='move' else nets,stage,mode,n,80000)
        rows[key]=r
        print(key,r.mean(0).round(4),flush=True)
    rng=np.random.default_rng(90)
    for key in ['move','noGrab','noLock','frozen']:
        d=rows['gap'][:,0]-rows[key][:,0]
        print(key,'delta',d.mean(),'CI',np.quantile(rng.choice(d,(3000,n)).mean(1),[.025,.975]))
    np.savez(ROOT/'test.npz',**rows)
finally:pool.close()
import csv
with (ROOT/'heldout.csv').open('w') as out:
    writer=csv.writer(out,lineterminator='\n')
    writer.writerow(['scenario','seed','hidden_fraction','in_place_2s','entered','hider_grabs','hider_locks','first_seen_or_timeout_s'])
    for k,data in rows.items():
        for j,row in enumerate(data):
            writer.writerow([k,80000+j,*[round(x,8) for x in row]])
