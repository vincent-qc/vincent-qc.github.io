// Local, normalized sensor readings. No racing line, speed target or teacher action.
const clamp = (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v))

export function sensors(obs, car, mirror = 1) {
  const h = obs.heading,
    sin = Math.sin(h),
    cos = Math.cos(h)
  const lateral = car.vz * Math.cos(car.a - h) - car.vx * Math.sin(car.a - h)
  const x = [
    obs.speed / 10,
    (mirror * lateral) / 5,
    mirror * obs.offset,
    mirror * sin * 2,
    cos,
    (mirror * obs.yaw) / 5,
    mirror * car.steer * 2,
    car.gas,
    car.brake,
    car.draft,
    clamp(obs.bridgeEntry / 10),
    clamp((obs.bridgeEntry + 10) / 10),
  ]
  for (const i of [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 22]) {
    const p = obs.road[i]
    x.push((mirror * (p.side * cos - p.forward * sin)) / (0.5 * i), mirror * Math.sin(p.angle))
  }
  const r = obs.opponents[0]
  if (r)
    x.push(
      1,
      clamp(r.gap / 5),
      mirror * r.side,
      clamp(r.closing / 6),
      Math.exp(-Math.abs(r.gap)),
      mirror * r.side * Math.exp(-Math.abs(r.gap) / 3),
    )
  else x.push(0, 0, 0, 0, 0, 0)
  // Localize the two rail ends and make the magnitude of a turn observable
  // independently of the direction of travel.
  for (const d of [-10, -4, 0, 2, 4, 7]) x.push(Math.max(0, 1 - Math.abs(obs.bridgeEntry - d) / 3))
  for (const i of [1, 4, 8, 12]) x.push(Math.abs(obs.road[i].angle))
  x.push(Math.abs(obs.offset), Math.abs(sin))
  // Last two commands actually sent to the kart, newest first.
  for (let i = 0; i < 2; i++) {
    const a = car.commands?.[i]
    if (a) x.push(mirror * a[0], a[1], a[2])
    else x.push(0, 0, 0)
  }
  return x
}

// The same two hidden layers and three linear outputs run in Node and the browser.
export function network(layers) {
  const net = layers.map(({ weight, bias }) => ({
    w: Float32Array.from(weight),
    b: Float32Array.from(bias),
    out: new Float64Array(bias.length),
  }))
  return (x) => {
    for (const { w, b, out } of net) {
      let at = 0
      for (let j = 0; j < b.length; j++) {
        let v = b[j]
        for (let k = 0; k < x.length; k++) v += w[at++] * x[k]
        out[j] = out.length === 3 ? v : Math.tanh(v)
      }
      x = out
    }
    return [x[0], x[1], x[2]]
  }
}
export function controls([steer, gas, brake], mirror = 1) {
  return [mirror * clamp(steer), clamp(gas, 0), clamp(brake, 0)]
}

export function remember(car, action) {
  car.commands = [action.slice(), car.commands?.[0]]
  return action
}

// Both drivers feed back the clipped action, once per decision.
export function neuralDriver(model) {
  const predict = network(model.layers)
  return (obs, car) => remember(car, controls(predict(sensors(obs, car))))
}

// Score only the first decision that crosses the line. Compare interpolated
// times even when both cross during the same six-tick action.
export function finishReward(time, rivalTime, alreadyFinished) {
  if (!time || alreadyFinished) return 0
  return 2 + (!rivalTime || time < rivalTime ? 5 : 0)
}
