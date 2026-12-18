# Open-only policy trained from scratch

[Watch seed 118](http://127.0.0.1:5188/?agents=118&open&scratch) or [compare its previous policy](http://127.0.0.1:5188/?agents=118&open&previous). The fort and open layouts use separate weights. The browser samples the open policy with seeded randomness so Replay repeats the match.

Training starts from scratch on randomized open maps. There is no demonstration loss. Each team shares a 16-unit GRU with a separate memory for each dragon. It scores nine moves from local clearance, recent motion, unvisited cells, teammate spacing and visible or recently seen opponents. There are also interaction and turning heads. The initial movement bias favors momentum and clear paths equally for both teams. The open policy samples actions at temperature 1. The previous model used greedy actions. This comparison covers the whole change and cannot isolate the effect of a single penalty.

Each action lasts three 100 ms arena steps. Keys fire once. During search each dragon gets the average of its individual and team visibility scores, with hidden time rewarded for blue and visible time for orange. During preparation only hiders choose effective actions. With less than 0.09 units of displacement, doing nothing costs 0.012 per decision and attempting to move but getting blocked costs 0.09 from the second consecutive blocked decision. The first visit to each two-unit cell earns up to 0.16, decaying linearly to zero by update 60. These terms affect training only. Game results still depend on sight.

Training used 80 PPO updates, 144 arenas per update, 180 environment steps per arena and 60 joint decisions per arena. Total training was 2,073,600 arena steps or 691,200 joint decisions. Two updates in each group of five train against a frozen past opponent. The checkpoint is from update 80. A single training seed was used.

## Held-out evaluation

256 layouts with seeds 100000–100255. Stationary means moving less than 0.01 units in 100 ms, averaged over all dragons on that team during search. Final half covers only the last six seconds.

| Hiders / seekers | Hidden time | Hider wins | Stationary blue / orange | Final half stationary blue / orange |
| --- | ---: | ---: | ---: | ---: |
| Previous / previous | 56.5% | 161 | 94.4% / 75.7% | 98.5% / 98.9% |
| New / previous | 79.3% | 233 | 23.4% / 75.1% | 19.9% / 77.0% |
| Previous / new | 38.7% | 101 | 77.1% / 5.2% | 76.0% / 7.8% |
| New / new | 55.1% | 163 | 21.4% / 2.1% | 15.2% / 2.6% |

Mean distinct two-unit cells visited per dragon during search increased from 1.7 to 10.6 for hiders and 6.3 to 22.8 for seekers. Direction reversals also increased, particularly for hiders. Remaining still behind cover can be useful. This experiment measures movement and visibility, not general fort-building ability.

## Reproduce

Use the dependencies in [the training README](README.md) and run from this directory. The export replaces open.bin.

```sh
python train_open.py
node export-open.mjs
python verify_open.py
for mode in old blue orange both; do
  node open-eval.mjs open-80 1 256 100000 "$mode"
done
node --test open.test.mjs
```
