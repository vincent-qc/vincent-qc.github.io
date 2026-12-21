"""Shared, recurrent behavior cloning with closed-loop Matter.js evaluation."""
import json
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parent
RUN = ROOT / 'runs' / 'overlap1'
N, EPOCHS, WORKERS = 2048, 20, 4
torch.set_num_threads(3)
torch.manual_seed(42)


class Actor(nn.Module):
    def __init__(self, width):
        super().__init__()
        self.encoder = nn.Sequential(nn.Linear(width, 96), nn.SiLU())
        self.gru = nn.GRU(96, 96, batch_first=True)
        self.head = nn.Linear(96, 7)

    def forward(self, x, h=None):
        states, h = self.gru(self.encoder(x), h)
        out = self.head(states)
        mask = F.pad(x[..., -3:], (1, 0), value=1)
        return out[..., :3].tanh(), out[..., 3:].masked_fill(mask == 0, -1e6), h


def call(worker, message):
    worker.stdin.write(json.dumps(message)+'\n')
    worker.stdin.flush()
    return json.loads(worker.stdout.readline())


@torch.no_grad()
def evaluate(model, worker, start, n):
    obs = call(worker, dict(start=start, n=n))
    h = None
    while isinstance(obs[0], list):
        move, op, h = model(torch.tensor(obs).float()[:, None], h)
        actions = torch.cat((move, op.argmax(-1, keepdim=True)), -1)
        obs = call(worker, actions[:, 0].tolist())
    return dict(n=n, locks=sum(r['locks'] for r in obs), closed=sum(r['closed'] for r in obs),
                forts=sum(r['locks']==4 and r['closed'] and r['both'] for r in obs),
                hidden=round(sum(r['hidden'] for r in obs)/n, 4), wins=sum(r['won'] for r in obs))


def train(workers):
    start = time.monotonic()
    demos = []
    weights = torch.tensor([1., 12., 1., 12.])

    def update(batch):
        x, y = batch[..., :-4], batch[..., -4:]
        move, op, _ = model(x)
        loss = F.mse_loss(move[..., :2], y[..., :2])
        loss += ((move[..., 2]-y[..., 2]).square()*x[..., -1]).mean()
        loss += F.cross_entropy(op.flatten(0, 1), y[..., 3].long().flatten(), weight=weights)
        optimizer.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.)
        optimizer.step()
        return loss.item()

    def save(name):
        torch.save(dict(model=model.state_dict(), width=width, optimizer=optimizer.state_dict()),
                   RUN/'temp.pt')
        (RUN/'temp.pt').replace(RUN/name)

    with ThreadPoolExecutor(WORKERS) as pool:
        for j in range(0, N, WORKERS):
            tasks = [pool.submit(call, w, dict(seed=2000000+j+i)) for i,w in enumerate(workers)]
            for task in tasks:
                rows = task.result()
                if rows:
                    demos.extend(rows)
            if j == 0:
                width = len(demos[0][0])-4
                model = Actor(width)
                optimizer = torch.optim.AdamW(model.parameters(), lr=.002)
            done = j+WORKERS
            if done % 16 == 0:
                loss = update(torch.tensor(demos[-32:], dtype=torch.float32))
                save('latest.pt')
                print(f'maps={done}/{N} accepted={len(demos)//2} loss={loss:.4f} elapsed={time.monotonic()-start:.1f}s')
            if done == 32:
                print('pilot validation', evaluate(model,workers[0],3000000,4))
    data = torch.tensor(demos, dtype=torch.float32)
    torch.save(data, RUN/'demos.pt')
    best = None
    for epoch in range(1, EPOCHS+1):
        losses = [update(data[idx]) for idx in torch.randperm(len(data)).split(64)]
        save('latest.pt')
        print(f'epoch={epoch} loss={sum(losses)/len(losses):.4f} elapsed={time.monotonic()-start:.1f}s')
        if epoch % 5 == 0:
            scores = evaluate(model,workers[0],3000000,24)
            print('validation', scores)
            key = (scores['forts'],scores['closed'],scores['hidden'])
            if best is None or key > best:
                best = key
                save('best.pt')
    model.load_state_dict(torch.load(RUN/'best.pt', weights_only=True)['model'])
    print('held out',evaluate(model,workers[0],4000000,80))
    print('complete',time.monotonic()-start)


if __name__ == '__main__':
    RUN.mkdir(parents=True, exist_ok=True)
    workers = [subprocess.Popen(['node','worker.mjs'],cwd=ROOT,stdin=subprocess.PIPE,
                                stdout=subprocess.PIPE,text=True) for _ in range(WORKERS)]
    try:
        train(workers)
    finally:
        for worker in workers:
            worker.stdin.close()
            worker.wait()
