"""Validate both sides against fixed opponents before testing the chosen pair."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,subprocess
root=Path(__file__).resolve().parent

def evaluate(pair,seed,n):
    b,s=pair
    return json.loads(subprocess.check_output(['node','quad_eval.mjs',b,s,str(seed),str(n)],cwd=root))

def score(row):
    return row['survival']+.15*row['joins']-row['leak']-.15*row['found']

if __name__=='__main__':
    names=[f'snap-garden-{n}' for n in range(20,161,20)]
    with ThreadPoolExecutor(6) as pool:
        pairs=[(n,'placement') for n in names]+[('placement',n) for n in names]
        rows=list(pool.map(lambda p:evaluate(p,1320000,128),pairs))
        for r in rows:print(r['builder'],r['hunter'],*[round(r[k],3) for k in ['leak','joins','found','survival']],flush=True)
        b=max(rows[:len(names)],key=score)['builder']
        s=max(rows[len(names):],key=lambda r:r['found']-.5*r['survival'])['hunter']
        print('selected',b,s,flush=True)
        weights={}
        for name,hunt in [(b,False),(s,True)]:
            data=json.loads((root/(name+'.json')).read_text())
            weights.update({k:v for k,v in data.items() if k.startswith('hunt.')==hunt})
        (root/'quad.json').write_text(json.dumps(weights,separators=(',',':')))
        for result in pool.map(lambda p:evaluate(p,1450000,192),[('placement','quad'),('quad','quad'),('quad','placement')]):
            print(result,flush=True)
