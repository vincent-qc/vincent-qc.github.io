import { Color } from 'three'
import { random } from '../../lib/util/random.mjs'
import {
  addWinterRock,
  borderColumns,
  stitchBorder,
  stitchEdge,
} from '../../lib/visualization/foundation.js'

// Keep the rock and the two lower rows of facets fixed between runs.
// Only the height of the ice crest changes with the snow and lakes.
export function addIceBase(scene, clockwiseTurns = 0) {
  addWinterRock(scene)
  // Express the fixed border in course coordinates before joining the snow.
  const turns = ((clockwiseTurns % 4) + 4) % 4
  const border = borderColumns().map(column => column.slice(0, 4).map(([x, y, z]) => {
    for (let i = 0; i < turns; i++) [x, z] = [z, -x]
    return [x, y, z]
  }))
  const count = border.length / 4
  const ice = ['#789ec1', '#91bede', '#a6d3ef'].map(tint => new Color(tint))

  return function joinIce(axis, sign, edge, triangle) {
    // The shared border runs front, right, back, left. The snow samples
    // run from negative to positive on both axes.
    const side = axis ? (sign > 0 ? 0 : 2) : (sign > 0 ? 1 : 3)
    if (side === 1 || side === 2) edge.reverse()
    const worldSide = (side + 4 - turns) % 4
    const columns = []
    const sample = i => edge[i]
    const snow = (a, b, c) => triangle(a, b, c, '#f7fbff')
    let previous
    for (let j = 0; j <= count; j++) {
      const column = border[(worldSide * count + j) % border.length]
      const i = Math.round(j * (edge.length - 1) / count)
      const crest = column.at(-1)
      crest[1] = edge[i][1] - 0.2
      if (j) stitchEdge(columns[j - 1].at(-1), crest, previous, i, sample, snow)
      columns.push(column)
      previous = i
    }
    // Slight, stable tint differences keep tall faces legible in shadow.
    const rand = random(873 + worldSide)
    const color = new Color()
    stitchBorder(columns, false, (a, b, c, row) => {
      triangle(a, b, c, color.copy(ice[row]).multiplyScalar(0.84 + 0.32 * rand()))
    })
  }
}
