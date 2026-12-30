import * as T from 'three'
import { random } from '../../lib/util/random.mjs'
import { waterLevel } from '../../lib/sim/terrain.mjs'
import { landHeight, lawnY, lagoonShore as shoreline } from '../sim/banks.mjs'

export function palaceLagoon({ x, z, halfWidth, front, back }, vertices, faces, bottom, bankLine) {
  // Continue the world-space lawn right up to the irregular lip.
  const outer = [
    [-halfWidth, front],
    [halfWidth, front],
    [halfWidth, back],
    [-halfWidth, back],
  ]
  const path = (points) => points.map(([u, v]) => new T.Vector2(u, v))
  const top = ([u, v]) => [x + u, lawnY, z + v]
  const points = [...outer, ...shoreline].map(top)
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(path(outer), [path(shoreline)]))
    vertices.push(...points[a], ...points[c], ...points[b])

  const center = (front + back) / 2
  // The bay mesh spans the island. Cut through to its moving surface and shelf.
  const level = waterLevel - landHeight
  const rand = random(613)
  const section = ([u, v], i) => [
    top([u, v]),
    [
      x + 0.974 * u,
      bankLine?.(lawnY, level, (rand() - 0.5) * 0.28) ?? (lawnY - 0.18 - 0.04 * (i % 3)),
      z + center + (v - center) * 0.95,
    ],
    [x + 0.9 * u, bottom, z + center + (v - center) * 0.84],
  ]
  const banks = shoreline.map(section)
  for (const [i, [a, b, c]] of banks.entries()) {
    const [d, e, f] = banks[(i + 1) % banks.length]
    faces.push(
      [a, d, b, '#8fb957'],
      [b, d, e, '#94be57'],
      [b, e, c, '#a9a199'],
      [c, e, f, '#928c87'],
    )
  }
}
