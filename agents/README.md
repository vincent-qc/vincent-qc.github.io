The current [recurrent physics demo](recurrent/README.md) supersedes the linear agents below. Use `?agents&linear` for the older checkpoint.

# Little Worlds agents

Run from the repository root using Node 22. The trainer and evaluator use local workers and no additional packages.

```sh
node agents/train.mjs
node agents/evaluate.mjs
node --test agents/game.test.mjs little-worlds/fort.test.mjs
sh little-worlds/serve.sh
```

The renderer uses the dependencies installed under `old/`. Open [live play](http://127.0.0.1:5188/?agents), [a repeatable layout](http://127.0.0.1:5188/?agents=779), or [the first version](http://127.0.0.1:5188/?agents=779&first). The original scripted fort remains at the root. Rebuild the demo after retraining to include the new weights.

## Policies

Each team shares a linear action scorer across its two dragons. At 6 Hz they simulate movement in 16 directions, waiting, and carrying a nearby movable piece. The scorer uses hand-built observations including current sightlines, a short forecast of opponent motion, a possible detour around cover, and movement continuity. Both policies have full state information. They can move walls and stairs but have no lock or rotation action. They can still get stuck in corners.

In the live version, the square contains the north building, two fixed hedges, three movable hedges and two stairs. Each round gives hiders two seconds to prepare, then counts the fraction of hider time out of sight over ten seconds. Above half wins for hiders. A tie is a draw. Sight extends 8.5 units in any direction. Hedges and the building block sight. Stairs allow elevation. Training also rewards forward progress and penalizes abrupt reversals. A dragon that stopped last tick chooses a clear route if one exists, unless already hidden. The round result only uses visibility.

## Reproduction

Training fine-tunes the faster chase checkpoint in `chase.json`. Cross-entropy search evaluates ten candidates per role on eight shared layouts for each of four generations, against the current opponent, its past versions and the original. Seeds 2000–2031 are used for search, 3100–3117 for checkpoint selection and 8000–8127 for the final comparison. Validation can retain the starting checkpoint or the original weights with five extra features zeroed.

The evaluator holds movement, collision and scoring rules fixed across the four checkpoint pairings. The separate first demo row uses the original movement system, spawn clearances and unlimited sight range. The browser loads `policy.json` directly into the bundle. The `best` indices refer to the original (0), chase (1), and fine-tuned generations (2–5).

## Evaluation on 128 layouts

| Pairing | Hider time hidden | Hider wins | Mean speed | Time stopped | Reversals per dragon |
| --- | ---: | ---: | ---: | ---: | ---: |
| First demo, original rules | 24.75% | 14 | 2.10 | 32.70% | 0.69 |
| Original weights, live rules | 38.11% | 50 | 3.60 | 23.37% | 1.18 |
| Updated hiders only | 38.71% | 52 | 3.50 | 25.25% | 1.09 |
| Updated seekers only | 33.90% | 33 | 3.73 | 21.08% | 0.68 |
| Both updated | 36.43% | 41 | 3.51 | 25.07% | 0.57 |

The speed increase comes from movement changes. Under the same live rules the trained teams reversed less often. Seekers improved more than hiders in the individual comparisons. The 0.6 percentage point hider difference is small and may be noise.
