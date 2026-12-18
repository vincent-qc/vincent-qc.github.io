# Little Worlds

With the existing renderer dependencies in `old/node_modules`, run these from the repository root.

```sh
npm ci --prefix little-worlds
node --test little-worlds/*.test.mjs agents/game.test.mjs
sh little-worlds/serve.sh
```

Open [the physics preview](http://127.0.0.1:5188/?physics) and choose **Take control**. Reset places the blue dragon near one end of the hedge. WASD or the arrows move, E grabs or releases, Q and R turn the held piece, and L toggles the team lock. Unlocked objects can also be pushed by walking into them.

The preview and manual controls use `physics.mjs`. The fort replay and the existing trained policies retain their original simulation. To drive the new environment headlessly, create a fresh world, attach the simulation once and use the same inputs as the viewer.

```js
import {create} from './fort.mjs'
import {physics} from './physics.mjs'

const world = create()
const sim = physics(world)
const dragon = world.actors[0]
sim.step(1, {0: {x: -4, z: 0}})
sim.action(dragon, 'grab')
sim.step(0.5, {0: {x: 3, z: 0, turn: 1}})
sim.action(dragon, 'lock')
```

Time is in seconds. The engine advances in 1/120 second increments. Pieces expose local width and depth and a continuous yaw in radians. Use `local(piece, actor)` for oriented contact distances. Matter.js handles planar contacts. Stair traversal and gravity are separate height calculations. Pieces cannot tip over.

[Wall joins](http://127.0.0.1:5188/?physics=join) demonstrates a straight join and team lock. Releasing or locking a hedge within 0.36 units and 7.5 degrees of a valid join lines it up with its neighbor. Straight joins overlap by 0.15 units and corners or T-junctions by 0.11. The alignment leaves the two pieces independent. It never locks the neighbor or moves another body to make space.
