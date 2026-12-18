"""Rank paired policies by construction against a fixed reference seeker."""
import json
from concurrent.futures import ThreadPoolExecutor
from select_quad import root,evaluate

def validate(n):
    name=f'snap-duel-{n}'
    row=evaluate((name,'vision'),5700000,48,'plan')
    print(name,{k:round(row[k],3) for k in ['closed','joins','gap','angular','wins']},flush=True)
    return row

if __name__=='__main__':
    with ThreadPoolExecutor(3) as pool:
        rows=list(pool.map(validate,[8,16,24,32]))
        best=max(rows,key=lambda r:4*r['closed']+.45*r['joins']-.15*r['gap']-r['angular']-r['leak'])
        print('selected',best['builder'],flush=True)
        weights=json.loads((root/(best['builder']+'.json')).read_text())
        (root/'duel.json').write_text(json.dumps(dict(weights,refine=True),separators=(',',':')))
        def test(name):
            row=evaluate((name,'duel'),5900000,192,'plan')
            print(json.dumps(row),flush=True)
        list(pool.map(test,['vision','duel']))
