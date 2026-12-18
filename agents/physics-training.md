# Learning to build cover

This is a proposed experiment. The current live checkpoint uses the earlier simulation. The first question is whether a hider learns to close a gap and stay out of sight when running away is also possible.

## Start with a test that can fail

Use one hider, one seeker, two fixed returns forming a pocket, one movable hedge and no stairs. Place the hedge near a gap and start the hider inside. Mirror, rotate and shift the setup. Vary the gap, hedge angle and spawn within feasible ranges. Avoid cases where the hedge already closes the gap. Give the hider six seconds to prepare and the seeker twelve seconds to search. Sample a patrol, an approach from either side, or a seeker that tries to push through.

Before training, compare a controller that closes and locks the gap with one that only dodges. Both must use normal physics inputs. If closing the gap does not improve hidden time on paired seeds, investigate the task geometry and seeker behavior before scaling training. Check that locked arrangements actually prevent passage and that a route around the barrier exists in some layouts.

## Use the deployed physics

- Run independent headless Node worlds from `little-worlds/physics.mjs`. Step 12 physics ticks per 100 ms decision. Keep one world alive for the whole episode and reset recurrent state on episode boundaries.
- Share the same sight test in training, evaluation and the viewer. Transform eye rays into each wall's local frame with its continuous yaw. Intersect the visible hedge dimensions including the leaves. Check height along the blocked interval. Keep the current 8.5-unit range. Test diagonal walls, corner seams, elevated sight and occlusion by the building.
- Add the same legal-action queries to the simulator and viewer. Define a single nearest grabbable object and expose its identifier. Keep a grip until explicit release or lock. Do not let hidden opponents leak through masks or search targets.
- Drive actors with a normalized two-axis velocity, signed turn while holding and a discrete interaction choice of no action, grab, release, lock or unlock. Mask unavailable choices. Apply simultaneous requests with a seeded rotating tie breaker.
- Bridge batched Node workers to a PyTorch learner over local pipes. Measure end-to-end steps per second including policy sampling and updates before picking a training budget. Keep trajectories, checkpoints and scripts under `agents/`.

## Train in stages

1. **Learn the controls.** Generate short successful grip, drag, turn, release and lock examples through physics, including recoveries after misses. Pretrain the action heads by imitation. Hold out rotations and start distances. Label this as demonstration-assisted learning.
2. **Learn when to build.** Run recurrent PPO on the gap task. Start with the wall within reach, then sample progressively farther positions and larger rotations. Include cases where leaving the wall alone is best. Give no points for a grab, a join or a lock.
3. **Learn to cooperate.** Move to two hiders and one seeker with two gaps. Use a shared hider policy with separate memory per dragon and a team critic that sees all objects and actors during training. Mix earlier scenarios into each batch.
4. **Learn counterplay.** Train seekers on prepared forts with one stair and a reachable approach. Then run 2v2 self-play on the full square with movable stairs and randomized fixed obstacles. Mix recent opponents, older frozen checkpoints and scripted opponents. Freeze the opposing side during each rollout. Keep the best validated policies for each role independently.

For each actor, encode visible objects with a shared small MLP using relative position, velocity, dimensions, orientation, type, lock and grip status. Pool entities by type and feed a 64-unit GRU with the pooled features, own velocity, height, phase, time remaining and previous action. Use one actor per team. Discard the full-state critics at export. Start with 32 environments, 128 decisions per rollout, 32-step recurrent sequences, discount 0.997, GAE 0.95, clip 0.2 and four epochs. These are starting settings to test.

During search, give hiders the fraction of hiders unseen and seekers its complement. Give zero reward during preparation and keep advantages flowing across the phase boundary. Avoid movement bonuses that punish waiting behind cover. Monitor stalls and reversals separately.

## Decide what earned the improvement

Use separate seed pools for training, model selection and final reporting. Run three training seeds and at least 256 paired test layouts with the same opponent pool. Include a fresh set of rotated layouts and fixed obstacles. Report mean hidden time, team wins, time to first sighting, successful breaches and the fraction of rounds with a newly closed gap that stayed closed for two seconds. A closed gap means the seeker can no longer pass at ground level, measured with its collision radius.

Compare full controls with the same checkpoint evaluated with grabbing disabled, then with locking disabled, then with all movable hedges frozen. Also train a movement-only baseline to distinguish acquired skill from dependence on a missing action at evaluation. Report paired differences with bootstrap intervals. Advance from the first gap experiment only if the hidden-time gain over the movement-only baseline is positive on held-out layouts and the gain shrinks when wall movement is disabled. Track performance on open maps to catch overfitting to the pocket.
