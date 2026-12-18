"""Select each side on validation maps only, then export browser GRU weights."""
from assess import load,evaluate,ROOT,Worlds,np,json
import sys

def export(nets):
    with (ROOT/'actors.bin').open('wb') as f:
        for net in nets:
            for tensor in net.state_dict().values():
                f.write(tensor.numpy().astype('<f4').tobytes())

if __name__=='__main__':
    pool=Worlds()
    try:
        scores={}
        for name in sys.argv[1:]:
            import time
            for _ in range(120):
                if (ROOT/(name+".json")).exists(): break
                time.sleep(1)
            nets=load(name)
            one,two,stairs,duel,free=[evaluate(pool,nets,s,'full',24,60000).mean(0) for s in range(1,6)]
            # Evaluate independent skills as well as held-out self-play.
            scores[name]=[float(one[0]+two[0]+two[1]+duel[1]+free[0]),
                          float(1-stairs[0]+stairs[2]+duel[2]+1-free[0])]
            print(name,scores[name],duel,flush=True)
        names=[max(scores,key=lambda k:scores[k][i]) for i in range(2)]
        print('selected',names,flush=True)
        export([load(name)[i] for i,name in enumerate(names)])
        (ROOT/'selection.json').write_text(json.dumps(dict(names=names,scores=scores)))
    finally:pool.close()
