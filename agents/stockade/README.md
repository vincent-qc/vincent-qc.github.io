# Physical fort baseline

Run from the repository root with Node 22, Matter.js in little-worlds and the viewer dependencies in old.

```sh
node --test agents/stockade/game.test.mjs little-worlds/{fort,physics}.test.mjs agents/build/{courtyard,selfplay}.test.mjs
node agents/stockade/eval.mjs 80 1200000
sh little-worlds/serve.sh
```

[Watch a successful build](http://127.0.0.1:5188/?stockade=1200005), [a failed build](http://127.0.0.1:5188/?stockade=1200001) or [the easier distribution](http://127.0.0.1:5188/?stockade=1200005&sides). Each round advances the seed. Replay keeps it.

## What changed

The previous [Quad generator](../build/quad.mjs) offered stone corners and parallel rows. The [plan filter](../build/blueprint.mjs) retained at most twelve candidates close to its heuristic winner. On rerunning selfplay.json for seeds 970000–970079, every selected plan used two arena edges (type 2). Both hedges locked 31 times, one locked 20 times and neither locked 29 times. All 31 two-lock rounds were wins and the other 49 were losses. The filter and policy jointly produced that concentration. This test cannot attribute it to the network alone.

The earlier [direct controller](../build/direct_world.mjs) already had physical inputs. Each decision lasted half a second, enough for a 4.6 unit/s command to request 2.3 units of travel before the next correction. Endpoint proximity could improve while a passage remained open. The last two logged batches at 220720 and 220800 episodes reported zero closure even with relatively few sightings. Those batches alone say little about the average. The previous noBuild branch in courtyard.mjs also sent both agents toward a fixed center during preparation. That made it a weak test of alternatives to building.

[Baker et al.](https://openai.com/index/emergent-tool-use/) used sustained team visibility rewards, substantial training scale and competition across changing strategies. Their results motivate separate capability tests alongside game scores. [Bapst et al.](https://proceedings.mlr.press/v97/bapst19a.html) found benefits from structured representations and planning on physical construction tasks. Here the structure lives inside the controller. The simulator only accepts primitive actions.

## Rules and assumptions

- The default viewer scatters four unlocked hedges at random continuous positions and angles. Two span 7.6 units and two span 5.79. Both hiders start near the middle. Both seeker starts must have ground routes to both hiders with every loose hedge treated as solid. There are no interior stone walls or ramps.
- The centralized planner knows all geometry and spawn locations. It tries up to 16 joint assignments in separate physics simulations, scoring locks, ground closure and immediate visibility. It knows a rectangular design and varies center, yaw, assignment and order. This is a hand-designed teacher with access to the simulator. No neural weights are trained.
- Each builder issues world X/Z velocity, signed rotation and an optional grab, release or lock every 100 ms. Matter.js advances at 120 Hz. Grab uses the closest reachable piece. Lock requires a grip and fixes the current pose. Release skips alignment. The controller normally holds through lock. Setup ends after 15 seconds and releases unfinished grips.
- Seekers share a map of areas checked and patrol reachable locations without receiving hidden hider coordinates. They can push loose hedges by contact. They cannot defeat a sealed opaque fort. Hiders use full-state evasion during search. Sight is omnidirectional within 8.5 units. One unobstructed sample freezes a hider. At least one survivor wins after 12 seconds.

## Paired evaluation

Seeds 1200000–1200079. A fort requires four locks, ground closure from both seeker spawns at release and both hiders unseen throughout search. Closure alone counts loose physical obstacles and can be temporary. Hidden time is the mean fraction of search before capture per hider.

| Condition | Four locks | Ground closed | Fort | Hider wins | Hidden time |
| --- | ---: | ---: | ---: | ---: | ---: |
| Scattered, up to 16 trials | 43 | 53 | 43 | 48 | 69.9% |
| Scattered, first proposal | 18 | 22 | 18 | 22 | 41.3% |
| Scattered, evasion only | 0 | 0 | 0 | 3 | 28.0% |
| Scattered, hedges transparent during search | 43 | 53 | 0 | 1 | 14.1% |
| One hedge per side, up to 16 trials | 80 | 80 | 80 | 80 | 100% |

The easier distribution overstates reliability. The transparent condition changes what the patrol can observe as well as what it can see through. The old Quad used different capture rules, map geometry and search duration, so its win rate is not directly comparable.

## Next experiment

Record continuous actions and contact histories from the planner, including corrections after failed approaches. Train a shared recurrent policy on relative object poses, velocities, grip state, legal actions and teammate observations. Evaluate without simulator lookahead or goal poses on new scattered seeds. Measure grasp, transport, rotation, closure and visibility separately. Add a movable ramp and adaptive opponents once the policy can reliably close a fort. A policy trained on these demonstrations would be imitation-assisted. Testing spontaneous construction requires a separate run without the rectangular teacher.

## Recurrent imitation pilot with wider tip overlap

The table above predates this change. Stockade now allows 0.38 units of foliage past the collision body at each end, previously 0.18. The side inset remains 0.04. Other arenas keep their previous dimensions.

Run `python -u train.py` here with PyTorch and Node on PATH. The script writes to runs/overlap1. Use a fresh RUN directory for subsequent runs. Four Node workers generate 2,048 maps starting at seed 2000000. Every fourth map uses the easier one-per-side layout. The teacher tries up to eight plans and retains four-lock, ground-closed examples unseen at seeker spawn. This filter does not guarantee survival throughout search.

The shared 96-unit GRU receives physical state including relative hedge and teammate positions, velocities, grip and lock indicators and action availability. It gets no teacher goal or simulated lookahead. It predicts velocity, rotation and interaction at 10 Hz. Release is supported but has no positive examples from the current teacher. Training updates online during collection and continues for 20 shuffled epochs. Each sequence covers one builder's full preparation.

Every five epochs, the student controls both builders in the simulator on 24 scattered validation seeds starting at 3000000. The best checkpoint by full forts, then closure, then hidden time runs on 80 scattered test seeds starting at 4000000. Search uses the existing evasion and patrol controllers. Check runs/overlap1/train.log for results from the launched run. This stage excludes ramp play and adversarial fine-tuning.

## Shared plan and DAgger experiment

Run from this directory with the same dependencies. The commands regenerate the run files and browser weights.

```sh
mkdir -p runs/dagger1
sh collect.sh
python -u dagger.py
python export_student.py 0
sh ../../little-worlds/serve.sh
```

[Learned builders](http://127.0.0.1:5188/?stockade=4000008&student) use two feedforward networks. The ranker scores eight heuristic rectangle proposals using geometry and estimated costs. It trained on 192 scattered maps starting at 5100000 with eight teacher trials each. The motor learns movement and rotation gains plus idle, grab and lock from local goal errors. The job order, grip geometry, waypoint routing, action masks and movement directions are supplied. There is no teacher rollout at inference. The previous evasion and search controllers still run after preparation.

Round 0 uses 64 teacher maps. Each subsequent round adds 64 new maps labeled by the teacher at visited states. Teacher action probabilities are 0.6, 0.25, 0.1, 0 and 0. Training starts at seed 5200000. The 24 validation maps selected round 0 with 10 forts versus 9 for every later round. On seeds 4000000–4000079, round 0 completed 22 forts and round 5 completed 23. Both won 28 games. The exported round 0 policy reproduced 221 locks, 22 forts and 28 wins in Node. This comparison changes several things from the original GRU including the navigation features and action parameterization. It does not isolate the effect of the learned ranker.

## Patterned Quad

[Open the Quad](http://127.0.0.1:5188/?stockade=6000013&quad). Four distinct patterns are sampled without replacement. The five choices are an L-shaped stone corner, two parallel hedges, a wall with a perpendicular hedge, three hedges forming a U, and the reversed mixed corner. Each slot is mirrored across the central paths. A wedge occupies one quadrant. Horizontal hedges span 6.6–7.8 units and vertical hedges 5.29–6.29. The fixed toggle uses 7.2 and 5.79 respectively.

The planner considers every four-hedge subset of the four to seven available pieces. Run `node quad_eval.mjs` for seeds 6000000–6000079. The unchanged networks achieved 10 complete forts and 26 wins with variable lengths, and 8 forts and 29 wins with fixed lengths.

## Free placement PPO pilot

Run `python -Bu free.py` from this directory. Each of 128 updates uses 64 new variable-length patterned Quads and five PPO passes. Four Node workers execute both teams. The first 32 validation maps start at seed 7300000 and the 80 test maps start at 7400000. Checkpoints in runs/free1 are separate from the rectangle models. The existing viewer still uses the previous policy.

The centralized policy sees actors, pieces, stone walls and the ramp. Every five seconds it chooses distinct available hedges for the builders or lets them walk without one. Each target has a reference object (including stones and the map origin), continuous local offsets and yaw, and a grip side. The reference is a coordinate frame only. No join, layout template or placement snap is supplied. A frozen learned motor handles the physical interaction and any unfinished grip is dropped at the decision boundary. The previous evasion and patrol controllers handle search.

Reward combines hidden time, additional occluded rays from locked cover, ground closure dependent on locks and a small bonus for up to two displaced locks. The built metric requires at least one displaced lock and a reopened route when locked hedges are removed. Stone counts those builds where removing the fixed stone walls also reopens a route. Fort additionally requires both hiders to remain unseen. These metrics permit any number of hedges and differ from the previous four-lock test.
