# OpenAI Full in Little Worlds

Run `sh little-worlds/serve.sh` at the repository root and open [seed 3](http://127.0.0.1:5188/?full=3). Replay restarts the same seed. New layout advances it. The URL follows the active round. The worker downloads the 3.27 MB float32 actor once per page and simulates locally. Playback interpolates 135 ms per decision for readability. Pausing freezes playback while the worker may finish simulating.

## What runs

The original [Full checkpoint](https://github.com/openai/multi-agent-emergence-environments/blob/master/examples/hide_and_seek_full.npz) supplies the observation statistics, circular lidar convolution, entity embeddings, four-head attention, pooling, layer norms, 256-unit LSTM and all three action heads. The four dragons share weights and have separate recurrent states. Actions are sampled from categorical outputs using the layout's seeded generator. There is no position planner, scripted building, distillation or fine-tuning in this mode.

The [Full configuration](https://github.com/openai/multi-agent-emergence-environments/blob/master/examples/hide_and_seek_full.jsonnet) specifies 2v2, 240 decisions, a 40% prep phase, 3–9 boxes and two ramps. Green hedges represent elongated and square boxes. Timber wedges represent ramps. The displayed score is the fraction of search decisions when neither hider is seen. A majority wins. See LICENSE.openai for attribution.

This is a physics approximation. The bounded island always has a perimeter. Rectangular rooms and doors are sampled locally. Motion approximates the original motor and damping with target velocities, heading integration and nine 120 Hz Matter.js ticks per decision. Grips use one constraint per held prop, a dragon can hold one prop, and locked props are static. Height and ramp climbing use the existing 2.5D model. Sight and lidar use geometric tests. These differences can change policy behavior. The display score excludes out-of-bounds penalties.

## Verification

From this directory run `node bench.mjs 12` for the first 12 seeds. The ground check flood-fills around stone and locked boxes at preparation end, ignoring loose props and ramp climbing. A new enclosure requires that a seeker would have a route to at least one hider if locks were removed.

The checked-in export is enough for the demo. For re-export and parity testing, place OpenAI's repository tarball at `../build/league-runs/transfer/source.tar.gz`. Run `python export.py` with NumPy, then `python verify.py` with PyTorch and Node 22. Both scripts load numeric arrays with pickle disabled. Verification compares eight sequential synthetic observations with a separate PyTorch translation using original tensors. It does not compare against a running TensorFlow/MuJoCo installation.

## Larger campus self-play

The Full demo now uses the Quad's 25 × 25 footprint with the hall on the island. The camera fits the larger footprint. Compared with the initial port, dragon scale is 0.98 instead of 0.61. In policy units, actor radius is 0.215, grab reach 0.315, door width 0.56, long hedge thickness 0.18 and stone thickness 0.14. The hall participates in collisions, lidar and occlusion. The browser still loads full.bin.

Run `python -Bu selfplay.py` in this directory with PyTorch and Node available, choosing a fresh RUN path for each experiment. Four Node processes use the browser simulator. Separate PPO policies for each team start from byte-identical full.bin exports. They fine-tune movement, grip and lock heads with frozen observation processing, attention and recurrent layers. Each team receives opposite visibility rewards during search, with zero prep rewards. Seeker actions during prep are excluded from learning. Each 16-game update saves both binary exports and an optimizer checkpoint. The 512 training seeds start at 8100000. Final cross-play uses seeds 8300000–8300031 four times, reporting both-hidden time as a fraction. Higher is better for hiders, lower for seekers. This score does not measure fort construction directly.
