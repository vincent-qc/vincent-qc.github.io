"""Validate both sides against fixed opponents before testing the chosen pair."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,subprocess
root=Path(__file__).resolve().parent

def evaluate(pair,seed,n,mode="direct"):
    b,s=pair
    return json.loads(subprocess.check_output(['node','quad_eval.mjs',b,s,str(seed),str(n),mode],cwd=root))

def score(row):
    return row['survival']+.15*row['joins']-row['leak']-.15*row['found']

if __name__=='__main__':
    names=[f'snap-fountain-{n}' for n in range(20,121,20)]
    with ThreadPoolExecutor(6) as pool:
        pairs=[(n,'quad') for n in names]+[('quad',n) for n in names]
        rows=list(pool.map(lambda p:evaluate(p,1620000,96),pairs))
        for r in rows:print(r['builder'],r['hunter'],*[round(r[k],3) for k in ['leak','joins','found','survival']],flush=True)
        b=max(rows[:len(names)],key=score)['builder']
        s=max(rows[len(names):],key=lambda r:r['captures']['both']-.05*r['captures']['delay'])['hunter']
        print('selected',b,s,flush=True)
        weights={}
        for name,hunt in [(b,False),(s,True)]:
            data=json.loads((root/(name+'.json')).read_text())
            weights.update({k:v for k,v in data.items() if k.startswith('hunt.')==hunt})
        (root/'fountain.json').write_text(json.dumps(weights,separators=(',',':')))
        for result in pool.map(lambda p:evaluate(p,1750000,192,'plan'),[('quad','quad'),('fountain','fountain'),('fountain','quad')]):
            print(result,flush=True)
