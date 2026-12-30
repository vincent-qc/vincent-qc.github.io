import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { layouts } from '../../environments/campus/sim/layout.mjs'
import { buildGraph, installGraph } from '../../environments/campus/sim/routing.mjs'

const directory = new URL('../generated/campus-routes/', import.meta.url)
mkdirSync(directory, { recursive: true })
for (const variant of layouts.keys()) {
  const graph = buildGraph(variant)
  const json = JSON.stringify({
    variant,
    points: graph.nodes.map(({ x, y, z, room }) => [x, y, z, room]),
    lattice: graph.lattice,
    links: graph.edges.map((neighbors, i) =>
      neighbors.filter(edge => edge.id > i).map(({ id, cost }) => [id, cost]),
    ),
  })
  // A change to the simulator must not silently alter pathfinding on the site.
  assert.deepStrictEqual(installGraph(JSON.parse(json)), graph)
  writeFileSync(new URL(`layout-${variant}.json`, directory), json)
}
