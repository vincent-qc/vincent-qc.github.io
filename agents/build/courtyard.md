# Courtyard self-play

Run commands from `agents/build` with the site's Matter.js dependency installed.

- `node courtyard_train.mjs --adapt` continues the 3,840-episode builder and seeker pair for 960 episodes with the 15-second preparation limit. Checkpoints go in `league-runs/courtyard-15/`. The demo weights in `courtyard.json` remain unchanged.
- `node courtyard_train.mjs` starts a separate 3,840-episode curriculum from zero with the shorter limit. This does not reproduce the original pretraining, which used a 25-second cap.
- `node courtyard_eval.mjs courtyard.json 80` compares each trained side with uniformly sampled legal options on the same seeds.
- `node --test courtyard.test.mjs` checks timing and simulation parity.

For a standalone Quad demo, serve a copy of the little-worlds build with
`courtyard.json` as its `team.json` and open `/?build=850005&layout=quad`.
The renderer calls `builderRound` with the weights and seed. Inference runs
locally at option boundaries. The original replay path stays available for
files containing recorded actions.

Each team shares a linear categorical policy trained by episodic policy gradient.
Low-level driving, alignment, line-of-sight checks and evasion are scripted.
The layout varies around a two-sided stone corner. Closure means the ground
flood fill cannot reach either hider through locked cover, even if a sightline
remains. Breach counts a seeker reaching 90% of wall height. The search lasts
up to 35 seconds. Each capture requires six consecutive visible simulation ticks.

## Random Quad

Run `node courtyard_train.mjs --quad` for 3,840 additional full-map episodes
starting at the 4,800-episode corner checkpoint. The first 768 are preparation
drills. Seekers then train against frozen hiders for 672 games before joint
self-play. Workers receive the map mode explicitly. The selected pair in
`quad-tactics.json` is the 7,200 checkpoint in `league-runs/quad-tactics/`.
Use that file as the standalone demo's team.json. Omit the seed with
`/?build&layout=quad` for a new map on load.

Hiders choose construction options and short dashes or holds. The escape
features include distances and exposure to both seekers. Seekers in the full Quad get an exact
live target from both hider positions and can investigate the garden, flank or use
the ramp. Placement, walking and ramp control use scripted motors.
Run `node quad_showcase.mjs` for 80 paired trials and cross-play against the
original policies. A moved hedge must finish locked near a goal after moving
over 1.2 units. Coordination counts both builders completing place actions.
Climbing is measured by height and does not imply capture.

## Recurrent fort self-play

From `agents/build`, run `python selfplay.py` with PyTorch and Node installed.
Six workers run the browser simulator. The first 240 rounds imitate heuristic
choices. The next 1,776 rounds train both sides simultaneously with clipped
PPO. Rollouts use per-dragon GRU states and a shared actor within each team.
The value head also sees all four actor rows. The trainer checks the JavaScript
log probabilities against PyTorch before each batch update. Only actor weights
ship in `selfplay.json`. The selected checkpoint was `league-runs/plant/1512.json`
from the default 84 updates. Running fewer updates changes the shaping schedule.

Run `node selfplay_eval.mjs` for paired trials on seeds 970000 through 970079.
The controls disable building, remove sight protection after identical prep,
or route each hider toward existing stone cover during prep. The same learned
escape and search policies then run. These comparisons do not establish optimal
play against every possible opponent. The hidden metric measures uncaptured
dragon-time. Ground closure uses flood fill and does not guarantee zero gaps.

Run `node selfplay_demo.mjs` and serve `league-runs/selfplay-preview` locally.
The preview uses the existing renderer and scales loose hedges to 44% height.
Use `?build=970031` for a repeatable ramp attack. The full-size Quad has a
randomized home wing and corner orientation, two correctly sized movable
hedges for the opening, and a ramp on either southern lawn. Other scenery
varies. The controller reserves the home pair for building. Initial setup ends
early after construction, with a 15-second cap and a 15-second chase. Tactical
choices are learned. Steering, target validity, collision handling and assisted
placement use deterministic game logic.
