import { bins, sensors } from './game.mjs'
function dense(x, l, activate) {
  let k = 0
  return l.bias.map((b) => {
    let v = b
    for (let i = 0; i < x.length; i++) v += l.weight[k++] * x[i]
    return activate ? Math.tanh(v) : v
  })
}
// Conv1d(2,4,5,stride=4), followed by the actor's two dense layers.
export function actor(layers, x) {
  if (layers.length === 2) {
    const [hidden, out] = layers
    const count = hidden.weight.length / hidden.bias.length
    return dense(dense(x.subarray(0, count), hidden, true), out, false)
  }
  const [conv, hidden, out] = layers
  const features = []
  for (let c = 0; c < 4; c++)
    for (let j = 0; j <= bins - 5; j += 4) {
      let v = conv.bias[c]
      for (let k = 0; k < 5; k++)
        v +=
          x[j + k] * conv.weight[10 * c + k] +
          x[bins + j + k] * conv.weight[10 * c + 5 + k]
      features.push(Math.tanh(v))
    }
  const extra = hidden.weight.length / hidden.bias.length - features.length
  features.push(...x.subarray(2 * bins, 2 * bins + extra))
  return dense(dense(features, hidden, true), out, false)
}
export function sample(mean, rand, std) {
  const r = std * Math.sqrt(-2 * Math.log(1 - rand())),
    a = 2 * Math.PI * rand()
  return [mean[0] + r * Math.cos(a), mean[1] + r * Math.sin(a)]
}
export function action(net, x, rand, std) {
  return sample(actor(net, x), rand, std)
}

export function observation(policy, game, player) {
  return sensors(
    game,
    player,
    policy.globalTracking,
    policy.observation === 'campus-map-v1',
  )
}
