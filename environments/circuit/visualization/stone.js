import { Group } from 'three'
import { boardWidth } from '../../lib/sim/grid.mjs'
import { waterLevel } from '../../lib/sim/terrain.mjs'
import { random } from '../../lib/util/random.mjs'
import { addRock, borderColumns, stitchBorder, stitchEdge } from '../../lib/visualization/foundation.js'
import { landHeight } from '../sim/banks.mjs'
import { cliffLayers, edgePoint, halfBank, headlandReach } from './coast.mjs'

// Use the shared rock and broad folds, but let the lawn run all the way
// to the drop. The cap and cliff faces join the existing course meshes.
export function addStoneBase(scene, { rim, shore }) {
  const border = borderColumns()
  const n = rim.length / 4
  const sectionsPerSide = border.length / 4
  // Circuit faces the other way. Walk its rim backwards from the same
  // corner as Campus, keeping only dry land between the two bay banks.
  const sample = i => rim[(n + rim.length - i % rim.length) % rim.length]
  const bank = point => rim.length + n - rim.indexOf(point)
  const start = bank(shore[0])
  const end = bank(shore.at(-1)) + rim.length
  const first = Math.round(start * sectionsPerSide / n)
  const last = Math.round(end * sectionsPerSide / n)
  const columns = [], cap = [], faces = []
  const grass = (a, b, c) => cap.push(...a, ...b, ...c)
  const rand = random(731)
  // Use the original coast's clipped corners above the shared rock.
  // Only the outer lip undulates. The road and the water stay level.
  const shape = random(728)
  const outline = border.map((_, k) => ({
    reach: headlandReach(k % sectionsPerSide === 0, shape),
    rise: (shape() - 0.5) * 0.38,
  }))
  let previous
  for (let k = first; k <= last; k++) {
    const i = k === first ? start : k === last ? end : Math.round(k * n / sectionsPerSide)
    const index = k % border.length
    const [root, tip, fold] = border[index].slice(0, 3)
      .map(([x, y, z]) => [-x, y - landHeight, -z])
    const { reach, rise } = outline[index]
    const lip = edgePoint(sample(i), reach)
    if (k === first || k === last) {
      for (const p of [root, tip, fold, lip]) p[2] = sample(i)[2]
    } else {
      lip[1] += rise
    }
    if (columns.length) stitchEdge(columns.at(-1).at(-1), lip, previous, i, sample, grass)
    columns.push([root, tip, fold, lip])
    previous = i
  }

  const floor = sample(start - 2)[1]
  function triangle(a, b, c, layer) {
    // Carry the lawn texture down to the shared fold in one panel.
    if (layer === 2) {
      grass(a, b, c)
      return
    }
    const palette = cliffLayers[layer]
    faces.push([a, b, c, palette[Math.floor(rand() * palette.length)]])
  }
  // Join each headland to the existing lip, turf and submerged toe.
  function close(column, i, step) {
    const [root, tip, fold, lip] = column
    root[1] = floor
    function face(a, b, c, layer) {
      if (step < 0) triangle(a, b, c, layer)
      else triangle(c, b, a, layer)
    }
    // Match the bay's halfway line at both ends of the waterfall.
    const bankTurf = sample(i + step).slice()
    bankTurf[1] = fold[1] = halfBank(lip[1], waterLevel - landHeight)
    face(root, tip, fold, 1)
    face(root, fold, bankTurf, 1)
    face(root, bankTurf, sample(i + 2 * step), 1)
    face(fold, lip, sample(i), 2)
    face(fold, sample(i), bankTurf, 2)
  }
  close(columns[0], start, -1)
  close(columns.at(-1), end, 1)
  const front = columns[0][0], back = columns.at(-1)[0]
  triangle(front, sample(start - 2), back, 0)
  triangle(back, sample(start - 2), sample(end + 2), 0)
  stitchBorder(columns, false, triangle)

  // Cancel the course rotation for the asymmetric rock. Trim only the
  // hidden upper ring behind the falling water, in foundation coordinates.
  const base = new Group()
  base.rotation.y = -Math.PI
  scene.add(base)
  const margin = boardWidth / 10
  const low = -sample(end)[2] - margin
  const high = -sample(start)[2] + margin
  const ceiling = (x, z) =>
    x <= -front[0] + 1e-5 && z >= low && z <= high ? floor + landHeight : Infinity
  addRock(base, '#77717a', '#403e4a', ceiling)
  return { cap, faces, bankLine: halfBank }
}
