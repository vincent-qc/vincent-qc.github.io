"""Select by release geometry and survival against the unchanged seeker."""
from select_quad import evaluate, score, root, ThreadPoolExecutor
from shutil import copyfile

def validate(name):
    row=evaluate((name,'fountain'),1800000,96,'plan')
    print(name, {k:round(row[k],4) for k in ['locks','unlocks','joins','closed','leak','survival','wins']}, flush=True)
    return row

if __name__=='__main__':
    with ThreadPoolExecutor(4) as pool:
        rows=list(pool.map(validate,[f'snap-pose-{i}' for i in range(0,81,20)]))
    best=max(rows,key=lambda r:score(r)+r['closed'])
    print('selected',best['builder'])
    copyfile(root/(best['builder']+'.json'),root/'locks.json')
