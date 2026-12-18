# Base-building experiment

[Example enclosure](http://127.0.0.1:5188/?build=700000) · [Scattered start](http://127.0.0.1:5188/?build=700000&scatter)

Two blue hiders share a PPO policy with self-attention over five hedge tokens. No stairs are spawned. The hedges are 0.8 units thick and 1.8 units tall. Each starts with a randomized length, position and yaw. Ring starts place five loose hedges around the team. Scattered starts sample positions and orientations independently with rejection for overlap, starting clearance and arena bounds. Lengths in ring and scattered modes range from 3.9 to 7.4 units.

Every two seconds each hider selects a piece and one of four inward pull distances (0, 1.5, 3, 4.5 units), or waits. A shared feedback controller approaches the piece, grabs it, pulls toward the team center, and locks if in reach. The nearer dragon handles conflicting requests. These are high-level actions. The choice of center, motor skills, locking, evasion and seeker behavior are programmed. This experiment does not establish that primitive movement or a general fort-building strategy emerged independently.

The hiders have ten seconds to build. For thirty seconds a scripted seeker follows a shortest ground route through unlocked pieces and patrols when cut off. Hiders flee if seen. The search runs at triple speed in the viewer. Visibility and reachability differ because a sightline can pass through a gap smaller than a dragon.

## Training

The reverse curriculum starts with a loose panel and gradually introduces displacement, two open sections, a randomized ring, then scattered pieces. Each level advances on a success threshold after at least five updates or a cap of seventeen updates. A quarter of arenas rehearse previous tasks after the first level. Shaping rewards changes in the shortest ground route and whether both hiders are cut off. A flood fill treats only locked hedge cores and the building as solid, with clearance for the seeker. The training grid spacing is 0.5 and evaluation uses 0.2. The auxiliary reward decreases to zero for the end of training. The terminal reward is the fraction of hider time unseen.

The run used one training seed, 132 updates × 96 worlds × 400 arena steps, or 5,068,800 steps at 10 Hz. Each episode includes five joint construction decisions. Validation compared seven snapshots on seeds 600000–600031, favoring newly enclosed layouts and time hidden. Update 40 (1,536,000 arena steps) was selected while shaping was active. The final snapshot performed worse on the ring task.

## Original test results before the steering and reward changes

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

## Original training commands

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

## Mixed layouts

[Cycle through five layouts](http://127.0.0.1:5188/?build=880000&layout=mixed) or [watch a successful build near the hall](http://127.0.0.1:5188/?build=880005&layout=hall). Ring mode retains the original builder.json. All other starts use mixed.json. Rows use lengths of 3.4–5.6 units. Hall frontage, clusters and cross lanes use 3.6–7.8. Thickness stays at 0.8.

The scripted seeker scores 24 headings with penalties for abrupt turns, reversing and losing sight. On the original policy and seeds 700000–700063, turns over 120 degrees per search fell from 4.75 to 0.88 on rings and from 2.69 to 0.44 on scattered maps. The diagnostic ignores displacements under 0.025 units per tick.

Continuation starts from the original selected actor with a fresh critic and optimizer. Each batch uses 12 rings, 24 scattered maps, 12 each of rows, hall frontage, clusters and cross lanes, and 12 extra maps from one randomly drawn non-ring family. Training ran for 80 updates on 7,680 maps (3,072,000 arena steps). Shaping includes the change in the fraction of exposed sightlines from reachable samples on a circle around the hiders' starting center. Only locked walls and fixed obstacles block these rays. Shaping fades to zero for the last 12 updates.

Validation on 16 maps per non-ring family starting at seed 850000 selected update 80 by mean hidden fraction plus new closure rate minus exposure. On 48 separate maps per family starting at 880000 with identical seeker steering, new closures rose from 10 to 16 out of 240. Mean sampled exposure fell from 55.3% to 46.7%. Mean time hidden barely changed (41.45% to 41.68%). The new policy closed 4 scattered, 11 hall and 1 cross-lane map. Rows and clusters had zero new closures. Inward pulls alone leave many gaps out of reach.

Run from this directory with the checked-in builder.json to reproduce the continuation. The evaluation script replaces mixed.json.

```sh
python train.py --extend
python mixed_eval.py
node motion.mjs 64
```
