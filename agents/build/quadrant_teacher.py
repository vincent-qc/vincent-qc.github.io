"""Offline approximation of OpenAI's hide_and_seek_quadrant.npz actor.
Only read numeric arrays. Never deserialize the archived policy function.
"""
import numpy as np
import torch
import torch.nn.functional as F


class Teacher:
    def __init__(self, path):
        with np.load(path, allow_pickle=False) as archive:
            self.weights = {k: torch.as_tensor(archive[k]).float() for k in archive.files
                            if k.startswith(('policy/normalize_', 'policy/policy_net/', 'policy/policy_out/'))}

    def get(self, name):
        value, = [v for k, v in self.weights.items() if k.endswith('/'+name+':0')]
        return value

    def linear(self, x, name):
        return x @ self.get(name+'/kernel') + self.get(name+'/bias')

    def norm(self, x, name):
        m = {k.split('/')[-1]: v for k, v in self.weights.items()
             if k.startswith('policy/normalize_'+name+'/')}
        mean = m['mean:0']/m['debiasing_term:0']
        var = m['sq:0']/m['debiasing_term:0'] - mean.square()
        return ((x-mean)/var.clamp_min(.01).sqrt()).clamp(-5, 5)

    def actor(self, own, rays, entities, mask, state):
        conv = F.conv1d(F.pad(self.norm(rays, 'lidar')[:, None], (1, 1), mode='circular'),
                        self.get('conv1d/kernel').permute(2, 1, 0), self.get('conv1d/bias'))
        main = torch.cat((self.norm(own, 'self_obs'), conv.relu().transpose(1, 2).flatten(1)), -1)
        tokens = []
        for i, (name, item) in enumerate(zip(('agent_qpos_qvel', 'box_obs', 'ramp_obs'), entities)):
            pair = torch.cat((main[:, None].expand(-1, item.size(1), -1), self.norm(item, name)), -1)
            tokens.append(self.linear(pair, f'dense6-{i}').relu())
        ego = self.linear(main, 'dense6-3').relu()
        x = torch.cat([*tokens, ego[:, None]], 1)
        b, n, _ = x.shape
        q, k = self.linear(x, 'qk_embed').reshape(b, n, 4, 32, 2).transpose(1, 2).unbind(-1)
        v = self.linear(x, 'v_embed').reshape(b, n, 4, 32).transpose(1, 2)
        logits = (q @ k.transpose(-1, -2))/(32**.5)
        att = logits.masked_fill(~mask[:, None, None], -1e10).softmax(-1) @ v
        x = x + self.linear(att.transpose(1, 2).reshape_as(x), 'mlp1')
        pooled = (x*mask[..., None]).sum(1)/(mask.sum(1, keepdim=True)+1e-5)
        y = self.linear(torch.cat((ego, pooled), -1), 'dense11-0').relu()
        h, c = state
        i, j, f, o = self.linear(torch.cat((y, h), -1), 'basic_lstm_cell').chunk(4, -1)
        c = (f+1).sigmoid()*c + i.sigmoid()*j.tanh()
        h = o.sigmoid()*c.tanh()
        y = F.layer_norm(h, (256,), self.get('LayerNorm/gamma'), self.get('LayerNorm/beta'), 1e-12)
        move = self.linear(y, 'action_movement/dense').reshape(b, 3, 11)
        pull, glue = [self.linear(y, 'action_'+key+'/dense').argmax(-1).bool()
                      for key in ('pull', 'glueall')]
        return move.softmax(-1) @ torch.linspace(-1, 1, 11), pull, glue, (h, c)

    def step(self, x, tick):
        # Preparation only. Seekers are stationary and masked in this pilot.
        b = len(x)
        pos = 3 + 2.4*x[:, :2]
        obj = x[:, 21:117].reshape(b, 12, 8)
        centers = pos[:, None] + 2.4*obj[:, :, :2]
        if tick == 0:
            self.prev = pos, centers
            self.state = (torch.zeros(b, 256), torch.zeros(b, 256))
            self.angle = torch.atan2(-x[:, 1], -x[:, 0])
        vel, speed = (pos-self.prev[0])/.15, (centers-self.prev[1])/.15
        self.prev = pos, centers
        own = torch.zeros(b, 10)
        own[:, :2], own[:, 3], own[:, 4:6] = pos, self.angle+torch.pi/2, vel
        own[:, 8], own[:, 9] = 1, tick/50
        agents = torch.zeros(b, 3, 10)
        agents[:, 0] = own[torch.arange(b)^1]
        dist = obj[:, :, :2].norm(dim=-1)
        exists = obj[:, :, 4] > 0
        ramp = obj[:, :, 5] < 0
        idx = torch.cat([dist.masked_fill(~exists | (ramp != r), torch.inf).topk(n, largest=False).indices
                         for r, n in [(False, 2), (True, 1)]], 1)
        batch = torch.arange(b)[:, None]
        items = torch.zeros(b, 12, 12)
        items[:, :, :2], items[:, :, 5:7] = centers, speed
        items[:, :, 3], items[:, :, 4] = obj[:, :, 3], -obj[:, :, 2]
        items[:, :, 9:] = obj[:, :, 5:6].clamp_min(0)
        items = items[batch, idx]
        rays = x[:, 117:149:2]*24*.24
        t = torch.arange(30)*16/30
        rays = torch.lerp(rays[:, t.long()], rays[:, (t.long()+1)%16], t.frac())
        front = torch.stack((self.angle.cos(), self.angle.sin()), 1)
        delta = torch.cat((agents[:, :, :2], items[:, :, :2]), 1)-pos[:, None]
        mask = (F.cosine_similarity(delta, front[:, None], dim=-1) > .38268)
        mask[:, 1:3] = False
        mask[:, 3:] &= exists[batch, idx] & (ramp[batch, idx] == torch.tensor([False, False, True]))
        move, pull, glue, self.state = self.actor(own, rays, (agents, items[:, :2], items[:, 2:, :9]),
                                                  F.pad(mask, (0, 1), value=True), self.state)
        # Approximate turning with virtual heading. Only twist a held object.
        self.angle += move[:, 2]*.5
        move[:, 2] *= x[:, 9]
        legal = x[:, 16:21].bool()
        op = torch.zeros(b)
        op[~pull & legal[:, 2]] = 2
        op[pull & legal[:, 1]] = 1
        op[glue & legal[:, 3]] = 3
        op[pull & ~glue & legal[:, 4]] = 4
        return torch.cat((move, op[:, None]), 1)
