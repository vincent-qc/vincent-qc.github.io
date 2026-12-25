// Each token contains the current observation and the PREVIOUS route choice.
// Store the geometry of that choice because route indices change every decision.
export const windowSize = 16,
  tokenSize = 72
const dim = 64,
  heads = 4,
  depth = dim / heads
const actionFields = [0, 1, 2, 3, 4, 7, 9, 11]

export function sequence(p, data, count, width, extent, level) {
  const token = new Float32Array(tokenSize)
  for (let j = 0; j < count; j++)
    for (let k = 0; k < width; k++) token[k] += data[j * width + k] / count
  const sin = Math.sin(p.heading),
    cos = Math.cos(p.heading)
  token.set([p.x / extent, p.z / extent, sin, cos], width)
  // Only coordinates already acquired by this dragon's own sight rays.
  p.tracks.forEach((q, i) => {
    if (q)
      token.set(
        [(q.x - p.x) / extent, (q.z - p.z) / extent, (q.y - p.y) / level],
        width + 4 + 3 * i,
      )
  })
  if (p.previousRoute)
    token.set(p.previousRoute, tokenSize - actionFields.length)
  return [...(p.routeHistory ?? []), token]
}

export function rememberChoice(m, index, width) {
  m.player.routeHistory = m.tokens.slice(1 - windowSize)
  m.player.previousRoute = Float32Array.from(
    actionFields,
    (k) => m.data[index * width + k],
  )
}

function linear(layer, x) {
  const { weight, bias } = layer
  const y = new Float32Array(bias.length)
  for (let i = 0, k = 0; i < y.length; i++) {
    let s = bias[i]
    for (let j = 0; j < x.length; j += 4)
      s +=
        weight[k++] * x[j] +
        weight[k++] * x[j + 1] +
        weight[k++] * x[j + 2] +
        weight[k++] * x[j + 3]
    y[i] = s
  }
  return y
}

function normalize(x) {
  let mean = 0,
    variance = 0
  for (let i = 0; i < dim; i++) mean += x[i] / dim
  for (let i = 0; i < dim; i++) variance += (x[i] - mean) ** 2 / dim
  const y = new Float32Array(dim),
    scale = 1 / Math.sqrt(variance + 1e-5)
  for (let i = 0; i < dim; i++) y[i] = (x[i] - mean) * scale
  return y
}

function attend(qkv, i) {
  const output = new Float32Array(dim),
    weights = new Float64Array(i + 1)
  for (let h = 0; h < dim; h += depth) {
    let max = -Infinity,
      total = 0
    for (let j = 0; j <= i; j++) {
      let s = 0
      for (let k = h; k < h + depth; k++) s += qkv[i][k] * qkv[j][dim + k]
      weights[j] = s / Math.sqrt(depth)
      max = Math.max(max, weights[j])
    }
    for (let j = 0; j <= i; j++) {
      weights[j] = Math.exp(weights[j] - max)
      total += weights[j]
    }
    for (let j = 0; j <= i; j++) {
      const w = weights[j] / total
      for (let k = h; k < h + depth; k++) output[k] += w * qkv[j][2 * dim + k]
    }
  }
  return output
}

// Right-align the live tokens, skipping the masked prefix used in training.
// Only the latest output of the last block is needed to score the routes.
export function context(model, tokens) {
  const x = tokens.map((token, i) => {
    const v = linear(model.embed, token)
    const offset = (windowSize - tokens.length + i) * dim
    for (let k = 0; k < dim; k++) v[k] += model.position[offset + k]
    return v
  })
  for (const block of model.blocks) {
    const qkv = x.map((v) => linear(block.qkv, normalize(v)))
    const start = block === model.blocks.at(-1) ? x.length - 1 : 0
    for (let i = start; i < x.length; i++) {
      const a = linear(block.out, attend(qkv, i))
      for (let k = 0; k < dim; k++) x[i][k] += a[k]
      const f = linear(block.up, normalize(x[i]))
      for (let k = 0; k < dim; k++) f[k] = Math.tanh(f[k])
      const y = linear(block.down, f)
      for (let k = 0; k < dim; k++) x[i][k] += y[k]
    }
  }
  return linear(model.modulate, normalize(x.at(-1)))
}

// The exported weights are little-endian float32. Decode once per model.
function unpack(encoded) {
  if (typeof encoded !== 'string') return encoded
  const bytes = atob(encoded)
  const data = new Uint8Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) data[i] = bytes.charCodeAt(i)
  return new Float32Array(data.buffer)
}
export function prepare(model) {
  if (typeof model.position !== 'string') return
  model.position = unpack(model.position)
  for (const l of [
    model.embed,
    ...model.actor,
    model.modulate,
    ...model.blocks.flatMap(Object.values),
  ]) {
    l.weight = unpack(l.weight)
    l.bias = unpack(l.bias)
  }
}
