# Recurrent physics agents

Open layouts now use a separate [demonstration-trained PPO policy](BOOTSTRAP.md). The results below describe the fort model and its original open-play baseline.

[Watch a fort](http://127.0.0.1:5188/?agents=779) or [try open layouts](http://127.0.0.1:5188/?agents=115&open&previous). The browser runs both policies with independent hidden states for each dragon. The fort viewer accelerates the quiet parts of preparation and the last seven seconds of search, preserving every physics and policy step. Open play runs at normal speed.

## Reproduce

The exported float32 actors in `actors.bin` are enough to run the viewer. For training use Node 22, Python 3.12, NumPy and PyTorch (tested with 2.14.0). Install the existing renderer dependencies in old and Matter.js in little-worlds. Run from the repository root. Retraining replaces the local export and evaluation CSV.

```sh
npm ci --prefix little-worlds
cd agents/recurrent
for seed in 1 2 3; do
  python train.py --seed "$seed" --name "run$seed" --cycles 2
done
python train.py --move --name movement --cycles 2
python choose.py run1 run2 run3
python verify.py
python compare.py
cd ../..
node --test agents/recurrent/*.test.mjs agents/game.test.mjs little-worlds/*.test.mjs
sh little-worlds/serve.sh
```

## Training

A local Node worker runs batches of 16 headless Matter.js arenas. Each action lasts 100 ms, or 12 physics steps. Each team has one shared actor with a 64-unit GRU. Each actor sees its own state, geometry, lane-relative tool offsets, the teammate and the closest visible opponent. Opponent coordinates are masked by oriented walls and an 8.5-unit visibility radius. The geometry, grip status and object assignments are public. Movement is discretized into eight directions and idle. Separate action heads choose interaction and turn. Action masks come from the same simulator as manual play. The browser has no teacher or critic.

Each training seed uses 32 demonstration episodes followed by 18 alternating PPO updates of 16 full episodes each, totaling 51,840 joint PPO decisions per seed. Demonstrations use feedback controllers with privileged knowledge of the layout. The policy keeps an imitation loss during PPO. Training alternates one-gap hiding, two-gap cooperation, staircase use, fort self-play and randomized open play. The opposing policy is scripted or a frozen checkpoint. A centralized value network sees all four observation slots. The only environment reward is the team fraction hidden or seen during search. Some skills can come from imitation alone.

## Results and limitations

The hider from run 2 and seeker from run 3 were selected independently on 24 validation maps per stage starting at seed 60000. [Held-out rows](heldout.csv) use seeds 80000–80255. The single-gap and two-gap stages use a scripted seeker. The staircase stage starts with a prebuilt fort. In the 2v2 fort and open evaluations both teams are learned.

| Scenario | Mean hidden time | Hider wins out of 256 |
| --- | ---: | ---: |
| Single gap | 100% | 256 |
| Movement-only hider trained separately | 96.82% | 248 |
| Grab disabled | 95.28% | 250 |
| Lock disabled | 31.61% | 0 |
| Frozen walls | 97.28% | 256 |
| Two hiders, one seeker | 100% | 256 |
| Prepared fort with stairs | 15.53% | 0 |
| Fort self-play | 14.83% | 0 |
| Open self-play | 40.90% | 112 |

The single-gap gain over movement alone was 3.18 percentage points (paired bootstrap 95% interval 1.78–4.82). Disabling locks can hurt more than disabling grabs because a held hedge can be pulled into a vulnerable position. These are changes to the evaluation environment, not estimates of what retraining without each action would achieve. In open play 16 matches were draws.

The fort family varies position, angle, and distances but starts with fixed back and side walls and actors near their assigned pieces. In every fort self-play trial two panels were locked and a seeker entered. The placement metric checks both panels near the intended seam for two seconds, not arbitrary enclosure topology. Breach records entry into the interior, not a required route. In open play movable pieces have no fixed fort footprint and the closure and breach columns do not apply. These policies can repeat interactions or stall on unfamiliar layouts. The tests establish performance on the sampled layouts, not general construction ability.
