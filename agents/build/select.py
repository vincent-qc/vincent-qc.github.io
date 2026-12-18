"""Score candidate policies on a common held-out pool of both starts."""
from concurrent.futures import ThreadPoolExecutor
import json, subprocess, shutil, time
from pathlib import Path
root=Path(__file__).resolve().parent
def score(name):
    for _ in range(120):
        if (root/f'{name}.json').exists():break
        time.sleep(1)
    results=subprocess.check_output(['node','evaluate.mjs',name,'32','600000','56'],cwd=root,text=True)
    rows=[json.loads(row) for row in results.splitlines()]
    value=sum(2*r['new']/32+r['hidden'] for r in rows)
    print(name,round(value,4),[r['new'] for r in rows],flush=True)
    return value,name
with ThreadPoolExecutor(5) as pool:
    best=max(pool.map(score,[f'snap-{j}' for j in [20,40,60,80,100,120,132]]))
print('selected',best)
shutil.copyfile(root/(best[1]+'.json'),root/'builder.json')
