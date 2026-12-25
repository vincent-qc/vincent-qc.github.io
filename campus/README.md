# Carnegie Mellon campus study

Run `sh campus/serve.sh` from the portfolio root with the existing dependencies installed in `old/node_modules`. Open [Campus Island](http://127.0.0.1:5201/island.html), drag to orbit and scroll to zoom. The green hedge follows the playable boundary and folds down over the island rim. The original [Layout](http://127.0.0.1:5201/layout.html) keeps its grid and white blocks.

The island uses the existing Hamerschlag model. [CFA’s Mall facade](http://127.0.0.1:5201/island.html?view=cfa) simplifies the [five arches in CMU’s photo](https://www.cmu.edu/sites/default/files/cmu-visit-site-files/images/CFA.jpg.webp) to three, with the upper floor and gray roof following the [U shape in Google Maps](https://www.google.com/maps/@40.4415946,-79.9428803,162m/data=!3m1!1e3). Buildings stay opaque when dragons pass behind them.

[Purnell and Pausch Bridge](http://127.0.0.1:5201/island.html?view=purnell) use the open gallery from the University Center study, with three yellow brick piers and one continuous upper floor. Its gray hipped roof wraps around the stair opening on either side of the bridge. Reference photos include [Purnell on CMU’s campus tour](https://www.cmu.edu/sites/default/files/cmu-visit-site-files/images/Purnell_stop.jpg.webp) and [Pausch Bridge from CMU Computer Science](https://www.csd.cs.cmu.edu/sites/default/files/web_Gates_Pausch_bridge.jpg).

[Gates](http://127.0.0.1:5201/island.html?view=gates) uses the [original portfolio model’s](../old/src/scenes/about/gates/gates.tsx) projecting upper bay with lighter slate-gray cladding. Only the two campus-facing sides have individual silver-framed windows with reflective blue glass. The middle and upper floors each measure 2.55 units high. The three upper windows on the stair side share equal end margins and gaps. Pausch Bridge has two synchronized light walls between the concrete deck and matching top rails. Each shows a short, moving gradient inspired by the [Corsair light bar](https://www.corsair.com/us/en/p/memory/cmh32gx5m2f6000c36/vengeance-rgb-32gb-2x16gb-ddr5-dram-6000mt-s-cl36-memory-kit-black-cmh32gx5m2f6000c36).

In Campus Island, the three rightmost tiles of the bottom row each have an independent one-in-three chance of a centered tree. Replay keeps the same trees. Flags and dragons spawn on clear tiles. These extra trees are visual for now and do not affect navigation or training.

Campus previews reload automatically when esbuild successfully rebuilds changed code, HTML or the dragon model.

The [architectural study](http://127.0.0.1:5201/) is a separate visual demo. The [Pittsburgh campus map](https://www.cmu.edu/ini/admissions/admissions_docs/inicampusmap.pdf) is compressed with west at the top in overhead view. Buildings outside the selected area and the change in grade below the bridge are omitted.

| Landmark reference | Shape kept at island scale |
| --- | --- |
| [Hamerschlag Hall](https://commons.wikimedia.org/wiki/File:Hamerschlag_Hall_at_Carnegie_Mellon_University.jpg) | The original portfolio model, imported whole from [hammerschlag.tsx](../old/src/scenes/about/hammerschlag/hammerschlag.tsx) |
| [Cohon University Center](https://www.cs.cmu.edu/afs/cs.cmu.edu/academic/class/15463-f12/www/proj6/www/esmonges/part2figs/autouc.png) and [loggia](https://www.cmu.edu/piper/news/archives/2020/september/places-to-pause.html) | Long covered walk, deep square piers, high windows and projecting end bay |
| [Gates and Hillman Centers](https://commons.wikimedia.org/wiki/File:Gates_and_Hillman_Centers,_Carnegie_Mellon_University.jpg) | Two angled dark volumes and a glazed connection |
| [Hunt Library](https://midcenturymundane.wordpress.com/2014/07/15/hunt-library-carnegie-mellon-university-pittsburgh-pa/) | White vertical fins and projecting canopy |
| [College of Fine Arts](https://www.cmu.edu/sites/default/files/cmu-visit-site-files/images/CFA.jpg.webp) | Five recessed arches and central entry |
| [Purnell Center](https://www.cmu.edu/sites/default/files/cmu-visit-site-files/images/Purnell_stop.jpg.webp) and [architect's photos](https://jsfarchs.com/project/carnegie-mellon-university-purnell-center-for-the-arts/) | Fly tower, recessed walkway, glazed corner and red banner |
| [Pausch Bridge](https://www.cs.cmu.edu/~PauschBridge/) | Colored side panels between Gates and Purnell |

The two loggias face each other across the Cut. Their bay counts are compressed for the island, and both have stylized gray pitched roofs.

## Stair animation preview

[Open the stair loop](http://127.0.0.1:5201/stairs.html) for an isolated view of the Gates flight. The same hider walks up, turns, descends and turns again at fixed waypoints. Playback starts at half speed. Press Space to pause, use the arrow keys to step one frame at a time, drag the timeline to seek or press R to restart. Orbit and zoom with the mouse. Reloading preserves the camera, speed, playhead and pause state in that tab.

Edit `stairs.mjs` for the shared dragon pose and terrain alignment. `stair-loop.mjs` defines the deterministic 60 fps test route. This preview skips policy decisions, flags and opponents.

## Hide and seek layout

The [east–west passage between Gates and Purnell](http://127.0.0.1:5201/island.html?view=underpass) drops half a tile over the first half tile, stays level for the middle tile and a half beneath Pausch Bridge, then climbs over the final half tile. Both foundations extend down to the floor. The terrain mesh, movement, waypoint graph, spawn sites and flags share the profile in `layout.mjs`. **Walk route** crosses the bridge first and returns underneath.

Open [the separate white-block demo](http://127.0.0.1:5201/layout.html) on the same server. Use W to accelerate, S to brake and A/D to steer, or use the corresponding arrows. Release the pedal to coast. Walk route follows waypoints using the same collision checks. Use Top to inspect the alleys and orbit to see the covered passages.

Select **Hider** or **Seeker** to compare vision from the same position and heading. Both modes use 129 horizontal rays. Hiders see 180° to the first obstacle or map edge. Seekers see 120° up to three tiles. The overlay draws every eighth ray. Vision uses a top-down projection. Dragons see between floors and up or down every stair through open lanes. Treads, floors, the canopy and roofs are excluded from the sight blockers. Vision passes through the Gates balcony glass in both directions. Rays stop at the first opaque obstacle, including the L-shaped Gates walls, buildings, trees, pillars and the Fence. Glass still blocks movement and tags. Pausch Bridge parapets block sight across the sides of the deck, while ground-to-ground rays can travel through the underpass. Movement and tags still use three-dimensional geometry.

## Reaction preview

[Compare the six animations](http://127.0.0.1:5201/reactions.html) on a shared four-second loop. Pick one found reaction and one win celebration. The browser saves your choices locally. **Copy picks** copies both names and codes. Space pauses playback, the arrows step by one frame and R replays the loop. The final recovery from sleep is for the preview loop. These options do not change live matches.

## Self-play

Select **Self-play** to watch two blue hiders face one orange seeker. Each new round places the Fence in its original position or one tile farther north with equal probability. Independently, Pausch Bridge has an equal chance of lining up with either gap between Purnell’s pillars. The two wings swap widths with the approach stairs between them. The west stairs at Gates stay fixed. Replays and policy switches keep both placements. Each dragon starts in a different randomly chosen 4×4 quadrant. Valid starts are the centers of 28 unobstructed ground tiles and the four-tile intersection on the Gates balcony. Every pair of dragons starts at least two grid steps apart, including the two hiders. Diagonal neighbors count as one step. At the Gates intersection the nearest of the four touching tiles determines separation.

Switch roles to inspect the seeker or an active hider. **Reset** returns to manual movement. Hiders reach four world units per second. Seekers reach 4.4 in Transformer, Waypoints and manual mode. The thin ring shows a radius of 0.75 tiles. A tag requires the highlighted forward arc, three-dimensional range and an unobstructed eye-to-eye segment. Solid objects, including glass barriers and the bridge slab, prevent tags through them. A tagged dragon curls up and blocks movement. If the sleeping body would isolate part of the Gates balcony from both exits, it settles up to half a tile away while curling up. The game ends only when both hiders are tagged. The clock shows elapsed time.

After the second tag, the seeker makes three tight laps in three seconds and a new round starts automatically. The lap adjusts to nearby walls and dragons. Pause and playback speed also apply to the lap.

[Start a match](http://127.0.0.1:5201/island.html?play=1) or select **Self-play**. **Transformer** is the default. Switch to **Waypoints** to replay the same start with the previous feed-forward network. **Paths** toggles each dragon’s current plan, with a larger dot at its end. **Rays** shows the selected dragon’s vision. Pause, switch between half, normal and double speed, or replay the same start. The policy selector reuses the seed. The earlier **Direct control** and **Local rays** policies use the same starts and retain equal speeds. **New game** draws a fresh start.

### Dragon collisions

All replay modes and PPO rollouts use the same 50 Hz physics in `game.mjs`. The three overlapping collision shapes in `bodies.mjs` rotate with the head, torso and tail axis at the demo’s model scale. The shapes approximate the animated silhouette. Wing tips, horns and the tail tip can still brush past each other. The model, collision shapes, movement radius, eye height and clearance probes scale together. Flag pickups use the movement radius plus the fixed flag radius. Tag range stays the same.

Each tick proposes all movements, then separates overlapping pairs before checking tags or pickups. Corrections respect walls and stairs. The Gates settling motion pauses for passing dragons. Once settled, sleepers stay fixed. Height reduces contact on stairs and separates the bridge from the underpass. The renderer uses a solved frame if interpolation would create overlap. The graph reserves turning space around sleepers, and the waypoint chooser filters paths blocked by a nearby teammate when another route is available.

The collision experiment continued from update 125 to 200 with the revised physics and a learning rate of 0.00016. It had zero overlapping body shapes across 72,503 simulation ticks in 50 replays, using the first 50 evaluation starts at seed 194000 with the demo coin distribution. The earlier simulation had overlapping bodies in 46 of the same 50 starts. The 100 selection games and 100 additional games at seed 828091 each had zero detected stalls within 60 seconds.

### Waypoint policy

The graph in `graph.mjs` starts from a quarter-tile grid and moves waypoints away from walls and trees. The underpass and deck have separate nodes at the same horizontal coordinates. Straight links cross both glass openings so the dragon can turn clear of the wall. Each link passes the movement checks in both directions and leaves clearance for the head, torso and tail. The controller checks turns and braking arcs against the same body shapes. In a tight alley a newly blocked exit can still force a turn without enough clearance. Once a hider falls asleep, the graph excludes nodes and edges that would intersect its body at that height.

Four times per second, each player gets up to ten candidate paths with up to four steps each. Candidates include continuations in eight directions and the first few steps of shortest routes toward known targets. The graph supplies the choices. A shared hider actor and a separate seeker actor each score the available routes with a 24-unit tanh network. Each route has 54 inputs covering motion, clearance, elevation, target progress, teammate state, memory and vision. PPO learns which route to take. A controller steers and adjusts the pedal at 50 Hz, braking for turns, obstacles and route ends.

At planning time, each dragon samples 129 rays over its role’s field of view. Six sectors summarize surface proximity and opponent hits. Only an individual ray sighting refreshes that dragon’s record of an active opponent. After losing sight, it can plan toward the last observed location for up to two seconds. A teammate’s relative position, elevation, velocity, facing alignment and sleep state remain available through walls. Each dragon keeps its own sightings. Only hiders know the flag location.

### Balcony visibility

Both policies resumed from update 400 with transparent balcony glass and pairwise spawn spacing. Update 425 had no stalls on 50 demo starts at seed 194000. On a separate 50 starts at seed 828091, three games had stalls. These evaluations ran up to 60 seconds per game.

### Quadrant spawning

Update 400 continued both policies from update 325 for 75 PPO updates with one seeker and two hiders. Both policies use the same placement rules in rollouts and browser matches. Over 100 matched starts at seed 828091 with the demo flag distribution and a 60-second evaluation cap, the seeker spent at least ten consecutive seconds in the top-left quadrant in 9 games, compared with 17 before retraining. The seeker tagged both hiders in 88 games, compared with 92 before retraining.

### Training without a flag deadline

The first run without a deadline used update 325. Both policies continued from update 300 for 25 PPO updates at an initial learning rate of 0.0001. The flag stays put until collected. The evaluation cap only stops measurement. Earlier experiments below used a 20-second flag deadline.

### Hider vision training

Both policies resumed from update 225 with a 180° hider view and a learning rate of 0.00015. The 180° vision experiment used update 300. Across 50 demo starts each at seeds 194000 and 828091, it collected 332 flags, the most of updates 250, 275 and 300. Compared with the previous 120° model on the same 100 starts, flag pickups rose from 295 to 332, games with stalls rose from one to three, and flag timeouts rose from eight to eleven.

### Cross-floor vision training

The Transformer continued from update 200 with the new visibility rules and a learning rate of 0.00015. The previous demo used update 225, selected over update 250 because no stalls were detected in the first 100 demo starts at seed 194000. Across these starts seekers completed 63 climbs, up from three before the sight change and fine-tuning. In a separate 100 games at seed 828091, seekers completed 56 climbs and two games had a stall. Each evaluation ran for up to 60 seconds per match.

### Temporal policy

Every dragon keeps a private window of 16 decisions, about four seconds. Each 72-value token contains the mean of the current candidates’ 54 features, four values for the dragon’s pose, six for its own opponent sightings, and eight describing its previous route choice. The previous action records geometry because candidate indices change at every decision. Windows reset at spawn, persist across PPO rollout boundaries and exclude the action being predicted.

The network projects each token to 64 dimensions and adds a learned position embedding. Two causal Transformer blocks each use four attention heads, layer normalization, residual connections and a 64-unit tanh feed-forward layer. The most recent output adjusts the 24 weights that score each candidate. The critic also uses the context, with gradients stopped at the Transformer. Training masks left padding. The browser runs the same computation on the occupied portion of the window. Each PPO update compares sampled action log probabilities from JavaScript against PyTorch.

The original feed-forward actors and critics came from update 350 of a 400-update run. Their weights are in `feedforward.pt` and the browser actors are in `feedforward.json`. Two separate runs each started from those weights and trained for 125 more PPO updates with eight parallel games and 40 decisions per rollout. One kept the two-second last-sighting rule for waypoint proposals. The other allowed opponent-directed proposals only during direct sightings. Both learned from the full 16-token history. The deployed model retains the rule. The browser reads `routes.json` and the matching `routes.pt` includes the optimizer states. Training samples at temperature 1 and the demo uses 0.65.

Before the collision and vision changes, the retained rule reduced stalls relative to the other Transformer variant across 400 matched starts with the demo coin distribution. Both teams changed during training, so these results describe self-play and cannot isolate the strength of one team.

| Policy | Games with stalls | Both tagged by 60 s | Coin deadline | Still active | Coins |
| --- | ---: | ---: | ---: | ---: | ---: |
| Waypoints | 1 | 342 | 21 | 37 | 1,693 |
| Transformer with two-second sightings | 1 | 373 | 3 | 24 | 1,619 |
| Transformer with direct sightings only | 14 | 382 | 6 | 12 | 1,489 |

Run from the repository root. Current training and evaluation use the revised physics and projected vision. For the direct-sighting experiment use `--retention 0` with a separate output directory.

```sh
node --test campus/*.test.mjs
python3 campus/train_routes.py --init campus/feedforward.pt --steps 125 --out /tmp/campus-transformer
python3 campus/train_routes.py --resume campus/routes.pt --steps 450 --out /tmp/campus-transformer-next
for model in campus/feedforward.json campus/routes.json; do
  node campus/evaluate.mjs "$model" 100 194000
  node campus/evaluate.mjs "$model" 300 828091
done
```

### Earlier feed-forward waypoint results

The evaluator flags a stall if an active dragon stays in a square 0.15 tiles wide for two seconds. These are the first 60 seconds of each round, with the earlier 50% Gates distribution. The two groups come from the random team draw, so their starting positions differ.

| Seed | Seekers | Games | Games with stalls | Both tagged | Coin deadline | Still active |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 627180 | 1 | 299 | 0 | 253 | 7 | 39 |
| 627180 | 2 | 301 | 0 | 285 | 12 | 4 |
| 828091 | 1 | 152 | 0 | 123 | 6 | 23 |
| 828091 | 2 | 148 | 0 | 132 | 12 | 4 |

The first 600 starts were used to compare checkpoints. Update 400 had six games with stalls on these starts. Update 350 also had no stalls on the next 300 demo starts. With uniform coin spawns on those same 300 starts, one hider stalled for 6.2 seconds.

### Direct control and local rays

Toggle **Map** in direct control to see the selected dragon’s terrain samples. Green means the dragon fits at that point on its current level. Red means an obstacle or missing floor. In **Local rays**, **Vision** shows the original forward cone.

The hiders share an actor. The seeker has its own. Each map actor has one 48-unit tanh hidden layer. It receives 49 body-relative clearance samples, nine elevation differences and horizontal offsets to the four stair landings. The two precomputed 256 × 256 maps separate the bridge deck from the underpass, with the treads represented on both levels. The dragon switches layers halfway up a flight. The rotating sample grid is denser near the dragon and reaches two tiles ahead. It describes nearby surfaces, without choosing a route. The local comparison still pools 129 rays into 33 bins and applies a 1D convolution.

Both map actors know live opponent positions across walls and floors. Each opponent has a fixed slot with normalized coordinates, height, relative offsets and an active flag. Sleeping dragons contribute relative positions and reduce clearance on the same level. Hiders also know their teammate’s relative position, velocity and sleep state. Only hiders receive the flag location. The seeker export ends before those inputs.

Six short-range probes estimate how far the body can move when steering left, straight or right, clearance at both front corners and the stopping margin. Map actors check static geometry and sleeping dragons. The original local actors use static probes and detect sleepers through visible ray hits.

Both policies get 18 personal movement inputs. They include the last three applied steering and pedal pairs, short and long traces of velocity and wall contact, and displacement over 0.5 and 2 seconds. Each displacement includes lateral, forward and total travel relative to the current heading, normalized by the distance possible at top speed. Positions are sampled at decision boundaries. Memory starts empty at spawn and stays separate for each dragon.

At 10 Hz, each actor outputs steering and a signed pedal. Both controls are continuous and clipped independently to the interval from −1 to 1. Steering ramps up progressively to 360° per second at full input, with a 0.1-second response time. Waypoint movement and its clearance probes use the same steering curve. From rest, full throttle reaches maximum speed in 0.5 seconds. From top speed, braking takes 0.32 seconds and coasting takes 1.25 seconds. Dragons can pivot in place. The simulator integrates movement and checks collisions, tags and pickups at 50 Hz. Animation interpolates the resulting positions and headings between physics ticks and drives stride from distance traveled. The guided route supplies no training data or actions.

### Flags and rewards

One red Ski Mountain pennant stays in place until collected. The pole stands at the center of any of 26 eligible ground tiles, including the flat ravine tile east of Pausch Bridge. The two tiles containing ramps are excluded. On the Gates balcony it stands at the intersection of the four tiles. The generator skips occupied sites, the previous site, the seeker’s current tile and all eight neighboring tiles on every draw, including the opening flag. The demo, training and evaluation give each eligible tile equal weight. Gates gets four draws at the shared midpoint. Both hiders receive the flag location even when the flag is out of sight. The spectator sees the flag and elapsed time. The seeker receives no flag inputs. The simulator retains the existing `coin` field names for policy compatibility.

Either active hider can collect by coming within 0.69 world units on the same level. The collector earns three points. A new flag appears immediately. A tag takes priority over a simultaneous pickup. Each active hider loses 0.05 points per second, prorated over each decision until the exact tick of capture.

During waypoint PPO training, the seeker earns `0.1 × 0.5^visits` for entering a tile while it has no visible or remembered hider at the start of the decision. Each tile counts its own earlier paid visits in the round. The spawn tile starts on cooldown with no payout. Every entry, including a chase or an early return, restarts the cooldown until the seeker visits three other distinct tiles. The bridge and underpass share a grid cell. Each tile pays at most 0.2 points over a round, compared with 3 points for a tag.

The waypoint seeker earns progress toward the nearest observed or remembered hider and a bonus per tag, with a small time cost. Hiders earn points for increasing their distance from observed or remembered seekers and lose points on capture. Progress uses the same frozen target for the whole decision interval. Neither actor receives rewards as inputs. Each active player loses 1.2 points per second of wall contact plus an impact penalty equal to 0.65 times the fraction of top speed just before contact. Contacts up to 0.2 seconds apart count as a single impact. Borders, buildings, balcony glass, parapets, pillars and the Fence count once per physics step, even at a corner. Stairs, floor surfaces, trees and sleeping players do not count.

### Direct control training and evaluation

Run from the repository root with Node, PyTorch and NumPy. Both teams started from random weights with the new controls. Each update samples 24 games for 64 decisions. The initial 100 updates use synchronous A2C, followed by clipped PPO. The original momentum run reached update 1,300 before the six clearance inputs and impact penalty were added. The next 350 updates continued from that checkpoint with zero-initialized columns for those inputs in the actors, critics and optimizer state. At update 1,650 we reduced the seeker speed cap to 1.1× and enabled movement memory. We continued PPO for 350 updates, then tested a training cost for low net displacement. The experiment branched from update 2,300. Each branch trained for 350 more PPO updates at equal speed. The local branch kept the previous input layout during training and uses zero padding in the two opponent slots for the shared browser runtime. Step counts are cumulative. The commands below use the current equal speed cap throughout, so the early runs will differ from the historical checkpoints.

```sh
python3 campus/train.py --local-only --out /tmp/campus-drive/run --steps 1000 --seed 52071 --no-history --a2c 100 --smooth .035 --explore .48 --coin-progress .3
python3 campus/train.py --local-only --out /tmp/campus-drive/refine --resume /tmp/campus-drive/run/resume.pt --steps 1300 --seed 52071 --no-history --a2c 100 --smooth .035 --explore .35 --idle-cost .36
python3 campus/train.py --local-only --out /tmp/campus-clear/train --resume /tmp/campus-drive/refine/resume.pt --steps 1650 --seed 52071 --no-history --a2c 100 --smooth .035 --explore .33 --idle-cost .36 --coin-progress .15
python3 campus/train.py --local-only --out /tmp/cmu-memory/run --resume /tmp/campus-clear/train/resume.pt --steps 2000 --seed 52071 --a2c 100 --smooth .035 --explore .34 --idle-cost .36 --coin-progress .15
python3 campus/train.py --local-only --out /tmp/cmu-memory/recovery --resume /tmp/cmu-memory/run/resume.pt --steps 2300 --seed 52071 --a2c 100 --smooth .035 --explore .34 --idle-cost .36 --coin-progress .18 --stall-cost .78
python3 campus/train.py --rays --out /tmp/cmu-global/run --resume /tmp/cmu-memory/recovery/resume.pt --steps 2650 --seed 52071 --a2c 100 --smooth .035 --explore .34 --idle-cost .36 --coin-progress .18 --stall-cost .78
python3 campus/train.py --local-only --out /tmp/cmu-global/control --resume /tmp/cmu-memory/recovery/resume.pt --steps 2650 --seed 52071 --a2c 100 --smooth .035 --explore .34 --idle-cost .36 --coin-progress .18 --stall-cost .78
```

The initial coin progress bonus fades out during training. The smoothness term discourages sudden steering changes and excessive control magnitudes. During refinement, the seeker pays 0.36 points per stationary second, tapering to zero at 60% of maximum speed. This term uses actual displacement, so pushing into cover does not count as progress.

The browser loads the global actors from `ppo.json` and the equal-speed comparison from `local.json`. The matching `resume.pt` stores both actors, critics and optimizer states. Leave out `--no-history` to keep the memory inputs enabled. Use that flag only to test a policy trained without them. The previous joystick checkpoints use incompatible actions.

```sh
node --test campus/*.test.mjs
node campus/evaluate.mjs campus/ppo.json 300 194000
node campus/evaluate.mjs campus/local.json 300 194000
```

With `--stall-cost .78`, both roles lose up to 0.78 reward per second in training. After a full second of history, the cost decreases linearly from its maximum at zero net displacement to zero at a quarter tile over the prior second. No recovery actions are scripted.

The evaluation cutoff is 60 seconds. The evaluator flags a stall when an active dragon stays within a square 0.15 tiles wide for two seconds. It counts each continuous bout once and each affected game once. Deliberate hiding can also trigger this measure. Mean speed change is the average absolute difference between consecutive 0.1-second travel speeds, expressed as a percentage of top speed. Stopped time near sleepers counts active dragons moving less than 0.01 world units in one decision while within one world unit of a sleeping dragon on a similar level. This includes intentional stops.

With the original 1.2× seeker speed cap, across 200 matched evaluation starts, wall impacts per active dragon-minute dropped from 9.30 to 2.59 for hiders and from 2.44 to 2.01 for seekers. Hiders collected 336 coins, up from 319. Both runs ended in 194 double tags and six coin deadlines. These results measure the combined change in training, observations and penalties.

With the 1.1× cap on the same 300 starts, the earlier policy stalled in 82 games, the first memory run in 83, and the final run with the added displacement cost in 36. The final policy collected 579 coins compared with 519 originally. The seeker tagged both hiders in 276 games, 23 ended on the coin deadline, and one remained active at the evaluation cutoff. These runs also differ in training duration and exploration.

### Original equal-speed experiment with rays

Each pair of policies played the same 300 starts. First-tag time averages games with at least one tag. The local policies tagged at least one hider in 297 games and the global policies did so in all 300.

| Opponent information | First tag | Both tagged | Coin deadline | Still playing at 60 s | Coins | Games with stalls | Seeker wall hits |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Local rays | 6.33 s | 287 | 13 | 0 | 573 | 30 | 32 |
| Local rays and global positions | 4.28 s | 291 | 8 | 1 | 459 | 28 | 79 |

The seeker caught the first hider sooner with tracking. Hiders collected fewer coins, and the seeker hit walls more often. These results compare one training run per condition.


### Map policy

The map actors continued from the global ray checkpoint at update 2,650. The ray convolution was removed. New map and sleeper weights started at zero, while movement, memory, opponent and team weights carried over. Training resumed with fresh optimizer state. The first 500 updates used static short-range probes. Sleeping dragons were then included in those probes for both actors. The hider continued for 150 more updates and the deployed pair uses the seeker from update 3,150 and hider from 3,300. The checkpoint includes their respective critics and optimizer states.

During training, up to 30% of resets revisit positions where a player made little progress. Each snapshot is used once with fresh actions. A loss term discourages continued braking in open space and driving straight toward an obstruction at low speed with little recent displacement. The final phase also rewarded each new height reached toward an upstairs coin once per hider per coin. Neither recovery nor stair traversal uses scripted actions.

To continue the selected pair or evaluate the demo distribution, run the following from the repository root.

```sh
python3 campus/train.py --resume campus/resume.pt --out /tmp/cmu-map-next --steps 3450 --seed 52071 --smooth .035 --explore .27 --idle-cost .36 --coin-progress .1 --stall-cost 1.65 --practice .3 --recovery 1.5 --climb 1
node campus/evaluate.mjs campus/ppo.json 600 627180
```

On 600 fresh matched starts with the browser coin distribution and a 60-second evaluation cutoff, the previous global ray policy and selected map pair produced the following results. These compare the combined observation and training changes.

| Policy | Games with stalls | Hider climbs | Seeker climbs | Balcony pickups | Wall hits | Both tagged | Coin deadline | Still active |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Global rays | 84 | 6 | 0 | 5 | 297 | 545 | 55 | 0 |
| Global map | 32 | 95 | 23 | 80 | 292 | 494 | 105 | 1 |

A climb counts when a dragon moves from ground level via stairs to the upper level. Pickups include later coins. The map pair completed more climbs and had fewer stalls, though more games reached the coin deadline.
