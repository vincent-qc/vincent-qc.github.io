import * as T from 'three'
import { stillWater } from './waterfall.js'
import { lawnY, lagoonShore as shoreline } from './banks.mjs'

export function palaceLagoon(land, { x, z, halfWidth, front, back }, vertices, faces) {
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
  const section = ([u, v], i) => [
    top([u, v]),
    [x + 0.974 * u, lawnY - 0.18 - 0.04 * (i % 3), z + center + (v - center) * 0.95],
    [x + 0.9 * u, lawnY - 1.14, z + center + (v - center) * 0.84],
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

  const basin = new T.Group()
  basin.name = 'Palace Lagoon'
  basin.position.set(x, 0, z + center)
  stillWater(basin, 2 * halfWidth, back - front, lawnY - 0.73)
  land.add(basin)
}
