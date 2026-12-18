import json, subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
root=Path(__file__).resolve().parent

def generate(seeds):
    return subprocess.check_output(['node','team_teacher.mjs',json.dumps(seeds)],cwd=root)

if __name__=='__main__':
    seeds=json.loads(subprocess.check_output(['node','team_teacher.mjs','seeds'],cwd=root))
    with ThreadPoolExecutor(8) as pool, (root/'snap-team-demos.json').open('wb') as f:
        for i,data in enumerate(pool.map(generate,[seeds[j:j+24] for j in range(0,len(seeds),24)])):
            f.write(data)
            print((i+1)*24,flush=True)
