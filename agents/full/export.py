"""Extract only numeric inference tensors from OpenAI's Full checkpoint."""
import io,json,tarfile
from pathlib import Path
import numpy as np

root=Path(__file__).resolve().parent
def load():
    with tarfile.open(root.parent/'build/league-runs/transfer/source.tar.gz') as t:
        src=t.extractfile(next(m for m in t if m.name.endswith('/examples/hide_and_seek_full.npz')))
        return np.load(io.BytesIO(src.read()),allow_pickle=False)

def extract():
    a=load()
    index={}
    with (root/'full.bin').open('wb') as f:
        def put(name,x):
            assert name not in index
            index[name]=[f.tell()//4,x.size]
            f.write(x.astype('<f4').tobytes())
        for k in a.files:
            if k.startswith('policy/normalize_') and k.endswith('/mean:0'):
                name=k.split('/')[1][10:]
                d=a[k.replace('mean:', 'debiasing_term:')]
                mean=a[k]/d
                put(name+'/mean',mean)
                put(name+'/std',np.maximum(a[k.replace('mean:','sq:')]/d-mean**2,.01)**.5)
            if k.startswith(('policy/policy_net/','policy/policy_out/')):
                parts=k[:-2].split('/')
                name=parts[-3] if parts[-2] in ('LayerNorm','dense') else parts[-2]
                x=a[k]
                put(name+'/'+parts[-1],x.T if x.ndim==2 else x)
    (root/'index.json').write_text(json.dumps(index))
if __name__=='__main__': extract()
