import json
import sys
import torch
from dagger import run, ROOT

checkpoint = torch.load(run/f'round{int(sys.argv[1])}.pt', weights_only=True)
weights = {name: [[params[f'{i}.weight'].tolist(), params[f'{i}.bias'].tolist()]
                  for i in (0,2,4)] for name,params in checkpoint.items()}
(ROOT/'student.json').write_text(json.dumps(weights,separators=(',',':')))
