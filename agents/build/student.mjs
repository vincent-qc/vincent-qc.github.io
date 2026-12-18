// Create one instance per dragon per round. Feed native observations at 2 Hz.
export function student(fields, buffer) {
  const w = Object.fromEntries(Object.entries(fields).map(([name, [start, shape]]) =>
    [name, new Float32Array(buffer, start * 4, shape.reduce((x, y) => x * y))]))
  const state = new Float32Array(64)
  const sigmoid = x => 1 / (1 + Math.exp(-x))
  function linear(x, kernel, bias, n) {
    const y = new Float32Array(n)
    for (let i = 0, k = 0; i < n; i++) {
      let sum = bias?.[i] ?? 0
      for (let j = 0; j < x.length; j++) sum += x[j] * kernel[k++]
      y[i] = sum
    }
    return y
  }
  return obs => {
    if (obs.length !== 155) throw Error('Expected 155 hider features')
    const x = linear(obs.slice(149), w['extra.weight'], null, 149)
    for (let i = 0; i < 149; i++) x[i] = obs[i] + (i >= 16 && i < 21 ? 0 : x[i])
    const enc = linear(x, w['enc.0.weight'], w['enc.0.bias'], 64).map(Math.tanh)
    const a = linear(enc, w['gru.weight_ih_l0'], w['gru.bias_ih_l0'], 192)
    const b = linear(state, w['gru.weight_hh_l0'], w['gru.bias_hh_l0'], 192)
    for (let i = 0; i < 64; i++) {
      const reset = sigmoid(a[i] + b[i])
      const keep = sigmoid(a[i+64] + b[i+64])
      const next = Math.tanh(a[i+128] + reset * b[i+128])
      state[i] = keep * state[i] + (1 - keep) * next
    }
    const y = linear(state, w['head.weight'], w['head.bias'], 8)
    let op = 0, best = -Infinity
    for (let j = 0; j < 5; j++) {
      if (obs[16+j] && y[3+j] > best) {
        op = j
        best = y[3+j]
      }
    }
    return [Math.tanh(y[0]), Math.tanh(y[1]), Math.tanh(y[2]), op]
  }
}
