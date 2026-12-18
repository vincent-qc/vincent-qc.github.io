"""Select joint weights on 64 layouts, then compare on 192 fresh seeds."""
import json,time
from concurrent.futures import ThreadPoolExecutor
from shutil import copyfile
from relative_select import objective
from select_quad import evaluate,root

def validate(n):
    name=f'snap-drive-{n}'
    deadline=time.monotonic()+300
    while not (root/(name+'.json')).exists():
        if time.monotonic()>deadline:raise TimeoutError(name)
        time.sleep(1)
    time.sleep(.4)
    row=evaluate((name,'fountain'),3600000,64,'plan')
    print(name,{k:round(row[k],4) for k in ['gap','joins','closed','leak','survival','wins']},flush=True)
    return row

if __name__=='__main__':
    with ThreadPoolExecutor(3) as pool:
        best=max(pool.map(validate,[12,24,36,48]),key=objective)
    print('selected',best['builder'],flush=True)
    copyfile(root/(best['builder']+'.json'),root/'drive.json')
    print(json.dumps(evaluate(('drive','fountain'),3800000,192,'plan')),flush=True)
