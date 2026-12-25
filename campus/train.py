"""Two-policy A2C and PPO with on-policy samples from the campus simulator."""
import argparse
import json
from pathlib import Path
import subprocess
from time import monotonic

import numpy as np
import torch
from torch import nn

ROOT = Path(__file__).resolve().parent
OBS, STEPS = 124, 64
MEMORY_START, MEMORY_COUNT = 82, 18
# The legacy ray encoder reduces 66 ray channels to 32 learned features.
RAY_MEMORY, RAY_OPPONENT = 48, 66
PATH_START, PATH_COUNT = 42, 6
OBSERVATION = "campus-map-v1"
OPPONENT_COUNT = 12
CONTROL = "steer-pedal-v1"
ROLES = ("hider", "seeker")


class Model(nn.Module):
    def __init__(self, outputs, rays=False):
        super().__init__()
        self.conv = nn.Conv1d(2, 4, 5, stride=4) if rays else None
        self.fc = nn.Linear(OBS - 34 if rays else OBS, 48)
        self.out = nn.Linear(48, outputs)
        for layer, scale in [(self.conv, 1.4), (self.fc, 1.4), (self.out, .03 if outputs == 2 else 1.)]:
            if layer is None:
                continue
            nn.init.orthogonal_(layer.weight, scale)
            nn.init.zeros_(layer.bias)
        if outputs == 2:
            nn.init.constant_(self.out.bias[1:], .45)  # Explore motion from rest.

    def forward(self, x):
        if self.conv is not None:
            rays = self.conv(x[:, :66].reshape(-1, 2, 33)).tanh().flatten(1)
            x = torch.cat([rays, x[:, 66:]], 1)
        return self.out(self.fc(x).tanh())

    def export(self):
        return [dict(weight=l.weight.detach().flatten().tolist(), bias=l.bias.detach().tolist())
                for l in (self.conv, self.fc, self.out) if l is not None]


def update(policy, rows, std, smooth, a2c, recovery):
    actor, critic, opt = policy
    states = rows[:, :, :OBS]
    act, old, rewards, status = rows[:, :-1, OBS:].split([2, 2, 1, 1], -1)
    x = states[:, :-1].flatten(0, 1)
    act, old = act.flatten(0, 1), old.flatten(0, 1)
    valid = (status.flatten() != 2).nonzero().flatten()
    if not len(valid):
        return
    with torch.no_grad():
        assert (actor(x[valid])-old[valid]).abs().max() < 1e-4, 'actor export mismatch'
        value = critic(states.flatten(0, 1)).view(-1, STEPS+1)
        live = (status.squeeze(-1) == 0).float()
        delta = rewards.squeeze(-1) + .9975 * live * value[:, 1:] - value[:, :-1]
        advantage = torch.zeros_like(delta)
        tail = 0
        for t in reversed(range(STEPS)):
            tail = delta[:, t] + .9975 * .97 * live[:, t] * tail
            advantage[:, t] = tail
        target = (value[:, :-1] + advantage).flatten()
        advantage = advantage.flatten()
        a = advantage[valid]
        advantage = (advantage - a.mean()) / (a.std(unbiased=False) + 1e-6)
        oldlp = -.5 * ((act - old) / std).square().sum(1)
    # A2C uses a single synchronous policy-gradient step over all active agents.
    for _ in range(1 if a2c else 4):
        for idx in ([valid] if a2c else valid[torch.randperm(len(valid))].split(512)):
            obs = x[idx]
            mean = actor(obs)
            lp = -.5 * ((act[idx] - mean) / std).square().sum(1)
            if a2c:
                gain = (lp * advantage[idx]).mean()
            else:
                ratio = (lp - oldlp[idx]).exp()
                gain = torch.minimum(ratio * advantage[idx], ratio.clamp(.8, 1.2)*advantage[idx]).mean()
            loss = (critic(obs).flatten() - target[idx]).square().mean()
            opt.zero_grad(set_to_none=True)
            # Regularize steering changes and saturation on each independent axis.
            steering = (mean[:, 0] - obs[:, 72]).square()
            excess = (mean.abs() - 1).relu().square().sum(1)
            penalty = smooth * (steering + excess).mean()
            if recovery:
                # Low speed plus little displacement over both history windows.
                # Discourage holding the brake on clear ground and pushing
                # straight into a blocked path. The policy chooses turn direction.
                slow = (1 - 2 * obs[:, 71]).relu()
                confined = (1 - 3 * obs[:, 96]).relu() * (1 - 6 * obs[:, 99]).relu()
                blocked = obs[:, 77]
                brake = (.65 - mean[:, 1]).relu().square()
                straight = (.7 - mean[:, 0].abs()).relu().square()
                penalty = penalty + recovery * (slow * confined * (
                    (1 - blocked) * brake + blocked * straight)).mean()
            (.5 * loss - gain + penalty).backward()
            nn.utils.clip_grad_norm_(actor.parameters(), .7)
            nn.utils.clip_grad_norm_(critic.parameters(), 2.)
            opt.step()


