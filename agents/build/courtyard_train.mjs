import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { duel, initial } from './courtyard.mjs'

const quad = isMainThread ? process.argv.includes('--quad') : workerData.quad
function episode({ seed, weights, stage }) {
  const g = duel(seed, weights, stage, true, quad)
  while (!g.done && (stage !== 0 || g.t < g.prep)) g.step()
  const grad = g.logs.map((events, i) =>
    weights[i].map((_, k) => events.reduce((s, e) => s + e.grad[k], 0)),
  )
  return { grad, reward: g.rewards(), ...g.score }
}

if (!isMainThread) parentPort.on('message', (batch) => parentPort.postMessage(batch.map(episode)))
else {
  const path = quad ? 'league-runs/quad-tactics' : 'league-runs/courtyard-15'
  mkdirSync(path, { recursive: true })
  const workers = Array.from(
    { length: 6 },
    () => new Worker(new URL(import.meta.url), { workerData: { quad } }),
  )
  const resume = process.argv.includes('--adapt')
  const start = quad
    ? JSON.parse(readFileSync(new URL('./courtyard.json', import.meta.url)))
    : resume
      ? JSON.parse(readFileSync(new URL('./courtyard-pretrain.json', import.meta.url)))
      : null
  if (quad) start.courtyard[0].push(0, -1, 0.2, 0, -1, -0.4)
  const weights = start?.courtyard ?? initial(),
    m = weights.map((x) => x.map(() => 0)),
    v = weights.map((x) => x.map(() => 0)),
    history = [structuredClone(weights)]
  const batch = 48
  const mean = (x) => x.reduce((s, y) => s + y, 0) / x.length
  try {
    for (let iter = 0; iter < (resume ? 20 : 80); iter++) {
      const stage = quad
        ? iter < 16
          ? 0
          : iter < 30
            ? 2
            : 3
        : resume
          ? 3
          : iter < 10
            ? 0
            : iter < 25
              ? 1
              : iter < 40
                ? 2
                : 3
      const games = Array.from({ length: batch }, (_, i) => {
        const pair = weights.slice()
        // Every fourth game faces an older opponent. Train only the live side.
        const frozen = stage === 3 && i % 4 === 0 ? (i / 4) % 2 : -1
        if (frozen >= 0) pair[frozen] = history[(iter + i) % history.length][frozen]
        return { seed: (quad ? 470000 : 120000) + iter * batch + i, stage, weights: pair, frozen }
      })
      const rows = (
        await Promise.all(
          workers.map(
            (w, i) =>
              new Promise((resolve, reject) => {
                w.once('error', reject)
                w.once('message', (r) => {
                  w.off('error', reject)
                  resolve(r)
                })
                w.postMessage(games.slice(i * 8, i * 8 + 8))
              }),
          ),
        )
      ).flat()
      for (let team = 0; team < 2; team++) {
        if ((stage < 2 && team === 1) || (stage === 2 && team === 0)) continue
        const active = rows.filter((_, i) => games[i].frozen !== team)
        const baseline = mean(active.map((r) => r.reward[team]))
        // Episodic shared-team policy gradient with a batch baseline and Adam.
        weights[team].forEach((x, j) => {
          const g = mean(active.map((r) => r.grad[team][j] * (r.reward[team] - baseline)))
          m[team][j] = 0.9 * m[team][j] + 0.1 * g
          v[team][j] = 0.99 * v[team][j] + 0.01 * g * g
          weights[team][j] = Math.max(
            -5,
            Math.min(
              5,
              x +
                ((quad ? 0.052 : resume ? 0.035 : 0.105) * m[team][j]) / (Math.sqrt(v[team][j]) + 1e-6),
            ),
          )
        })
      }
      if ((iter + 1) % 5 === 0) {
        history.push(structuredClone(weights))
        const episodes = (start?.episodes ?? 0) + (iter + 1) * batch
        console.log(
          episodes,
          stage,
          ...['carries', 'coordinated', 'fit', 'closed', 'found', 'breach', 'hidden'].map(
            (k) => k + '=' + mean(rows.map((r) => r[k])).toFixed(3),
          ),
        )
        writeFileSync(
          path + '/' + episodes + '.json',
          JSON.stringify({ courtyard: weights, episodes, randomQuad: quad }),
        )
      }
    }
  } finally {
    for (const w of workers) await w.terminate()
  }
}
