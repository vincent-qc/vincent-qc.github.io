# Base-building experiment

## The Quad

[Play the Quad](http://127.0.0.1:5188/?build=6&layout=quad) uses stage 11. One random quadrant contains a movable 45-degree timber wedge alongside one full-length movable hedge. Neither team can lock it. Each other quadrant draws a stone corner, two parallel hedges, or stone with a short hedge. Quad hedges are 0.95 units thick. The generator enforces two to seven hedges and an open approach. The 25 × 25 Quad has an open crossing without a fountain. Seekers spawn at the center, spaced along the east–west path.

### Quad 25 training

Run `python quad25_train.py` from this directory. The new run starts with fresh hiders and the seeker from `league-runs/partners/pair-600000.pt`. Each batch mixes 32 two-seeker and 48 three-seeker rounds. The preparation phase lasts 25 seconds and pursuit lasts 30 seconds. The territory reward, asymmetric vision and speed advantage carry over. The trainer saves and resumes from `league-runs/quad25/latest.pt`.

The first 100k episodes use hedge drills, increasing from one nearly aligned side to one displaced side at 20k, two at 40k and four at 70k. The seeker is frozen during those drills. Joint PPO starts at 100k on maps with straight stone walls. Ramps return at 250k and full randomized Quads at 400k. Preparation rewards for connecting endpoints and blocking ground routes fade to zero above the normal base reward by the final stage. Compare results within each stage because early drills start with some hedges already locked.

### Earlier viewer

During the fifteen-second setup the blue dragons choose seven two-second jobs, then spend one second taking cover. The orange dragon has thirty seconds to spot both hiders. A single clear sighting within 8.5 units and the forward 120° cone counts. A found dragon lies down and becomes a static solid body. The remaining dragon can still seek cover. Finding both ends the round early. The viewer plays both phases in real time.

### Directional pursuit and endpoint placement

The seeker samples 64 forward directions for torso hits. Walls occlude these rays. The seeker knows the obstacle layout and can patrol locked cover, but its observation and steering have no access to unseen dragon coordinates. It remembers the last sighting for four seconds. A learned mode chooses search behavior including left and right gaze offsets. Steering limits the turn rate independently of walking.

The CNN still selects a hedge and an opening. The geometry routine fits the proposal to nearby locked endpoints and tries angled bridges. The motor applies corrections at 4 Hz. Locks remain explicit actions. Joining two separate groups of cover earns credit alongside endpoint distance, ground-route closure and reachable sightline exposure. Ground closure tests whether a seeker can walk in. A narrow crack can still admit a sightline.

Run from `agents/build` in this order.

```sh
python precision.py
python vision_train.py --precision
python duel_select.py
python scan_parity.py duel
```

The motor imitates 1,885 successful trajectories and refines with PPO on corners, bridges, extensions and mixed orientations. Each stage requires 55%, 45%, 55% and 30% respectively below 0.32 combined pose error on 144 validation exercises. The planner then needs 60%, 40% and 10% completion across four batches on near-aligned, displaced and paired repairs. Completion requires every hedge locked, a projected gap under 0.5 and both hiders inaccessible by ground. The final 32 batches train both teams together. Four checkpoints compete on 48 layouts starting at 5700000. Selection uses eight plans and picked batch 24. The first 192-map check showed more joins but wider gaps. The deployed planner therefore puts more weight on gap width and exposure and tries eight CNN plans plus four from the previous companion.

On fresh seeds 5900000–5900191 with the same directional seeker, the new configuration blocked both ground routes 53 times versus 50 with the old eight-plan configuration. Mean widest projected gap fell from 3.92 to 3.78. At least one hider survived 84 times versus 86. These small differences include the added planning budget. Mean Node planning time increased from 143 to 216 ms. [Watch both hiders survive](http://127.0.0.1:5188/?build=5900077&layout=quad).

### Previous raycast hiders

Each hider takes 128 horizontal readings at each construction decision. The four channels describe distance, obstacle type, lock state and the fraction of each sector exposed beyond the home perimeter. The scan samples eight directions in sectors where the blocking object or exposure changes. A loose hedge returns a distance but gives no credit for permanent cover. This estimate can miss very narrow gaps.

Two circular convolutions feed the hedge planner. A deterministic geometric routine proposes up to four openings, one per side. The planner can choose a hedge and an opening, use an earlier placement command, lock, unlock or wait. The motor still has to move the hedge into place. The build reward and plan ranking both penalize angular exposure. Ground-route closure and line of sight are separate measurements.

Run these from `agents/build` with PyTorch, NumPy and Node installed.

```sh
python vision_train.py
python vision_select.py
python scan_parity.py
node --test lidar.test.mjs
node quad_eval.mjs drive fountain 4400000 192 plan
```

The five PPO stages start with one nearly aligned hedge, then one displaced hedge, two displaced hedges, four loose hedges and randomized Quads. They run for 24, 24, 32, 40 and 128 batches of 96 rounds. Training initializes the planner from drive.json and freezes the motor and seeker. Selection uses 64 maps starting at seed 4300000. Both versions compare eight plans before playback. The new version gets four from the CNN and four from a previous planner.

Validation selected batch 32 of stage five (14,592 rounds) with the previous six-command companion. On the same 192 unseen maps starting at seed 4400000, mean exposed angle fell from 38.96% to 36.63%. Ground routes were closed on 43 maps versus 44 for drive.json. At least one hider survived in 19 rounds versus 20. Mean largest projected gap was 4.06 units versus 4.01. These results show no clear improvement in sealing forts. Selected plans used the new command on 62 maps.

[Watch four opening commands](http://127.0.0.1:5188/?build=4400160&layout=quad) or [watch both hiders escape detection](http://127.0.0.1:5188/?build=4400036&layout=quad).

### Continuous hedge control

[Watch a four-lock build](http://127.0.0.1:5188/?build=3800149&layout=quad). The planner chooses hedge jobs every two seconds. Approach, attachment, release and cover use the existing controllers. While carrying a hedge, both planners use the same learned motor policy. It updates every 250 ms from pickup. Two 64-unit tanh layers map 24 inputs to horizontal movement and angular velocity commands. Inputs describe the target displacement and angle, hedge velocity, orientation, grip offset and nearby obstacles at both ends. Physics runs at 120 Hz and splits a 100 ms world tick into two halves when a correction is due midway through it.

Run from this directory with the existing Node and Python dependencies.

```sh
python motor_train.py
python joint.py
python joint_select.py
node quad_eval.mjs garden fountain 3800000 192 plan
node quad_eval.mjs drive fountain 3800000 192 plan
```

The controller first imitates 27,648 damped steering commands and runs Gaussian PPO on straight joins, corners, two-sided gaps and randomized obstacles. The lowest aggregate validation error came from the imitation checkpoint. Joint PPO then updates the relative planner and motor network over 4,608 rounds. The alternate six-action planner and seeker remain fixed. Among four joint snapshots, validation on 64 layouts selected update 24.

On 192 test layouts, mean connected endpoints increased from 0.266 to 0.385. The mean largest uncovered span grew from 3.53 to 3.71 units. Blocked ground routes fell from 69 to 64 rounds and hider wins from 30 to 28. The earlier garden.json remains available for comparisons.

### Relative placement

The hiders choose one of nine commands per hedge, or wait. In addition to the six earlier commands they can extend an existing wall, form a right angle or aim between two anchors. The controller ranks candidate poses using the positions and angles of stone walls and locked hedges. It slows down near the chosen pose. A carry can still fall short or collide with another object. Lock and release preserve the actual pose.

To repeat the run from the previous overlap.json policy in this directory, use the existing Node physics dependencies and a Python environment with PyTorch and NumPy.

```sh
python curriculum.py
python relative_select.py
python combine.py
node quad_eval.mjs overlap fountain 3400000 192 plan
node quad_eval.mjs garden fountain 3400000 192 plan
```

Each PPO batch contains 96 rounds. The first four lessons have one small gap, one displaced hedge, two displaced hedges and four nearby loose hedges. These construction exercises run for three, four, five and seven decisions respectively. Advancing requires at least 96 successful examples within a stage. A success requires four locked hedges, a maximum uncovered span below 0.5 units and both ground routes blocked. Stage four also uses demonstrations from a scripted builder, filtered for success. The last stage uses the normal randomized Quad and the full pursuit against the frozen seeker.

The gap metric projects the stone walls and locked hedges within 0.65 units of each side onto a 5.1 by 4.7 reference rectangle around the home garden. It measures the longest continuous uncovered run around that perimeter, including across corners. It estimates the size of an opening. A wall outside this band can still block sight, and an angled gap inside it can still be visible. The simulator separately checks reachability and samples sightlines.

Validation compares six stage-five checkpoints on seeds 3300000–3300095. The deployment check also compares the winning checkpoint alone with a pool of plans from that checkpoint and overlap.json. The planner only simulates construction before choosing a plan. Test seeds begin at 3400000.

The accepted training run used 50,688 PPO rounds, including 16,896 full Quads. The fourth lesson used 340 successful demonstrations. Validation selected the 160th update of the final stage. The viewer compares four plans per policy, eight in total, using the new relative policy and the previous overlap checkpoint.

| 192 test layouts | Previous | Relative alone | Combined demo |
| --- | ---: | ---: | ---: |
| Mean largest uncovered span | 4.55 | 4.22 | 3.70 |
| Both ground paths blocked | 50 | 43 | 69 |
| Hider wins | 32 | 29 | 37 |
| Mean planning time in ms | 75 | 65 | 124 |

The combined demo uses more planning work per round. The comparison measures the whole system and cannot isolate the effect of additional training.

### Hedge overlap and fine-tuning

Quad hedges use a 0.18-unit inset at each end and 0.04 along each side. Two ends can overlap by 0.36 units. The solver and ground path check share those dimensions. Sightlines still use the full foliage.

From this directory run the following with the saved locks.json checkpoint and the same seeker.

```sh
python team_train.py --refine
python refine_select.py
node quad_eval.mjs locks fountain 2050000 192 plan
node quad_eval.mjs overlap fountain 2050000 192 plan
```

The hiders receive partial credit for reducing gaps within 1.25 units of locked hedge endpoints near home. Fine-tuning uses 60 PPO updates of 96 rounds each. We selected update 60 on 96 validation layouts. With the new physics on 192 separate layouts, the new team blocked both ground paths in 50 rounds versus 32 for locks.json. Hider wins fell from 28 to 21. Ground path closure does not guarantee visual cover.

### Learned locks

The coordinated policy chooses a hedge and one of six actions, or waits. Four carry actions aim at the front, inner, back and outer sides of the garden. The other actions lock or unlock an individual hedge. Carries release on arrival or timeout. Neither release nor lock snaps a hedge into place. Locking freezes the current pose. A teammate can unlock it within reach. Approach, grip within the middle 64% of the hedge, steering and taking cover still use controllers.

The demo loads duel.json under the runtime name team.json. The source team.json retains the earlier ten-second policy for comparisons. Append `&solo` to run the earlier independent hiders.

Every two seconds the first hider proposes a job. The other observes its hedge, destination and orientation before choosing from the remaining pieces. Both then move together. Priority alternates. Eight wall flags describe the fixed geometry and another flag identifies the fountain.

Run from agents/build with the previous fountain.json as the fixed seeker and starting policy.

```sh
python team_demos.py
python team_train.py
python team_select.py
node quad_eval.mjs locks fountain 1950000 192 plan
node quad_eval.mjs team fountain 1950000 192 plan
```

The teacher compares six simulated plans per seed, with two seeds for each of 756 combinations of quadrant types, starting side and fountain. Short hedge lengths vary continuously. Of 1,512 demonstrations, 161 blocked both ground paths. Nine imitation epochs use 21,168 decisions, weighting closures, joins and rare unlocks more heavily. PPO runs 80 shared-reward batches of 96 rounds. Selection compares five checkpoints on 96 separate layouts. The viewer compares four construction plans without simulating the chase.

Against the same seeker on seeds 1950000–1950191 the new hiders won 21 rounds and blocked both ground paths at release in 37. The earlier coordinated policy won 4 and blocked both in 32. Mean connected endpoints fell from 0.51 to 0.24. The new hiders unlocked once. These results compare the entire update, including the longer setup and revised grip controller.

### Previous Quad training

The hiders share an attention policy over padded, masked hedge observations. Both actors start from quad.json. The hiders first imitate 7,742 decisions from 1,152 layouts. The teacher chooses among four simulated construction plans per layout, scored at release. Both teams then train jointly with PPO. The seeker chooses pursuit, one of four flanks, or ramp use every three simulated seconds. It has access to relative positions of unseen targets. Route planning, collision handling, grasping, close-range alignment, ramp handling and taking cover use programmed controllers. The learned actions select these skills. Ramp use is optional. After the first capture, the seeker immediately clears the old route and targets the remaining hider. It checks up to 32 reachable viewpoints for a clear line of sight and temporarily avoids a failed approach when it stops making progress. The second capture earns an extra reward. The original 30-second search clock continues.

Hider rewards combine survival, capture penalties, ground path closure, connected endpoints and the change in sightline exposure from up to 48 reachable viewpoints around the home garden. Automatic alignment rejects poses that would displace another solid. Sampled exposure is an estimate and cannot guarantee every gap is sealed.

Run from this directory with Node, PyTorch, NumPy and the existing physics dependencies.

```sh
python quad_train.py
python select_quad.py
node quad_eval.mjs fountain fountain 1750000 192 plan
node quad_eval.mjs quad quad 1750000 192 plan
node --test arena.test.mjs
```

The demonstration seeds begin at 1550000. Joint training uses 120 updates of 96 rounds beginning at 1560000. Selection compares six snapshots per team against fixed opponents on 96 validation seeds beginning at 1620000. The seeker is selected for completing both captures with a tie preference for shorter delays. The selected pair is exported to fountain.json. The demo compares four plans before the round begins. It uses one greedy and three sampled action sequences without simulating future pursuit.

The evaluation scripts use 192 held-out layouts starting at seed 1750000, with the same new routing and four-plan selection for both weight sets. The delay metric measures simulated seconds between captures in rounds where both were found.

The selected builder came from update 100 and the seeker from update 60. The retrained pair found the first hider on all 192 maps and both on 190 (100/101 fountain, 90/91 open). The mean interval between successful captures was 4.74 simulated seconds. The prior pair found both on 188 maps. The old seeker against the new builders also found both on 190, so this comparison does not establish a benefit from the seeker weights alone. Ground closures rose from three to six with the retrained pair, but the seeker remains heavily favored.

## Other building modes

[Cycle through five layouts](http://127.0.0.1:5188/?build=880000&layout=mixed)

Two blue hiders share a PPO policy with self-attention over five hedge tokens. No stairs are spawned. The hedges are 0.8 units thick and 1.8 units tall. Each starts with a randomized length, position and yaw. Ring starts place five loose hedges around the team. Scattered starts sample positions and orientations independently with rejection for overlap, starting clearance and arena bounds. The current demo scales proposed lengths by 0.85 before collision checks. Ranges are 3.315–6.29 in ring and scattered starts, 2.89–4.76 in rows and 3.06–6.63 elsewhere.

Every two seconds each hider can wait or select a hedge. For each hedge it can choose one of four inward pulls (0, 1.5, 3, 4.5 units) or either of two ranked placements. The controller defines four sides around the team's starting center, oriented along the two starting dragons. It ranks vacant sides by travel distance plus 1.5 times the required turn in radians. It reserves simultaneous goals and falls back to an inward pull if no side is available. The nearer dragon handles conflicting requests for the same piece.

A feedback controller approaches, grabs, translates and turns the piece with the existing physics commands. It chooses the shorter rotation modulo 180 degrees. Long carries can span two decision periods. During the second period the carrier finishes its current job and ignores fresh requests. The controller locks at the target or timeout if in reach. These are high-level actions. The choice of center, motor skills, locking, evasion and seeker behavior are programmed. This experiment does not establish that primitive movement or a general fort-building strategy emerged independently.

The hiders have ten seconds to build. For thirty seconds a scripted seeker follows a shortest ground route through unlocked pieces and patrols when cut off. Found hiders stay in place. The search plays in real time. Visibility and reachability differ because a sightline can pass through a gap smaller than a dragon.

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

### Recurrent visibility experiment

Run `python league.py` from this directory. The default 1,042 batches of 96 episodes train two recurrent policies from duel.json. Half the batches use both current policies. The remainder alternate which team faces a frozen rival. The pool retains the initial pair and eight rolling snapshots.

During training a sighting lasts one physics tick and never freezes a hider. Each 100 ms tick gives the seeker +1 if either hider is visible and −1 otherwise. The seeker selects a mode each second, including inspecting hedge tips. The construction policy receives the opposite mean score plus a small endpoint proximity bonus. The chase still uses the existing hider shelter controller. The closed metric is diagnostic only.

The default run resumes from league-runs/visibility/latest.pt, including optimizers, random states and rival pool. Use a fresh --name for a separate experiment. Pair checkpoints need evaluation and recurrent browser inference before deployment. The viewer continues to use duel.json.

### Direct manipulation experiment

Run `python direct.py --episodes 500000` from this directory after generating the visibility league pair checkpoints. Training resumes from `league-runs/direct/latest.pt` automatically. Use a fresh `--name` for an independent run. Each batch has 80 randomized Quads. A rolling checkpoint saves after batch one and every ten batches. Pair snapshots save every 20,000 episodes.

Both hiders use a shared GRU with separate state throughout setup and pursuit. Every half second each outputs continuous X and Z velocity and grip rotation, plus one legal interaction from idle, grab, release, lock or unlock. Release disables alignment. The hiders start from scratch. They observe nearby geometry, sampled ranges, previous teammate actions and the seeker position. They receive a shared visibility reward and a small change in endpoint proximity credit. There are no target poses or automatic locks.

The existing recurrent seeker chooses a search mode once per second. Rank historical seekers by the fraction of ticks with a visible hider in 80 synthetic scenes with a single narrow opening. Vary gap width, offset and orientation while holding the two hiders stationary. Alternate current self-play with a uniform draw from the three highest ranked historical rivals. Re-evaluate the live seeker every 20,000 episodes for admission to the pool. These drills select opponents and are separate from training layouts. The browser demo remains on the prior checkpoint.

### Mixed seeker continuation

The direct run handed off after episode 220800. Run `python partners.py` to resume from `league-runs/partners/latest.pt` or initialize from `league-runs/partners/handoff.pt` (a copy of a direct training checkpoint). The target of 500000 includes prior episodes.

Each shuffled batch contains 60 two-seeker and 20 single-seeker maps. Hiders keep the original network and Adam state with an additional input for the second seeker. Both seekers start from the top slit benchmark policy with a fresh optimizer. They share weights and receive each other's full 16-value observation, relative position and previous action every second. Recurrent states, routing, sightlines and memory remain individual. Either sighting earns team credit once per tick. A small bonus favors spatial separation and different headings. Every other batch uses historical opponents for the single-seeker maps only. Training checkpoints are separate from the single-seeker demo.

At episode 436000 the same mixed run resumed with `python partners.py --pressure`. Both policies, optimizers and rival pool continue from the previous checkpoint. The flag persists in subsequent checkpoints. The preceding state is stored locally at `league-runs/partners/before-pressure.pt`.

This environment gives 25 seconds for preparation and retains the 30-second search. Seeker movement commands scale by 1.15 after the usual velocity cap. Each hider receives a seeker's coordinates only within 8.5 units and with clear line of sight, in any direction. The seeker observation channel and reward functions are unchanged. Older replays retain their original timing and speed.

### Three-seeker continuation

At 488000 episodes the mixed trainer resumed with `python partners.py --trios` toward 600000 total. Each shuffled 80-map batch includes 48 trios, 24 duos and 8 solo seekers. All three configurations use a 10.5-unit seeker range and a 6-unit hider range. The 120-degree seeker cone, all-around hider sight, wall occlusion, longer preparation and faster pursuit remain in effect.

Seeker observations include both peers in index order, masking missing peers. Each active seeker has independent recurrent state. Team sight counts once per tick and the coverage bonus averages across active pairs. New input columns and their Adam moments start at zero. The previous mixed checkpoint is preserved locally as `league-runs/partners/before-trios.pt`. The latest checkpoint remembers the trio setting on resume.

### Territory scoring

At 531200 episodes the mixed-team trainer resumed with `python partners.py --territory`. The previous state is backed up locally as `league-runs/partners/before-territory.pt`. Checkpoints retain the setting. Each 100 ms search tick scores +1 if both hiders are unseen and inside their starting quadrant, +0.1 if both are unseen but either is outside, and −1 if either is spotted. The center lines count as outside. The five-tick average retains the existing 0.1 scale per decision. Setup, endpoint rewards and seeker rewards are unchanged. The log reports the fraction of search ticks earning full credit as `home_hidden`, separately from ground-route closure.

At episode 40000 the Quad 25 run added two bearing observations per seeker. Each second the policy receives sine and cosine of the direction to each hider relative to the observer's heading, with independent uniform noise of ±5 degrees. Teammates share the same noisy readings. The cue works through walls but carries no range. Scoring still requires a forward, unobstructed sighting within 10.5 units. Only the new input weights train on the seeker side until episode 100000. The original checkpoint is saved as `league-runs/quad25/before-bearings.pt`.