def train(args):
    torch.manual_seed(args.seed)
    torch.set_num_threads(1)
    rays = args.local_only or args.rays
    observation = None if rays else OBSERVATION
    memory_start = RAY_MEMORY if rays else MEMORY_START
    policies = {}
    for role in ROLES:
        a, c = Model(2, rays), Model(1, rays)
        opt = torch.optim.Adam([dict(params=a.parameters(), lr=.001),
                                dict(params=c.parameters(), lr=.002)], eps=1e-5)
        policies[role] = a, c, opt
    start = 0
    if args.resume:
        saved = torch.load(args.resume, weights_only=True)
        if saved.get("control") != CONTROL:
            raise ValueError("Resume requires a steering and pedal checkpoint")
        start = saved['step']
        for role in ROLES:
            a, c, opt = policies[role]
            actor_state, critic_state, opt_state = saved[role]
            if rays:
                if saved.get('observation') is not None:
                    raise ValueError('Cannot load a map checkpoint into a ray encoder')
                # Upgrade older checkpoints without changing any learned feature weights.
                # Apply the same column insertions to both Adam moment estimates.
                def expand(weight):
                    if weight.size(1) == 60:
                        zeros = weight.new_zeros(weight.size(0), PATH_COUNT)
                        weight = torch.cat([weight[:, :PATH_START], zeros, weight[:, PATH_START:]], 1)
                    if weight.size(1) == 66:
                        traces = weight[:, -6:] if saved.get("history", False) else torch.zeros_like(weight[:, -6:])
                        zeros = weight.new_zeros(weight.size(0), MEMORY_COUNT - 6)
                        weight = torch.cat([weight[:, :RAY_MEMORY], traces, zeros, weight[:, RAY_MEMORY:-6]], 1)
                    zeros = weight.new_zeros(weight.size(0), OPPONENT_COUNT)
                    return torch.cat([weight[:, :RAY_OPPONENT], zeros, weight[:, RAY_OPPONENT:]], 1)

                opt.load_state_dict(opt_state)
                for net, state in ((a, actor_state), (c, critic_state)):
                    if state['fc.weight'].size(1) in (60, 66, 78):
                        state['fc.weight'] = expand(state['fc.weight'])
                        moments = opt.state[net.fc.weight]
                        for key in ('exp_avg', 'exp_avg_sq'):
                            moments[key] = expand(moments[key])
                    net.load_state_dict(state)
                continue
            if saved.get('observation') == OBSERVATION:
                opt.load_state_dict(opt_state)
            elif saved.get('observation') is not None:
                raise ValueError('Incompatible observation format')
            for net, state in ((a, actor_state), (c, critic_state)):
                if saved.get('observation') is None:
                    # Keep controls, memory and global coordinates from the ray actor.
                    # Drop its convolution and start learning map weights from zero.
                    weight = state['fc.weight']
                    if weight.size(1) != 90:
                        raise ValueError('Expected a global tracking checkpoint')
                    expanded = weight.new_zeros(weight.size(0), OBS)
                    expanded[:,66:] = weight[:,32:]
                    expanded[:,73:76] = 0
                    state['fc.weight'] = expanded
                    del state['conv.weight'], state['conv.bias']
                net.load_state_dict(state)
    def export():
        return {r: policies[r][0].export() for r in ROLES}
    args.out.mkdir(parents=True, exist_ok=True)
    workers = [subprocess.Popen(['node', ROOT/'sample.mjs', str(args.seed+start*args.workers+i)],
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE)
               for i in range(args.workers)]
    now = monotonic()
    n = args.envs * (STEPS+1) * 3 * (OBS+6)
    tags = captures = 0
    try:
        for step in range(start+1, args.steps+1):
            frac = (step-1) / max(args.steps-1, 1)
            # Reopen exploration after reward changes without resetting learned weights.
            if args.explore is not None:
                frac = (step-start-1) / max(args.steps-start-1, 1)
            initial_std = args.explore if args.explore is not None else .55
            std = initial_std + (.23-initial_std)*frac
            # Anneal the training-only progress signal before the final updates.
            shaping = args.coin_progress * min(1., max(0., (.90-frac)/.35))
            msg = json.dumps(dict(models=export(), count=args.envs, steps=STEPS, std=std,
                                  practice=args.practice, climb=args.climb, coinProgress=shaping,
                                  idleCost=args.idle_cost, stallCost=args.stall_cost, useMap=not rays,
                                  globalTracking=not args.local_only, history=not args.no_history)).encode()+b'\n'
            for w in workers:
                w.stdin.write(msg)
                w.stdin.flush()
            batch = torch.from_numpy(np.concatenate([np.frombuffer(w.stdout.read(n*4), '<f4')
                                                      for w in workers])).view(-1, STEPS+1, 3, OBS+6)
            for role, rows in [('hider', batch[:, :, :2].transpose(1, 2).flatten(0, 1)),
                               ('seeker', batch[:, :, 2])]:
                policies[role][2].param_groups[0]['lr'] = .001 * (1-.75*frac)
                update(policies[role], rows, std, args.smooth, step <= args.a2c, args.recovery)
            tags += int((batch[:, :-1, :2, -1] == 1).sum())
            captures += int((batch[:, :-1, 2, -1] == 1).sum())
            if step % 10 == 0 or step in (start+1, args.steps):
                print(step, 'seconds', round(monotonic()-now, 1), 'tags', tags, 'both tagged', captures,
                      'mean reward', batch[:, :-1, :, -2].mean((0, 1)).tolist(), flush=True)
            if step % 50 == 0 or step in (start+1, args.steps):
                models = export()
                # The seeker export ends before the coin and teammate channels.
                fc = policies['seeker'][0].fc
                seeker_inputs = memory_start + MEMORY_COUNT + OPPONENT_COUNT
                models['seeker'][-2]['weight'] = fc.weight.detach()[:, :seeker_inputs].flatten().tolist()
                if args.no_history:
                    for role, layers in models.items():
                        layer = layers[-2]
                        weight = torch.tensor(layer['weight']).reshape(len(layer['bias']), -1)
                        weight[:, memory_start:memory_start+MEMORY_COUNT] = 0.
                        layer['weight'] = weight.flatten().tolist()
                data = dict(step=step, control=CONTROL, observation=observation, globalTracking=not args.local_only, history=not args.no_history, seed=args.seed, a2c=args.a2c, std=std, models=models)
                (args.out/f'policy-{step}.json').write_text(json.dumps(data,separators=(',',':')))
                torch.save(dict(step=step, control=CONTROL, observation=observation, globalTracking=not args.local_only, history=not args.no_history, **{r:[m.state_dict() for m in policies[r]] for r in ROLES}),
                           args.out/'next.pt')
                (args.out/'next.pt').replace(args.out/'resume.pt')
    finally:
        for w in workers:
            w.stdin.close()
            w.wait()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--steps', type=int, default=400)
    parser.add_argument('--seed', type=int, default=7319)
    parser.add_argument('--workers', type=int, default=4)
    parser.add_argument('--envs', type=int, default=6)
    parser.add_argument('--a2c', type=int, default=0, help='Use synchronous A2C through this update, then switch to PPO')
    parser.add_argument('--local-only', action='store_true', help='Train the legacy ray-only comparison')
    parser.add_argument('--rays', action='store_true', help='Use the legacy ray encoder with global tracking')
    parser.add_argument('--no-history', action='store_true')
    parser.add_argument('--coin-progress', type=float, default=0.)
    parser.add_argument('--recovery', type=float, default=0., help='Regularize prolonged braking or driving straight into obstacles at low speed')
    parser.add_argument('--climb', type=float, default=0., help='Reward new heights toward an elevated coin during training')
    parser.add_argument('--practice', type=float, default=0., help='Chance of restarting from a previous stall when available')
    parser.add_argument('--stall-cost', type=float, default=0., help='Cost per second of little net movement over the prior second')
    parser.add_argument('--idle-cost', type=float, default=0., help='Seeker cost per stationary second, tapering to zero at 60% speed')
    parser.add_argument('--smooth', type=float, default=0., help='Penalty on steering changes and control saturation')
    parser.add_argument('--explore', type=float, help='Restart the exploration schedule at this standard deviation')
    parser.add_argument('--resume', type=Path)
    parser.add_argument('--out', type=Path, required=True)
    train(parser.parse_args())
