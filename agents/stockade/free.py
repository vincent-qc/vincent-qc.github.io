"""Team PPO with three sequential pairs of continuous placement decisions."""
from pathlib import Path
import json
import subprocess
import time
import torch
from torch import nn
from torch.distributions import Categorical, Normal

ROOT = Path(__file__).resolve().parent
RUN = ROOT / 'runs' / 'free1'
BATCH, UPDATES = 64, 128
torch.manual_seed(723)
torch.set_num_threads(2)


class Team(nn.Module):
    def __init__(self):
        super().__init__()
        self.encoder = nn.Sequential(nn.Linear(128, 160), nn.Tanh(), nn.Linear(160, 128), nn.Tanh())
        self.value = nn.Linear(128, 1)
        self.pick = nn.Linear(128, 16)
        self.anchor = nn.Sequential(nn.Linear(138, 96), nn.Tanh(), nn.Linear(96, 16))
        self.pose = nn.Sequential(nn.Linear(145, 96), nn.Tanh(), nn.Linear(96, 5))
        self.log_std = nn.Parameter(torch.tensor([-.45, -.45, -.65]))

    def forward(self, obs, actions=None, greedy=False):
        h = self.encoder(obs)
        objects = obs[:, 9:].reshape(-1, 17, 7)
        valid = objects[:, :16, 0].bool()
        available = valid[:, :8] & (objects[:, :8, 6] == 0)
        rows = torch.arange(len(h))
        logp = entropy = 0
        out = []
        for i in range(2):
            def sample(logits, col):
                nonlocal logp, entropy
                dist = Categorical(logits=logits)
                k = actions[:, i, col].long() if actions is not None else (
                    logits.argmax(1) if greedy else dist.sample())
                logp = logp + dist.log_prob(k)
                entropy = entropy + dist.entropy()
                return k

            logits = self.pick(h).reshape(-1, 2, 8)[:, i]
            k = sample(logits.masked_fill(~available, -1e9), 0)
            available = available.clone()
            available[rows, k] = False
            available[:, 0] = True
            context = torch.cat([h, objects[rows, k], obs[:, 1+2*i:3+2*i],
                                 torch.full((len(h), 1), float(i))], 1)
            anchor = sample(self.anchor(context).masked_fill(~valid, -1e9), 1)
            pose = self.pose(torch.cat([context, objects[rows, anchor]], 1))
            side = sample(pose[:, :2], 2)
            normal = Normal(pose[:, 2:], self.log_std.clamp(-2, 0).exp())
            raw = actions[:, i, 3:] if actions is not None else (
                normal.mean if greedy else normal.sample())
            logp = logp + normal.log_prob(raw).sum(1)
            entropy = entropy + normal.entropy().sum(1)
            out.append(torch.cat([torch.stack([k, anchor, side], 1), raw], 1))
        return torch.stack(out, 1), logp, entropy, self.value(h).squeeze(1)


def communicate(workers, rows, reset=False):
    for i, worker in enumerate(workers):
        batch = rows[i::len(workers)]
        worker.stdin.write(json.dumps({'seeds': batch} if reset else batch)+'\n')
        worker.stdin.flush()
    result = [None]*len(rows)
    for i, worker in enumerate(workers):
        result[i::len(workers)] = json.loads(worker.stdout.readline())
    return result


@torch.no_grad()
def rollout(workers, net, start, n, test=False):
    rows = communicate(workers, list(range(start, start+n)), True)
    trajectory = []
    for _ in range(3):
        x = torch.tensor(rows, dtype=torch.float32)
        a, p, _, v = net(x, greedy=test)
        trajectory.append((x, a, p, v))
        rows = communicate(workers, a.tolist())
    metrics = {k: round(sum(r[k] for r in rows)/n, 4) for k in rows[0]}
    return trajectory, torch.tensor([r['reward'] for r in rows]), metrics


def train(workers):
    net = Team()
    opt = torch.optim.Adam(net.parameters(), lr=.0005)
    start = time.monotonic()
    best = None
    for step in range(1, UPDATES+1):
        data, reward, metrics = rollout(workers, net, 7100000+(step-1)*BATCH, BATCH)
        x, a, prev, v = map(torch.cat, zip(*data))
        target = reward.repeat(3)
        adv = target-v
        adv = (adv-adv.mean())/(adv.std()+1e-6)
        for _ in range(5):
            _, p, entropy, value = net(x, a)
            ratio = (p-prev).exp()
            loss = -torch.minimum(ratio*adv, ratio.clamp(.8, 1.2)*adv).mean()
            loss += .5*(value-target).square().mean()-.004*entropy.mean()
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(net.parameters(), .5)
            opt.step()
        checkpoint = dict(step=step, net=net.state_dict(), optimizer=opt.state_dict())
        torch.save(checkpoint, RUN/'temp.pt')
        (RUN/'temp.pt').replace(RUN/'latest.pt')
        print(step, step*BATCH, round(time.monotonic()-start, 2), metrics)
        if step == 1 or step % 16 == 0:
            _, _, score = rollout(workers, net, 7300000, 32, True)
            print('validation', score)
            key = (score['fort'], score['built'], score['hidden'])
            if best is None or key > best:
                best = key
                torch.save(checkpoint, RUN/'best.pt')
    net.load_state_dict(torch.load(RUN/'best.pt', weights_only=True)['net'])
    print('test', rollout(workers, net, 7400000, 80, True)[2], time.monotonic()-start)


if __name__ == '__main__':
    RUN.mkdir(parents=True, exist_ok=True)
    workers = [subprocess.Popen(['node','free.mjs'], cwd=ROOT, stdin=subprocess.PIPE,
                                stdout=subprocess.PIPE, text=True) for _ in range(4)]
    try:
        train(workers)
    finally:
        for w in workers:
            w.stdin.close()
            w.wait()
