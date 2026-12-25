"""On-policy categorical PPO over short paths in the campus graph."""

import argparse
import base64
import json
from pathlib import Path
import subprocess
from time import monotonic
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parent
CHOICES, FEATURES, STEPS = 10, 54, 40
WINDOW, TOKEN, DIM, HEADS = 16, 72, 64, 4
WIDTH = CHOICES * FEATURES + WINDOW * TOKEN
CONTROL = "waypoints-v2"
ROLES = ("hider", "seeker")
ARCHITECTURE = "temporal-v1"


class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.qkv = nn.Linear(DIM, 3 * DIM)
        self.out = nn.Linear(DIM, DIM)
        self.up = nn.Linear(DIM, DIM)
        self.down = nn.Linear(DIM, DIM)

    def forward(self, x, mask):
        q, k, v = self.qkv(F.layer_norm(x, (DIM,))).chunk(3, -1)
        q, k, v = [
            a.view(-1, WINDOW, HEADS, DIM // HEADS).transpose(1, 2) for a in (q, k, v)
        ]
        a = F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
        x = x + self.out(a.transpose(1, 2).reshape_as(x))
        return x + self.down(torch.tanh(self.up(F.layer_norm(x, (DIM,)))))


def packed(x):
    return base64.b64encode(
        x.detach().numpy().astype("<f4", copy=False).tobytes()
    ).decode("ascii")


def layer(l):
    return dict(weight=packed(l.weight), bias=packed(l.bias))


class Agent(nn.Module):
    def __init__(self):
        super().__init__()
        self.actor = nn.Sequential(nn.Linear(FEATURES, 24), nn.Tanh(), nn.Linear(24, 1))
        self.value = nn.Sequential(nn.Linear(FEATURES, 48), nn.Tanh(), nn.Linear(48, 1))
        nn.init.orthogonal_(self.actor[2].weight, 0.03)
        self.embed = nn.Linear(TOKEN, DIM)
        self.position = nn.Parameter(torch.randn(WINDOW, DIM) * 0.06)
        self.blocks = nn.ModuleList([Block(), Block()])
        self.modulate = nn.Linear(DIM, 24)
        self.critic_context = nn.Linear(DIM, 1)
        # Initial logits and values exactly match a warm-started feed-forward policy.
        for l in [self.modulate, self.critic_context]:
            nn.init.zeros_(l.weight)
            nn.init.zeros_(l.bias)
        self.register_buffer(
            "causal",
            torch.ones(WINDOW, WINDOW, dtype=torch.bool).tril(),
            persistent=False,
        )

    def forward(self, x, history):
        valid = x[:, :, 0] > 0
        # Left padding has no keys. Padded queries are discarded and never read.
        mask = self.causal & (history[:, None, None, :, 0] > 0)
        z = self.embed(history) + self.position
        for block in self.blocks:
            z = block(z, mask)
        context = F.layer_norm(z[:, -1], (DIM,))
        hidden = torch.tanh(self.actor[0](x))
        weights = self.actor[2].weight + self.modulate(context)
        logits = (hidden * weights[:, None]).sum(-1) + self.actor[2].bias
        pooled = x.sum(1) / valid.sum(1, keepdim=True).clamp_min(1)
        # Train the critic on the context without letting value gradients
        # change the actor between PPO policy updates.
        value = self.value(pooled) + self.critic_context(context.detach())
        return logits.masked_fill(~valid, -1e8).log_softmax(1), value.flatten()

    def export(self):
        return dict(
            actor=[layer(self.actor[0]), layer(self.actor[2])],
            embed=layer(self.embed),
            position=packed(self.position),
            blocks=[
                {name: layer(l) for name, l in b.named_children()} for b in self.blocks
            ],
            modulate=layer(self.modulate),
        )


def update(agent, opt, rows, entropy):
    history = rows[:, :, CHOICES * FEATURES : WIDTH].reshape(
        -1, STEPS + 1, WINDOW, TOKEN
    )
    tokens = history[:, :-1].flatten(0, 1)
    states = rows[:, :, : CHOICES * FEATURES].reshape(-1, STEPS + 1, CHOICES, FEATURES)
    x = states[:, :-1].flatten(0, 1)
    actions, old, reward, status = rows[:, :-1, WIDTH:].unbind(-1)
    actions, old = actions.long().reshape(-1, 1), old.flatten()
    valid = (status.flatten() != 2).nonzero().flatten()
    if not len(valid):
        return
    with torch.no_grad():
        lp, value = agent(states.flatten(0, 1), history.flatten(0, 1))
        actual = (
            lp.view(-1, STEPS + 1, CHOICES)[:, :-1]
            .reshape(-1, CHOICES)
            .gather(1, actions)
            .flatten()
        )
        assert (actual[valid] - old[valid]).abs().max() < 1e-4, "browser actor mismatch"
        value = value.view(-1, STEPS + 1)
        live = (status == 0).float()
        delta = reward + 0.991 * live * value[:, 1:] - value[:, :-1]
        adv = torch.zeros_like(delta)
        tail = 0
        for t in reversed(range(STEPS)):
            tail = delta[:, t] + 0.991 * 0.94 * live[:, t] * tail
            adv[:, t] = tail
        target = (adv + value[:, :-1]).flatten()
        a = adv.flatten()[valid]
        adv = (adv.flatten() - a.mean()) / (a.std(unbiased=False) + 1e-6)
    for _ in range(3):
        for idx in valid[torch.randperm(len(valid))].split(384):
            logp, value = agent(x[idx], tokens[idx])
            ratio = (logp.gather(1, actions[idx]).flatten() - old[idx]).exp()
            gain = torch.minimum(
                ratio * adv[idx], ratio.clamp(0.8, 1.2) * adv[idx]
            ).mean()
            ent = -(logp.exp() * logp).sum(1).mean()
            loss = 0.5 * (value - target[idx]).square().mean() - gain - entropy * ent
            opt.zero_grad(set_to_none=True)
            loss.backward()
            nn.utils.clip_grad_norm_(opt.param_groups[0]["params"], 0.7)
            nn.utils.clip_grad_norm_(agent.value.parameters(), 2.0)
            opt.step()


def train(args):
    torch.manual_seed(args.seed)
    torch.set_num_threads(1)
    args.out.mkdir(parents=True, exist_ok=True)
    agents = {r: Agent() for r in ROLES}
    opts = {
        r: torch.optim.Adam(
            [
                dict(
                    params=[
                        p
                        for name, p in a.named_parameters()
                        if not name.startswith(("value.", "critic_context."))
                    ],
                    lr=args.lr,
                ),
                dict(
                    params=[*a.value.parameters(), *a.critic_context.parameters()],
                    lr=0.001,
                ),
            ],
            eps=1e-5,
        )
        for r, a in agents.items()
    }
    start = 0
    if args.init:
        saved = torch.load(args.init, weights_only=True)
        if saved["control"] != CONTROL or "architecture" in saved:
            raise ValueError("--init expects the feed-forward waypoint weights")
        for r in ROLES:
            for name in ("actor", "value"):
                getattr(agents[r], name).load_state_dict(
                    {
                        k[len(name) + 1 :]: v
                        for k, v in saved[r][0].items()
                        if k.startswith(name + ".")
                    }
                )
    if args.resume:
        saved = torch.load(args.resume, weights_only=True)
        if saved["control"] != CONTROL or saved.get("architecture") != ARCHITECTURE:
            raise ValueError(
                "--resume expects a temporal checkpoint. Use --init for the feed-forward baseline."
            )
        start = saved["step"]
        args.retention = saved["retention"]
        for r in ROLES:
            agents[r].load_state_dict(saved[r][0])
            opts[r].load_state_dict(saved[r][1])

    def export():
        return {r: a.export() for r, a in agents.items()}

    workers = [
        subprocess.Popen(
            [
                "node",
                ROOT / "sample-routes.mjs",
                str(args.seed + start * args.workers + i),
            ],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
        )
        for i in range(args.workers)
    ]
    n = args.envs * (STEPS + 1) * 3 * (WIDTH + 4)
    now = monotonic()
    try:
        for step in range(start + 1, args.steps + 1):
            frac = (step - start - 1) / max(1, args.steps - start - 1)
            msg = (
                json.dumps(
                    dict(
                        models=export(),
                        steps=STEPS,
                        count=args.envs,
                        retention=args.retention,
                    )
                ).encode()
                + b"\n"
            )
            for w in workers:
                w.stdin.write(msg)
                w.stdin.flush()
            batch = torch.from_numpy(
                np.concatenate(
                    [np.frombuffer(w.stdout.read(n * 4), "<f4") for w in workers]
                )
            ).view(args.workers * args.envs, STEPS + 1, 3, WIDTH + 4)
            for r, rows in [
                ("hider", batch[:, :, :2].transpose(1, 2).flatten(0, 1)),
                ("seeker", batch[:, :, 2]),
            ]:
                opts[r].param_groups[0]["lr"] = args.lr * (1 - 0.8 * frac)
                update(agents[r], opts[r], rows, 0.025 - 0.019 * frac)
            if step % 10 == 0 or step == start + 1:
                print(
                    step,
                    round(monotonic() - now, 2),
                    "seconds",
                    "mean rewards",
                    batch[:, :-1, :, -2].mean((0, 1)).tolist(),
                    flush=True,
                )
            if step % 25 == 0 or step in (start + 1, args.steps):
                data = dict(
                    control=CONTROL,
                    retention=args.retention,
                    architecture=ARCHITECTURE,
                    step=step,
                    seed=args.seed,
                    temperature=0.65,
                    models=export(),
                )
                (args.out / f"policy-{step}.json").write_text(
                    json.dumps(data, separators=(",", ":"))
                )
                torch.save(
                    dict(
                        control=CONTROL,
                        retention=args.retention,
                        architecture=ARCHITECTURE,
                        step=step,
                        **{
                            r: [agents[r].state_dict(), opts[r].state_dict()]
                            for r in ROLES
                        },
                    ),
                    args.out / f"step-{step}.pt",
                )
    finally:
        for w in workers:
            w.stdin.close()
            w.wait()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--steps", type=int, default=125)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--envs", type=int, default=2)
    parser.add_argument("--seed", type=int, default=71927)
    parser.add_argument("--out", type=Path, required=True)
    init = parser.add_mutually_exclusive_group()
    init.add_argument("--resume", type=Path)
    init.add_argument(
        "--init",
        type=Path,
        help="Initialize actor and critic from a feed-forward route checkpoint",
    )
    parser.add_argument("--retention", type=float, choices=(0, 2), default=2)
    parser.add_argument("--lr", type=float, default=0.0003)
    train(parser.parse_args())
