import { actor } from './actor.mjs'
import { game, end } from './game.mjs'
let predict
self.onmessage = async ({ data: { seed, id } }) => {
  try {
    predict ??= fetch('full.bin').then(async (r) => {
      if (!r.ok) throw Error('Missing Full weights')
      return actor(await r.arrayBuffer())
    })
    const { w, step } = game(seed, await predict)
    postMessage({ id, w })
    for (let t = 0; t < end; t++) {
      const stats = step()
      const pose = [...w.actors, ...w.pieces, ...w.ramps].map((p) => [
        p.x,
        p.z,
        p.y ?? 0,
        p.yaw ?? p.heading,
        p.speed ?? 0,
        !!p.held,
        p.lock,
      ])
      postMessage({ id, stats, pose })
    }
  } catch (error) {
    postMessage({ id, error: String(error) })
  }
}
