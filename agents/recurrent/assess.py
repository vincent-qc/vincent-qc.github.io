import sys
from train import Actor,ROOT,Worlds,rollout,torch,np,json

def load(name):
    nets=[Actor(),Actor()]
    for net,state in zip(nets,json.loads((ROOT/(name+'.json')).read_text())):
        net.load_state_dict({k:torch.tensor(v) for k,v in state.items()})
    return nets

def evaluate(pool,nets,stage,mode,n,start):
    parts=[]
    for i in range(0,n,32):
        config=[[start+j,stage,mode] for j in range(i,min(i+32,n))]
        pair=[nets[0],None] if stage<=2 else [None,nets[1]] if stage==3 else nets
        parts.append(rollout(pool,config,pair)[-1])
    return np.concatenate(parts)

if __name__=='__main__':
    pool=Worlds()
    try:
        for name in sys.argv[1:]:
            nets=load(name)
            for stage in (1,2,3,4,5):
                results=evaluate(pool,nets,stage,'full',32,60000)
                print(name,stage,results.mean(0).round(3),flush=True)
    finally:pool.close()
