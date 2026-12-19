"""Train recurrent option policies in the live Quad physics environment."""

from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json, subprocess, argparse, time
import torch
from torch import nn
from torch.nn.utils.rnn import pad_sequence

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "league-runs" / "plant"
torch.set_num_threads(1)


class Policy(nn.Module):
    def __init__(self):
        super().__init__()
        self.embed = nn.Linear(14, 16)
        self.query = nn.Linear(16, 16)
        self.gru = nn.GRU(32, 64, batch_first=True)
        self.key = nn.Linear(64, 16)
        self.option = nn.Linear(24, 16)
        self.bias = nn.Linear(24, 1)
        self.value = nn.Sequential(
            nn.Linear(64 + 16 + 4 * 14, 64), nn.Tanh(), nn.Linear(64, 1)
        )

    def forward(self, obs, ents, opts):
        tokens = self.embed(ents).tanh()
        score = (tokens * self.query(obs).unsqueeze(2)).sum(-1) / 4
        att = score.masked_fill(ents.abs().sum(-1) == 0, -1e8).softmax(-1)
        context = (tokens * att.unsqueeze(-1)).sum(2)
        h, _ = self.gru(torch.cat((obs, context), -1))
        logits = (self.option(opts).tanh() * self.key(h).unsqueeze(2)).sum(
            -1
        ) / 4 + self.bias(opts).squeeze(-1)
        # The critic sees all four dragons together even during masked actions.
        value = self.value(
            torch.cat((h, context, ents[:, :, :4].flatten(2)), -1)
        ).squeeze(-1)
        return logits.masked_fill(opts.abs().sum(-1) == 0, -1e8), value

    def export(self):
        return {
            k: v.tolist()
            for k, v in self.state_dict().items()
            if not k.startswith("value.")
        }


def simulate(p, settings, seeds):
    p.stdin.write(
        json.dumps(dict(settings=settings, seeds=seeds), allow_nan=False) + "\n"
    )
    p.stdin.flush()
    return json.loads(p.stdout.readline())


def update(net, opt, games, team, bc):
    trajectories = []
    for g in games:
        for log in g["logs"][2 * team : 2 * team + 2]:
            if not log:
                continue
            rows = []
            for t, obs, entities, options, choice, lp, guide in log:
                ret = sum(
                    e[team + 1] * 0.998 ** (e[0] - t) for e in g["events"] if e[0] > t
                )
                rows.append(
                    (
                        obs,
                        entities + [[0.0] * 14] * (20 - len(entities)),
                        options + [[0.0] * 24] * (32 - len(options)),
                        choice,
                        lp,
                        guide,
                        ret,
                    )
                )
            trajectories.append(list(zip(*rows)))
    if not trajectories:
        return
    obs, ents, opts, ids, old, expert, returns = [
        pad_sequence([torch.tensor(x) for x in batch], batch_first=True)
        for batch in zip(*trajectories)
    ]
    mask = opts.abs().sum((-2, -1)) > 0
    for epoch in range(3):
        logits, value = net(obs.float(), ents.float(), opts.float())
        dist = torch.distributions.Categorical(logits=logits[mask])
        if bc:
            loss = -dist.log_prob(expert[mask]).mean()
        else:
            diff = dist.log_prob(ids[mask]) - old[mask]
            if epoch == 0:
                if diff.abs().max() > 0.001:
                    raise ValueError(f"actor mismatch {diff.abs().max()}")
                adv = returns[mask] - value.detach()[mask]
                adv = (adv - adv.mean()) / adv.std(unbiased=False).clamp_min(0.1)
            ratio = diff.exp()
            pg = torch.minimum(ratio * adv, ratio.clamp(0.8, 1.2) * adv)
            loss = (
                -pg.mean()
                + 0.1 * (value[mask] - returns[mask]).square().mean()
                - 0.012 * dist.entropy().mean()
            )
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1, error_if_nonfinite=True)
        opt.step()


def train(args):
    torch.manual_seed(41)
    nets = [Policy(), Policy()]
    opts = [torch.optim.Adam(n.parameters(), lr=0.002) for n in nets]
    OUT.mkdir(parents=True, exist_ok=True)
    workers = [
        subprocess.Popen(
            ["node", "selfplay_worker.mjs"],
            cwd=ROOT,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True,
        )
        for _ in range(6)
    ]
    start = time.time()
    try:
        with ThreadPoolExecutor(6) as pool:
            for i in range(args.steps):
                bc = i < 10
                if i == 10:
                    opts = [torch.optim.Adam(n.parameters(), lr=0.0008) for n in nets]
                cfg = dict(
                    supplied=True,
                    plant=True,
                    searchTicks=150,
                    models=[n.export() for n in nets],
                    train=True,
                    demo=bc,
                    shaping=max(
                        0, min(1, (args.steps - 10 - i) / max(1, args.steps * 0.55))
                    ),
                )
                jobs = [
                    pool.submit(
                        simulate,
                        p,
                        cfg,
                        list(range(620000 + 24 * i + 4 * j, 620004 + 24 * i + 4 * j)),
                    )
                    for j, p in enumerate(workers)
                ]
                games = sum([j.result() for j in jobs], [])
                if i == 10:
                    agents = games[0]["logs"]
                    print("first policy batch", [len(log) for log in agents])
                for team in range(2):
                    update(nets[team], opts[team], games, team, bc)
                if i % 3 == 2 or i == args.steps - 1:
                    count = (i + 1) * 24
                    print(
                        count,
                        "demo" if bc else "selfplay",
                        *(
                            k + "=" + str(round(sum(g[k] for g in games) / 24, 3))
                            for k in [
                                "won",
                                "hidden",
                                "defended",
                                "locks",
                                "closed",
                                "useful",
                            ]
                        ),
                        round(time.time() - start, 1),
                    )
                    config = dict(
                        supplied=True,
                        plant=True,
                        searchTicks=150,
                        models=[n.export() for n in nets],
                        shaping=0,
                    )
                    (OUT / f"{count}.json").write_text(
                        json.dumps(
                            dict(courtyard=config, randomQuad=True, episodes=count),
                            separators=(",", ":"),
                        )
                    )
                    torch.save([n.state_dict() for n in nets], OUT / "latest.pt")
    finally:
        for p in workers:
            p.stdin.close()
        for p in workers:
            p.wait()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--steps", type=int, default=84)
    train(parser.parse_args())
