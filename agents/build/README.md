# Base-building experiment

## The Quad

[Play the Quad](http://127.0.0.1:5188/?build=1211&layout=quad) uses stage 11. One random quadrant contains a movable 45-degree timber wedge alongside one full-length movable hedge. Neither team can lock it. Each other quadrant draws a stone corner, two parallel hedges, or stone with a short hedge. Quad hedges are 0.95 units thick. The generator enforces two to seven hedges and an open approach. A seeded coin flip adds a central fountain in half the layouts. The basin blocks travel and leaves sightlines open.

During the ten-second setup the blue dragons select hedge jobs. The last two seconds are for finishing carries and taking cover. The orange dragon has thirty seconds to spot both hiders. A single clear sighting within 8.5 units counts. A found dragon lies down and becomes a static solid body. The remaining dragon can still seek cover. Finding both ends the round early. The viewer shows the search at triple speed.

### Training

The hiders share an attention policy over padded, masked hedge observations. PPO starts from placement.json with reduced action-head scale. The seeker starts from a fresh network and chooses pursuit, one of four flanks, or ramp use every three simulated seconds. It has access to relative positions of unseen targets. Route planning, collision handling, grasping, close-range alignment, ramp handling and taking cover use programmed controllers. The learned actions select these skills. Ramp use is optional.

Hider rewards combine survival, capture penalties, ground path closure, connected endpoints and the change in sightline exposure from up to 48 reachable viewpoints around the home garden. Automatic alignment rejects poses that would displace another solid. Sampled exposure is an estimate and cannot guarantee every gap is sealed.

Run from this directory with Node, PyTorch, NumPy and the existing physics dependencies.

```sh
python quad_train.py
python select_quad.py
node quad_eval.mjs quad quad 1500000 192 plan
node quad_eval.mjs placement quad 1500000 192
node --test arena.test.mjs
```

The shipped weights and the measurements below predate the ramp-side hedge and optional fountain. Use revision e3ef9a0 to reproduce the original experiment. Training uses 160 updates of 96 rounds, beginning with seed 1210000. Selection compares snapshots every 20 updates against fixed opponents on 128 validation seeds from 1320000. It writes the selected pair to quad.json. Evaluation uses 192 disjoint seeds starting at 1450000. The original placement.json supplies the comparison hider or direct pursuit baseline when used as the seeker.

The selected pair uses builder update 160 and seeker update 20. The viewer compares four build plans from the builder (one greedy and three seeded samples). It scores each at release using ground closure, connected ends and sampled sightlines. It never simulates future pursuit during selection. This took about 33 ms per round in local Node testing.

On a fresh set of 192 maps starting at 1500000 against the same trained seeker, the original builder had 47.5% sampled exposure, 0.50 connected ends per map, 2 ground closures and 17 wins. The retrained builder with plan selection had 31.7% exposure, 0.73 connected ends, 8 ground closures and 4 wins. The seeker still dominates. The geometry improvements have not translated to more hider wins.

## Other building modes

[Cycle through five layouts](http://127.0.0.1:5188/?build=880000&layout=mixed)

Two blue hiders share a PPO policy with self-attention over five hedge tokens. No stairs are spawned. The hedges are 0.8 units thick and 1.8 units tall. Each starts with a randomized length, position and yaw. Ring starts place five loose hedges around the team. Scattered starts sample positions and orientations independently with rejection for overlap, starting clearance and arena bounds. The current demo scales proposed lengths by 0.85 before collision checks. Ranges are 3.315–6.29 in ring and scattered starts, 2.89–4.76 in rows and 3.06–6.63 elsewhere.

Every two seconds each hider can wait or select a hedge. For each hedge it can choose one of four inward pulls (0, 1.5, 3, 4.5 units) or either of two ranked placements. The controller defines four sides around the team's starting center, oriented along the two starting dragons. It ranks vacant sides by travel distance plus 1.5 times the required turn in radians. It reserves simultaneous goals and falls back to an inward pull if no side is available. The nearer dragon handles conflicting requests for the same piece.

A feedback controller approaches, grabs, translates and turns the piece with the existing physics commands. It chooses the shorter rotation modulo 180 degrees. Long carries can span two decision periods. During the second period the carrier finishes its current job and ignores fresh requests. The controller locks at the target or timeout if in reach. These are high-level actions. The choice of center, motor skills, locking, evasion and seeker behavior are programmed. This experiment does not establish that primitive movement or a general fort-building strategy emerged independently.

The hiders have ten seconds to build. For thirty seconds a scripted seeker follows a shortest ground route through unlocked pieces and patrols when cut off. Found hiders stay in place. The search runs at triple speed in the viewer. Visibility and reachability differ because a sightline can pass through a gap smaller than a dragon.

## Fixed sandstone walls

[Stone wall demo](http://127.0.0.1:5188/?build=960007&layout=lanes). Each stage from 5 through 10 adds two to four static walls, 3.2–5.8 units long and 0.95 thick. They are horizontal or vertical and separate from the five interactive hedges. Stone affects collision, sight, routing and placement checks. The existing actor still observes only five hedge tokens. It has not been retrained with stone. Measurements below predate stone walls and can be reproduced at 65827b9.

## Short-hedge placement

Run from this directory with the checked-in mixed.json. The evaluation script replaces placement.json, which the viewer uses for all six starts.

```sh
python train.py --place
python place_eval.py
node --test arena.test.mjs
```

Training copies the prior actor and initializes the two new action rows from the long and medium pulls, adding +3 and +1 to their logits to encourage early use. The critic and optimizer start fresh. Training uses the same layout mix as the mixed run below for 120 updates on seeds 910000–921519 (4,608,000 arena steps). The shaping weight begins at 2 and fades to zero over 40 updates. Every 20 updates, a candidate is saved. Selection uses 20 maps per non-ring family from seed 940000, scoring hidden fraction plus new closure rate minus sampled exposure. Ring results are reported separately. The fits diagnostic counts requested actions, including requests ignored during a longer carry.

Update 120 won validation. On 48 fresh seeds per non-ring family (960000–960047), both policies used identical shorter hedges. Compared with mixed.json, placement.json increased new closures from 16 to 43 out of 240, increased mean time hidden from 39.59% to 47.01% and reduced sampled exposure from 52.15% to 37.49%. New closures by family were 8 scattered, 5 rows, 11 hall, 2 clusters and 17 cross lanes. On the same 48 ring seeds the new policy closed 27 versus 23 with the original ring actor. The new policy requests ranked placements on 99% of non-ring decisions. This comparison measures the combined effect of the new controller and training. It does not isolate the effect of length.

[Cross-lane enclosure](http://127.0.0.1:5188/?build=960046&layout=lanes) · [Hall enclosure](http://127.0.0.1:5188/?build=960020&layout=hall)

## Original training before shortening hedges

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

## Mixed layouts before shortening hedges

The previous viewer used builder.json on rings and mixed.json elsewhere. The historical measurements below used the original hedge lengths. Use revision 8436764 to reproduce those runs.

The scripted seeker scores 24 headings with penalties for abrupt turns, reversing and losing sight. On the original policy and seeds 700000–700063, turns over 120 degrees per search fell from 4.75 to 0.88 on rings and from 2.69 to 0.44 on scattered maps. The diagnostic ignores displacements under 0.025 units per tick.

Continuation starts from the original selected actor with a fresh critic and optimizer. Each batch uses 12 rings, 24 scattered maps, 12 each of rows, hall frontage, clusters and cross lanes, and 12 extra maps from one randomly drawn non-ring family. Training ran for 80 updates on 7,680 maps (3,072,000 arena steps). Shaping includes the change in the fraction of exposed sightlines from reachable samples on a circle around the hiders' starting center. Only locked walls and fixed obstacles block these rays. Shaping fades to zero for the last 12 updates.

Validation on 16 maps per non-ring family starting at seed 850000 selected update 80 by mean hidden fraction plus new closure rate minus exposure. On 48 separate maps per family starting at 880000 with identical seeker steering, new closures rose from 10 to 16 out of 240. Mean sampled exposure fell from 55.3% to 46.7%. Mean time hidden barely changed (41.45% to 41.68%). The new policy closed 4 scattered, 11 hall and 1 cross-lane map. Rows and clusters had zero new closures. Inward pulls alone leave many gaps out of reach.

Run from this directory with the checked-in builder.json to reproduce the continuation. The evaluation script replaces mixed.json.

```sh
python train.py --extend
python mixed_eval.py
node motion.mjs 64
```
