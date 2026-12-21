import index from './index.json' with { type: 'json' }
const sigmoid = (x) => 1 / (1 + Math.exp(-x))
export function actor(bytes) {
  const data = new Float32Array(bytes)
  if (data.length !== 817839) throw Error('Unexpected Full checkpoint size')
  const w = Object.fromEntries(
    Object.entries(index).map(([name, [start, n]]) => [name, data.subarray(start, start + n)]),
  )
  function normalize(x, name) {
    const mean = w[name + '/mean'],
      std = w[name + '/std']
    return x.map((v, i) =>
      Math.min(5, Math.max(-5, (v - mean[i % mean.length]) / std[i % mean.length])),
    )
  }
  function dense(name, x, relu = false) {
    const m = w[name + '/kernel'],
      y = w[name + '/bias'].slice()
    for (let i = 0, k = 0; i < y.length; i++) {
      let sum = y[i]
      for (let j = 0; j < x.length; j++) sum += x[j] * m[k++]
      y[i] = relu ? Math.max(0, sum) : sum
    }
    return y
  }
  function norm(name, x) {
    let mean = 0,
      v = 0
    for (const z of x) mean += z / x.length
    for (const z of x) v += (z - mean) ** 2
    const s = 1 / Math.sqrt(v / x.length + 1e-12),
      g = w[name + '/gamma'],
      b = w[name + '/beta']
    return x.map((z, i) => (z - mean) * s * g[i] + b[i])
  }
  return function predict({ own, rays, entities }, state) {
    const main = normalize(own, 'self_obs'),
      lidar = normalize(rays, 'lidar')
    for (let i = 0; i < 30; i++)
      for (let j = 0; j < 9; j++) {
        let sum = w['conv1d/bias'][j]
        for (let k = 0; k < 3; k++) sum += lidar[(i + 29 + k) % 30] * w['conv1d/kernel'][9 * k + j]
        main.push(Math.max(0, sum))
      }
    const ego = dense('dense6-3', main, true)
    // Omit invisible keys and queries. Only visible tokens contribute to pooling.
    const tokens = entities.map(([kind, row]) =>
      dense(
        'dense6-' + kind,
        Float32Array.from([
          ...main,
          ...normalize(row, ['agent_qpos_qvel', 'box_obs', 'ramp_obs'][kind]),
        ]),
        true,
      ),
    )
    tokens.push(ego)
    const inputs = tokens.map((t) => norm('pre_sa_layer_norm', t))
    const qk = inputs.map((t) => dense('qk_embed', t)),
      values = inputs.map((t) => dense('v_embed', t))
    const pool = new Float32Array(128)
    tokens.forEach((t, i) => {
      const attention = new Float32Array(128)
      for (let h = 0; h < 128; h += 32) {
        const logits = qk.map((k) => {
          let dot = 0
          for (let j = h; j < h + 32; j++) dot += qk[i][2 * j] * k[2 * j + 1]
          return dot / Math.sqrt(32)
        })
        const max = Math.max(...logits),
          exp = logits.map((v) => Math.exp(v - max)),
          sum = exp.reduce((a, b) => a + b)
        values.forEach((v, k) => {
          for (let j = h; j < h + 32; j++) attention[j] += (v[j] * exp[k]) / sum
        })
      }
      const residual = dense('mlp1', attention)
      const out = norm(
        'post_a_layernorm',
        t.map((z, j) => z + residual[j]),
      )
      for (let j = 0; j < 128; j++) pool[j] += out[j] / (tokens.length + 1e-5)
    })
    const features = norm('layernorm11', new Float32Array([...ego, ...pool]))
    const y = norm('layernorm13', dense('dense12-0', features, true))
    const gates = dense('basic_lstm_cell', new Float32Array([...y, ...state.h]))
    for (let i = 0; i < 256; i++) {
      state.c[i] =
        sigmoid(gates[i + 512] + 1) * state.c[i] + sigmoid(gates[i]) * Math.tanh(gates[i + 256])
      state.h[i] = sigmoid(gates[i + 768]) * Math.tanh(state.c[i])
    }
    const z = norm('layernorm15', state.h)
    state.features=z
    return ['movement', 'pull', 'glueall'].flatMap((k) => Array.from(dense('action_' + k, z)))
  }
}
export const memory = () => ({ h: new Float32Array(256), c: new Float32Array(256) })
