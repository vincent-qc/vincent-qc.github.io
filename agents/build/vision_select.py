"""Choose a scan checkpoint and companion planner with a fixed eight-plan budget."""
from concurrent.futures import ThreadPoolExecutor
from select_quad import evaluate,root
from relative_select import objective
import json,time

def candidate(n):
    path=root/f'snap-scan-5-{n}.json'
    deadline=time.monotonic()+600
    while not path.exists():
        if time.monotonic()>deadline:raise TimeoutError(path)
        time.sleep(1)
    time.sleep(.3)
    return path

def validate(name):
    row=evaluate((name,'fountain'),4300000,64,'plan')
    print(name,{k:round(row[k],4) for k in ['angular','used','gap','joins','closed','leak','wins','latency']},flush=True)
    return row

def rank(row):
    return objective(row)-1.5*row['angular']

if __name__=='__main__':
    with ThreadPoolExecutor(3) as pool:
        def checkpoint(n):return validate(candidate(n).stem)
        rows=list(pool.map(checkpoint,[32,64,96,128]))
    top=max(rows,key=rank)
    data=json.loads((root/(top['builder']+'.json')).read_text())
    previous=json.loads((root/'drive.json').read_text())
    data['alternate']={k:v for k,v in previous.items() if k not in ('motor','alternate') and not k.startswith('hunt.')}
    (root/'snap-scan-pair.json').write_text(json.dumps(data,separators=(',',':')))
    best=max([top,validate('snap-scan-pair')],key=rank)
    print('selected',best['builder'],'scan checkpoint',top['builder'],flush=True)
    (root/'vision.json').write_bytes((root/(best['builder']+'.json')).read_bytes())
    print(json.dumps(evaluate(('vision','fountain'),4400000,192,'plan')),flush=True)
