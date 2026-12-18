"""Validate placement checkpoints, then measure both agents on short hedges."""
from concurrent.futures import ThreadPoolExecutor
import shutil
from mixed_eval import ROOT, evaluate

def compare(pool, names, n, base):
    jobs = {name:[pool.submit(evaluate,name,n,base,s) for s in range(5,11)] for name in names}
    scores = {}
    for name,runs in jobs.items():
        ring,*maps = [f.result() for f in runs]
        hidden, leak, fits = [sum(r[key] for r in maps)/len(maps) for key in ('hidden','leak','fits')]
        closed = sum(r['new'] for r in maps)
        scores[name] = hidden + closed/(n*len(maps)) - leak
        print(name,'hidden',round(hidden,4),'exposure',round(leak,4),'new closures',closed,
              'fits',round(fits,2),'score',round(scores[name],4),'ring',ring['new'],flush=True)
        if base==960000:
            for r in [ring,*maps]:
                print(r['stage'],r['new'],round(r['hidden'],3),round(r['leak'],3),r['examples'][:1])
    return max(scores,key=scores.get)

if __name__=='__main__':
    with ThreadPoolExecutor(6) as pool:
        best=compare(pool,[f'snap-carry-{i}' for i in range(20,121,20)],20,940000)
        shutil.copyfile(ROOT/(best+'.json'),ROOT/'placement.json')
        compare(pool,['mixed','placement'],48,960000)
