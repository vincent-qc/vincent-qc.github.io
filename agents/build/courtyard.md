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
