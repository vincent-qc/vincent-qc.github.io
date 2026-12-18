"""Select a continuation on validation maps, then compare on fresh seeds."""
from concurrent.futures import ThreadPoolExecutor
import json, shutil, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
def evaluate(name, n, base, stage):
    output = subprocess.check_output(['node','evaluate.mjs',name,str(n),str(base),str(stage)],cwd=ROOT)
    return json.loads(output)

def compare(pool, names, n, base):
    jobs = {name:[pool.submit(evaluate,name,n,base,s) for s in range(6,11)] for name in names}
    scores = {}
    for name, runs in jobs.items():
        rows = [r.result() for r in runs]
        hidden, leak = [sum(r[key] for r in rows)/len(rows) for key in ('hidden','leak')]
        closed = sum(r['new'] for r in rows)
        scores[name] = hidden + closed/(n*len(rows)) - leak
        print(name, 'hidden', round(hidden,4), 'exposure', round(leak,4), 'new closures', closed, 'score', round(scores[name],4),flush=True)
        if base==880000:
            for r in rows:
                print(r['stage'],r['new'],round(r['hidden'],3),round(r['leak'],3),r['examples'][:1])
    return max(scores,key=scores.get)

if __name__=='__main__':
    with ThreadPoolExecutor(6) as pool:
        best=compare(pool,[f'snap-mix-{i}' for i in (20,40,60,80)],16,850000)
        shutil.copyfile(ROOT/(best+'.json'),ROOT/'mixed.json')
        compare(pool,['builder','mixed'],48,880000)
