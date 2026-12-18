"""Run from agents/build with OpenAI's hide_and_seek_quadrant.npz saved as
league-runs/transfer/policy.npz. Writes experimental artifacts only.
"""
import copy
import json
import torch.nn.functional as F
from partners import ROOT, N, Hiders, Partners, MixedPool, shared, torch
from quadrant_teacher import Teacher

OUT = ROOT/'league-runs/transfer'


def actor(net, x, state=None):
    extra = net.extra(x[..., 149:])
    extra[..., 16:21] = 0
    y, state = net.gru(net.enc(x[..., :149]+extra), state)
    raw = net.head(y)
    return raw[..., :3].tanh(), raw[..., 3:].masked_fill(x[..., 16:21] == 0, -1e8), state


@torch.no_grad()
def rollout(pool, seed, policy, base=None, seeker=None):
    torch.manual_seed(seed)
    present = torch.tensor([[True, True, False]]*N)
    data = pool.run(reset=list(range(seed, seed+N)), duos=[True]*N, trios=[False]*N,
                    pressure=True, home=True, stage=7)
    hs = ss = bs = None
    rows, labels = [], []
    grabs = seen = closed = 0.
    for tick in range(110 if base else 50):
        raw = data[:, 20:318].reshape(N, 2, 149)
        extra = data[:, None, 318:320]*data[:, 337:339, None]
        x = torch.cat((raw, extra, torch.ones(N, 2, 1), torch.zeros(N, 2, 3)), 2).reshape(2*N, 155)
        if base:
            motion, logits, bs = actor(base, x[None], bs)
        if tick < 50 and isinstance(policy, Teacher):
            cmd = policy.step(x, tick)
        else:
            if tick < 50:
                motion, logits, hs = actor(policy, x[None], hs)
            cmd = torch.cat((motion[0], logits[0].argmax(-1, keepdim=True)), 1)
        if tick < 50:
            rows.append(x)
            labels.append(cmd)
        modes = None
        if tick >= 50 and tick%2 == 0:
            decisions, _, ss = seeker(shared(data, present, True), ss, True)
            modes = decisions.argmax(-1).reshape(N, 3).tolist()
        data = pool.run(actions=cmd.reshape(N, 2, 4).tolist(), modes=modes)
        if tick < 50:
            grabs += data[:, 1].sum().item()
            closed += data[:, 3].sum().item()
        else:
            seen += data[:, 0].sum().item()
    print(seed, 'closed', closed, '/', N, 'grabs/game', grabs/N, 'seen', seen/(300*N) if base else '-')
    return torch.stack(rows), torch.stack(labels)


def loss(net, x, target):
    motion, logits, _ = actor(net, x)
    return F.mse_loss(motion, target[..., :3]) + F.cross_entropy(
        logits.reshape(-1, 5), target[..., 3].long().flatten(), weight=torch.tensor([1., 12., 4., 12., 8.]))


def run(pool):
    d = torch.load(ROOT/'league-runs/quad25/latest.pt', weights_only=True)
    base, seeker = Hiders(True), Partners(True, bearings=True)
    base.load_state_dict(d['h'])
    seeker.load_state_dict(d['s'])
    teacher = Teacher(OUT/'policy.npz')
    student = copy.deepcopy(base)
    train = [rollout(pool, 71000000+i*N, teacher) for i in range(5)]
    x, target = [torch.cat(parts, 1) for parts in zip(*train)]
    print('teacher')
    test = rollout(pool, 81000000, teacher, base, seeker)
    print('initial held-out loss', loss(base, *test).item())
    opt = torch.optim.Adam(student.parameters(), lr=.001)
    for epoch in range(10):
        for ids in torch.randperm(x.size(1)).split(64):
            opt.zero_grad()
            err = loss(student, x[:, ids], target[:, ids])
            err.backward()
            torch.nn.utils.clip_grad_norm_(student.parameters(), 1., error_if_nonfinite=True)
            opt.step()
    print('final held-out loss', loss(student, *test).item())
    torch.save(student.state_dict(), OUT/'student.pt')
    weights = {k: v for k, v in student.state_dict().items() if k.startswith(('enc.', 'extra.', 'gru.', 'head.'))}
    with (OUT/'student.bin').open('wb') as f:
        fields = {}
        for k, v in weights.items():
            fields[k] = [f.tell()//4, list(v.shape)]
            f.write(v.numpy().astype('<f4').tobytes())
    (OUT/'student.json').write_text(json.dumps(fields))
    for name, policy in [('baseline', base), ('student', student)]:
        print(name)
        rollout(pool, 81000000, policy, base, seeker)


if __name__ == '__main__':
    torch.set_num_threads(1)
    pool = MixedPool()
    pool.stride = 359
    try:
        run(pool)
    finally:
        pool.close()
