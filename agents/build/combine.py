"""Validate construction plan pooling before exporting the browser policy."""
import json
from relative_select import objective
from select_quad import evaluate,root

def combine(name):
    candidate=json.loads((root/(name+'.json')).read_text())
    old=json.loads((root/'overlap.json').read_text())
    candidate['alternate']={k:v for k,v in old.items() if not k.startswith('hunt.')}
    return candidate

if __name__=='__main__':
    pair=combine('relative')
    (root/'snap-combined.json').write_text(json.dumps(pair,separators=(',',':')))
    rows=[evaluate((name,'fountain'),3300000,96,'plan') for name in ['relative','snap-combined']]
    for row in rows:
        print(row['builder'],{k:round(row[k],4) for k in ['gap','joins','closed','leak','survival','wins','latency']},flush=True)
    best=max(rows,key=objective)['builder']
    print('deployed',best,flush=True)
    (root/'garden.json').write_bytes((root/(best+'.json')).read_bytes())
    print(json.dumps(evaluate(('garden','fountain'),3400000,192,'plan')),flush=True)
