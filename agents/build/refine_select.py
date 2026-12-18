"""Compare refined hiders against their starting checkpoint on the same physics."""
from concurrent.futures import ThreadPoolExecutor
from shutil import copyfile
from select_quad import root,evaluate,score

def validate(name):
    row=evaluate((name,'fountain'),2000000,96,'plan')
    print(name,{k:round(row[k],4) for k in ['joins','closed','leak','survival','wins']},flush=True)
    return row

if __name__=='__main__':
    names=['locks']+[f'snap-tip-{i}' for i in range(10,61,10)]
    with ThreadPoolExecutor(4) as pool:
        rows=list(pool.map(validate,names))
    best=max(rows,key=lambda r:score(r)+r['closed']+.25*r['joins'])
    print('selected',best['builder'],flush=True)
    copyfile(root/(best['builder']+'.json'),root/'overlap.json')
