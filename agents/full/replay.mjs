import { create } from '../../little-worlds/fort.mjs'

// Leave breathing room between decisions while the worker streams the round.
const seconds = 0.135
export function player() {
  const worker = new Worker('full-worker.js')
  let id = 0
  function round(seed) {
    const current = ++id
    const view = { ...create(), pieces: [], stones: [], ramps: [] }
    const frames = []
    let bodies, error
    worker.onerror = () => {
      error = 'Could not load simulation worker'
    }
    worker.onmessage = ({ data }) => {
      if (data.id !== current) return
      if (data.error) error = data.error
      else if (data.w) {
        Object.assign(view, data.w)
        bodies = [...view.actors, ...view.pieces, ...view.ramps]
        frames.push({
          pose: bodies.map((p) => [p.x, p.z, p.y ?? 0, p.yaw ?? p.heading, 0, false, null]),
        })
      } else frames.push(data)
    }
    worker.postMessage({ seed, id: current })
    return {
      view,
      duration: 240 * seconds + 3,
      get available() {
        return frames.length === 241 ? Infinity : Math.max(0, (frames.length - 1) * seconds)
      },
      sample(time) {
        if (error) return error
        if (frames.length < 2) return 'Loading OpenAI Full…'
        const t = Math.min(240, time / seconds, frames.length - 1),
          i = Math.floor(t),
          mix = t - i
        const a = frames[i],
          b = frames[Math.min(i + 1, frames.length - 1)]
        bodies.forEach((p, j) => {
          const f = a.pose[j],
            g = b.pose[j]
          const lerp = (k) => f[k] + mix * (g[k] - f[k])
          p.x = lerp(0)
          p.z = lerp(1)
          p.y = lerp(2)
          if (j < 4) {
            p.heading = lerp(3)
            p.speed = i === 240 ? 0 : lerp(4) * 0.55
          } else p.yaw = lerp(3)
          p.held = f[5]
          p.lock = f[6]
        })
        if (i <= 96)
          return (
            'Preparing · ' +
            Math.ceil((96 - t) * seconds) +
            's · ' +
            view.pieces.filter((p) => p.lock).length +
            ' locked'
          )
        const pct = Math.round((100 * a.stats.hidden) / (i - 96))
        if (i === 240)
          return (
            (pct === 50 && a.stats.hidden === 72
              ? 'Draw'
              : a.stats.hidden > 72
                ? 'Hiders win'
                : 'Seekers win') +
            ' · ' +
            pct +
            '% hidden'
          )
        return (
          (a.stats.seen ? 'Spotted' : 'Hidden') +
          ' · ' +
          pct +
          '% hidden · ' +
          Math.ceil((240 - t) * seconds) +
          's'
        )
      },
    }
  }
  return { round, dispose: () => worker.terminate() }
}
