# Base-building experiment

[Example enclosure](http://127.0.0.1:5188/?build=700000) · [Scattered start](http://127.0.0.1:5188/?build=700000&scatter)

Two blue hiders share a PPO policy with self-attention over five hedge tokens. No stairs are spawned. The hedges are 0.8 units thick and 1.8 units tall. Each starts with a randomized length, position and yaw. Ring starts place five loose hedges around the team. Scattered starts sample positions and orientations independently with rejection for overlap, starting clearance and arena bounds. Lengths in both demo modes range from 3.9 to 7.4 units.

Every two seconds each hider selects a piece and one of four inward pull distances (0, 1.5, 3, 4.5 units), or waits. A shared feedback controller approaches the piece, grabs it, pulls toward the team center, and locks if in reach. The nearer dragon handles conflicting requests. These are high-level actions. The choice of center, motor skills, locking, evasion and seeker behavior are programmed. This experiment does not establish that primitive movement or a general fort-building strategy emerged independently.

The hiders have ten seconds to build. For thirty seconds a scripted seeker follows a shortest ground route through unlocked pieces and patrols when cut off. Hiders flee if seen. The search runs at triple speed in the viewer. Visibility and reachability differ because a sightline can pass through a gap smaller than a dragon.

## Training

The reverse curriculum starts with a loose panel and gradually introduces displacement, two open sections, a randomized ring, then scattered pieces. Each level advances on a success threshold after at least five updates or a cap of seventeen updates. A quarter of arenas rehearse previous tasks after the first level. Shaping rewards changes in the shortest ground route and whether both hiders are cut off. A flood fill treats only locked hedge cores and the building as solid, with clearance for the seeker. The training grid spacing is 0.5 and evaluation uses 0.2. The auxiliary reward decreases to zero for the end of training. The terminal reward is the fraction of hider time unseen.

The run used one training seed, 132 updates × 96 worlds × 400 arena steps, or 5,068,800 steps at 10 Hz. Each episode includes five joint construction decisions. Validation compared seven snapshots on seeds 600000–600031, favoring newly enclosed layouts and time hidden. Update 40 (1,536,000 arena steps) was selected while shaping was active. The final snapshot performed worse on the ring task.

## Test results

128 maps per start type, seeds 700000–700127. A new enclosure requires a route to at least one hider at the start even treating all hedges as solid, and no route to either hider through the locked barriers at release. This is a geometric approximation at release, not a guarantee of lasting concealment. Random choices use the same controller and choose among unlocked pieces and the four pull distances. Idle uses the wait action throughout preparation.

| Start | Controller | Newly enclosed | Mean time hidden |
| --- | --- | ---: | ---: |
| Ring | Selected policy | 90/128 | 59.4% |
| Ring | Random | 20/128 | 36.7% |
| Ring | Wait | 0/128 | 50.1% |
| Scattered | Selected policy | 1/128 | 34.6% |
| Scattered | Random | 1/128 | 38.6% |
| Scattered | Wait | 0/128 | 48.6% |

The learned choices helped with ring starts. Scattered layouts remain unsolved. The current radial pull options cannot transport a piece around the center to fill a missing side.

## Reproduction

Use the existing little-worlds Node dependencies, Python with PyTorch and NumPy, and Node 22. Run in this directory. Training writes ignored snapshots. Selection replaces builder.json. The viewer only needs the selected JSON.

```sh
python train.py
python choose.py
for model in builder random idle; do
  node evaluate.mjs "$model" 128 700000 56
done
node --test arena.test.mjs
sh ../../little-worlds/serve.sh
```
