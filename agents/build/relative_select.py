"""Use separate validation and test layouts for the construction curriculum."""
import json, time, argparse
from shutil import copyfile
from select_quad import root, evaluate, score
from concurrent.futures import ThreadPoolExecutor

def validate(name):
    if args.watch:
        deadline=time.monotonic()+600
        while not (root/(name+'.json')).exists():
            if time.monotonic()>deadline:raise TimeoutError(name)
            time.sleep(2)
        time.sleep(.5)
    row=evaluate((name,'fountain'),3300000,96,'plan')
    print(name,{k:round(row[k],4) for k in ['gap','joins','closed','leak','survival','wins']},flush=True)
    return row

def objective(row):
    return score(row)+row['closed']+.25*row['joins']-.15*row['gap']

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--watch',action='store_true')
    args=parser.parse_args()
    names=[f'snap-relative-5-{n}' for n in (32,64,96,128,160,176)]
    with ThreadPoolExecutor(3) as pool:
        baseline,*rows=pool.map(validate,['overlap',*names])
    best=max(rows,key=objective)
    print('selected',best['builder'],'validation delta',objective(best)-objective(baseline),flush=True)
    copyfile(root/(best['builder']+'.json'),root/'relative.json')
    print(json.dumps(evaluate(('relative','fountain'),3400000,192,'plan')),flush=True)
