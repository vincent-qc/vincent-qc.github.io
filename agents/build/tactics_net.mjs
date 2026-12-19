// Same actor as selfplay.py. An instance belongs to one dragon for one round.
const dot = (a, b) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}
const sigmoid = (x) => 1 / (1 + Math.exp(-x))
const softmax = (x) => {
  const m = Math.max(...x),
    p = x.map((z) => Math.exp(z - m)),
    s = p.reduce((a, b) => a + b)
  return p.map((v) => v / s)
}
export function actor(weights) {
  let h = Array(64).fill(0)
  const layer = (key, x, bias = true) => {
    const b = weights[key + '.bias']
    return weights[key + '.weight'].map((w, i) => dot(w, x) + (bias ? b[i] : 0))
  }
  return (obs, entities, options) => {
    const tokens = entities.map((e) => layer('embed', e).map(Math.tanh))
    const query = layer('query', obs)
    const att = softmax(tokens.map((e) => dot(e, query) / 4))
    const context = query.map((_, i) => tokens.reduce((s, e, j) => s + e[i] * att[j], 0))
    const linear = (suffix, x) =>
      weights['gru.weight_' + suffix + '_l0'].map(
        (w, i) => dot(w, x) + weights['gru.bias_' + suffix + '_l0'][i],
      )
    const u = linear('ih', obs.concat(context)),
      v = linear('hh', h)
    h = h.map((old, i) => {
      const reset = sigmoid(u[i] + v[i]),
        keep = sigmoid(u[i + 64] + v[i + 64])
      return keep * old + (1 - keep) * Math.tanh(u[i + 128] + reset * v[i + 128])
    })
    const key = layer('key', h)
    return options.map((x) => dot(key, layer('option', x).map(Math.tanh)) / 4 + layer('bias', x)[0])
  }
}

const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export function teamBrain(w, home, settings, rand) {
  const logs = w.actors.map(() => [])
  const brains = w.actors.map((a) => actor(settings.models[a.id >> 1]))
  function choose(a, t, phase, options) {
    const entities = [...w.actors, ...w.pieces, ...w.stones, ...w.ramps].map((p) => [
      (p.x - a.x) / 20,
      (p.z - a.z) / 20,
      (p.y || 0) / 2,
      (p.width || 0) / 6,
      Math.sin(p.yaw ?? p.heading),
      Math.cos(p.yaw ?? p.heading),
      +(p.team === 'blue'),
      +(p.team === 'orange'),
      +!!p.fixed,
      +!!p.wedge,
      +!!p.lock,
      +!!p.found,
      +!!p.held,
      +(a === p),
    ])
    const obs = [
      a.x / 12,
      a.z / 12,
      a.y / 2,
      home.x / 12,
      home.z / 12,
      t / 500,
      +(phase === 0),
      +(phase === 1),
      +(phase === 2),
      a.id % 2,
      ...w.actors.map((p) => d(a, p) / 24),
      ...w.actors.slice(0, 2).map((b) => +!!b.found),
    ]
    const features = options.map((o) => o.features)
    const demo = options.reduce((i, o, k) => (o.guide > options[i].guide ? k : i), 0)
    const logits = brains[a.id](obs, entities, features)
    const probs = softmax(logits.map((v) => v / (settings.train ? 1 : 0.65)))
    let n = rand(),
      id = settings.demo ? demo : probs.findIndex((p) => (n -= p) <= 0)
    if (id < 0) id = probs.length - 1
    if (settings.train) logs[a.id].push([t, obs, entities, features, id, Math.log(probs[id]), demo])
    return options[id]
  }
  return { choose, logs }
}
