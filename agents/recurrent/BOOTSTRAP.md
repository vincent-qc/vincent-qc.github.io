# Open-play demonstration warm start

[Play seed 118](http://127.0.0.1:5188/?agents=118&open) or [compare the prior policy](http://127.0.0.1:5188/?agents=118&open&scratch). The fort model remains separate.

The teacher in `bootstrap.py` uses the learner's sensors to follow cover, evade sightings, patrol unvisited areas and pursue a last sighting. It also demonstrates grabbing and moving nearby objects, releasing when obstructed and locking as a hider. It is a heuristic controller, with no human trajectories. The teacher rolls out 432 randomized physics matches on seeds 350000–350431. Each actor trains on its team's actions for 120 behavior cloning minibatches. The teacher then leaves the loop. The browser only executes learned weights.

PPO continues under the [open-play rules](OPEN.md) with a further penalty of 0.12 when the previous six decision positions all lie less than two units from the current position. That penalty excludes seeker preparation. The training run completed 80 updates (2,073,600 arena steps). I selected update 20 (518,400 steps) on 48 validation layouts starting at 450000 for movement, sightings and balance. The final update had 34% hider confinement compared with 11% at update 20 on validation.

## Fresh test layouts

Identical 256 seeds starting at 470000. Percentages average over the search phase. Stationary means less than 0.01 units moved in 100 ms. Confined means the preceding two seconds of positions all lie within two units of the current position. Corners are areas beyond 7.5 units from the center on both axes. Sight changes count transitions between seeing and not seeing any opponent. Carries count grips during the entire episode in which a piece moved over one unit.

| Metric | Prior hiders | New hiders | Prior seekers | New seekers |
| --- | ---: | ---: | ---: | ---: |
| Stationary | 20.49% | 11.06% | 1.91% | 1.50% |
| Confined | 35.71% | 13.28% | 3.03% | 5.79% |
| In corners | 45.78% | 25.18% | 8.70% | 8.26% |
| Mean sight changes per dragon | 1.35 | 2.02 | 1.21 | 1.82 |
| Mean carries per dragon | 0.33 | 0.65 | 0.01 | 0.48 |

Hiders won 78 rounds versus 116 previously and stayed hidden 37.41% versus 48.55% of search time. The new pairing produces more encounters at a cost to hiding success. The comparison changes both teams, initialization, the confinement penalty and checkpoint selection, so it does not isolate the effect of demonstrations.

## Reproduction

Use the [training dependencies](README.md) from this directory. Intermediate checkpoints are ignored. The export replaces bootstrap.bin.

```sh
python bootstrap.py
node boot-eval.mjs boot-20
node boot-eval.mjs boot-80
node export-open.mjs boot-20 bootstrap.bin
python verify_open.py boot-20 bootstrap.bin
node boot-eval.mjs open.bin open.bin 256 470000
node boot-eval.mjs bootstrap.bin bootstrap.bin 256 470000
node --test open.test.mjs
```
