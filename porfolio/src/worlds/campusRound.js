import { random } from '../../../environments/lib/util/random.mjs'
import { chooseLayout, layoutIndex } from '../../../environments/campus/sim/variant.mjs'

const maps = import.meta.glob('../../generated/campus-routes/layout-*.json', { import: 'default' })

export async function campusRound() {
  const seed = Math.floor(Math.random() * 2 ** 32)
  // Preview the same four draws as selfPlay, without consuming its RNG.
  const variant = layoutIndex(chooseLayout(random(seed)))
  try {
    const graph = await maps[`../../generated/campus-routes/layout-${variant}.json`]()
    if (graph.variant !== variant) throw new Error('Unexpected Campus layout')
    return { seed, graph }
  } catch (error) {
    // The simulator can still run if an asset goes missing during a deploy.
    console.warn('Building the Campus map locally after a failed download', error)
    return { seed }
  }
}
