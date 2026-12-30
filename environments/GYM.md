# Little RL Worlds

Little RL Worlds gives you three games for reinforcement learning (RL) in Python. You control one player through Gymnasium. A policy chooses that player's next action from what it observes. You can write the policy yourself, train one from rewards or record a game in 3D.

| Game | Your goal | Other players |
| --- | --- | --- |
| Ski Mountain | Reach the finish flags without falling into water. | You ski alone. |
| SF Circuit | Finish three laps ahead of the other kart. | A trained driver controls the other kart. |
| Campus Hide and Seek | Catch both hiders or collect flags as a hider. | Trained players fill the two remaining roles. |

## Install locally

Use Python 3.10 or later. Choose one installation method. Both commands include two optional extras. The `train` extra adds the training libraries and `video` adds the recording tools. For the base environments, omit the brackets and their contents.

If you have the wheel, run this command in the directory that contains it.

```sh
python -m pip install "./little_rl_worlds-0.1.0-py3-none-any.whl[train,video]"
```

If you have the source code, run this command at the repository root. Editable mode lets you test local source changes without a reinstall.

```sh
python -m pip install -e "./environments[train,video]"
```

On platforms with a compatible `nodejs-wheel-binaries` wheel, pip installs the simulator runtime. Python starts one worker per environment and reuses it across episodes. Training needs no npm setup, browser or separate server.

## Install after release

Once the package is available on the Python Package Index (PyPI), choose the command that matches your use case.

```sh
python -m pip install little-rl-worlds
python -m pip install "little-rl-worlds[train]"
python -m pip install "little-rl-worlds[train,video]"
```

## Play one episode

An episode is one game from reset to finish. The skier below launches at an angle of 36 degrees and then coasts. On seed 23, this policy reaches the finish in 4.2 simulated seconds. Other courses may require turns or extra pushes.

```python
import gymnasium as gym
import little_rl_worlds

with gym.make("LittleRLWorlds/Ski-v0") as env:
    obs, info = env.reset(seed=23)
    total = 0.0
    while True:
        obs, reward, terminated, truncated, info = env.step([0.2, 0, 0])
        total += reward
        if terminated or truncated:
            break
    print(info["reason"], info["time"], round(total, 3))
```

Expected output is `goal 4.2 0.811`. Each call to `step` applies one decision and returns the next observation, the reward for that decision, two end flags and a dictionary of details. The episode return is the sum of rewards.

- `terminated` means the player reached a game outcome, such as a finish or capture.
- `truncated` means a limit or an event outside the player's control ended the episode. For example, `reset(options={"max_steps": 100})` sets a limit of 100 decisions for one episode.
- `info["reason"]` gives the cause. `info["time"]` gives elapsed simulation time in seconds. After either flag, call `reset()` before the next step.

The `with` block closes the worker and any renderer. For a repeatable run, use the same seed, options and actions. The simulator uses the low 32 bits of the seed. A later `reset()` draws a new seed. To reproduce random actions as well, call `env.action_space.seed(23)` before sampling.

## Choose a game

`import little_rl_worlds` registers the three Gymnasium IDs. You can also import the classes directly. Each observation is a flat NumPy array of type `float32`. Ski and Circuit use continuous action spaces (`Box`). Campus accepts one integer from 0 through 9 (`Discrete(10)`).

| Gymnasium ID | Default constructor | Observation shape | Action |
| --- | --- | --- | --- |
| `LittleRLWorlds/Ski-v0` | `SkiEnv()` | `(727,)` | Heading, tilt and push in [−1, 1] |
| `LittleRLWorlds/Circuit-v0` | `CircuitEnv(color="blue")` | `(60,)` | Steering in [−1, 1], gas and brake in [0, 1] |
| `LittleRLWorlds/Campus-v0` | `CampusEnv(role="seeker")` | `(1692,)` | Route index |

For example, `gym.make("LittleRLWorlds/Circuit-v0", color="red")` gives you the red kart. You can override `color` for one race with `reset(options={"color": "blue"})`. Campus accepts `role` and `hider_index` the same way.

## Campus action masks

Each route index refers to the current set of paths. The action mask marks available paths with 1 and unused slots with 0. Read the new mask after every decision. This example controls the second hider.

```python
from little_rl_worlds import CampusEnv

with CampusEnv(role="hider", hider_index=1) as env:
    obs, info = env.reset(seed=42)
    env.action_space.seed(42)
    action = env.action_space.sample(mask=info["action_mask"])
    obs, reward, terminated, truncated, info = env.step(action)
    print(info["action_taken"], info["remapped"])
```

A policy that supports masks can use `env.unwrapped.action_masks()` during play. If an unmasked policy selects an unused slot, the environment takes the index modulo the number of available routes. The history records the route the player actually took.

## Train a policy

The `train` extra provides Proximal Policy Optimization (PPO), an algorithm that updates a policy from its experience. The example uses Stable-Baselines3 PPO for Ski and Circuit. Campus uses MaskablePPO from SB3-Contrib to exclude unavailable routes.

Run one short training and evaluation cycle for each game.

```sh
python -m little_rl_worlds.train --steps 64 --out models
```

The command trains three policies from scratch on the CPU. It writes `Ski.zip`, `Circuit.zip` and `Campus.zip` under `models/`, reloads each policy and plays one episode at the next seed. Each result reports the model path, actual training steps, return, time and end reason. A 64-step run checks the workflow. To compare policies, evaluate them on the same set of unseen seeds.

To train just one player, call `train_and_evaluate` with the game ID and player options. The trainer collects 64 decisions per batch and rounds the requested step count up to a full batch. The file name depends on the game alone. To keep both Campus policies, save the hider in a separate directory.

```python
from little_rl_worlds.train import train_and_evaluate

result = train_and_evaluate(
    "LittleRLWorlds/Campus-v0", role="hider", hider_index=1,
    steps=64, seed=41, out="hider",
)
print(result)
```

## Evaluate a policy

The `evaluate` function accepts a Python callable that takes `(obs, info)` and returns one action. This example tests the saved Circuit policy on a new track. It selects the policy's deterministic action at each step.

```python
from stable_baselines3 import PPO
from little_rl_worlds import evaluate

model = PPO.load("models/Circuit.zip", device="cpu")

def drive(obs, info):
    action, _ = model.predict(obs, deterministic=True)
    return action

result = evaluate("LittleRLWorlds/Circuit-v0", drive, seed=42)
print(result["return"], result["reason"])
```

For Campus, load the model with `sb3_contrib.MaskablePPO.load`. Pass `action_masks=info["action_mask"]` to `predict` along with `deterministic=True`.

## Record 3D video

The `video` extra includes the Python tools for recording. The renderer uses a local Chromium browser. If you do not have Chrome, install the headless browser once.

```sh
python -m playwright install --only-shell chromium
```

Pass an MP4 path to `evaluate` to record one episode. This example records the same run as the first example.

```python
from little_rl_worlds import evaluate

result = evaluate(
    "LittleRLWorlds/Ski-v0", lambda obs, info: [0.2, 0, 0],
    seed=23, video="ski.mp4",
)
print(result["reason"])
```

For all three games, add `--video` to the training command. The trainer records the evaluation after it reloads each policy. It saves each MP4 next to the corresponding model.

```sh
python -m little_rl_worlds.train --steps 64 --out recorded --video
```

The wheel includes the original 3D scenes, cameras and dragon model. The renderer draws the live positions of all players from the same simulation that produces the rewards. The encoder writes frames to disk at 30 frames per second for Ski and Circuit and 25 for Campus. Software rendering can take longer than the simulated episode.

For individual frames, request `render_mode="rgb_array"`. Each `uint8` frame has 704 rows, 768 columns and three color channels in red, green, blue order.

```python
from little_rl_worlds import CircuitEnv

with CircuitEnv(render_mode="rgb_array") as env:
    env.reset(seed=14)
    env.step([0, 1, 0])
    frame = env.render()
    print(frame.shape, frame.dtype)
```

Gymnasium's `RecordVideo` wrapper captures one frame per decision at 15, 30 or 4 frames per second for Ski, Circuit or Campus. Use `evaluate` for the full launch and the motion between route decisions.

## Game rules

### Ski Mountain

The first decision uses only the heading in `[heading, tilt, push]`. The angle is π times that value in radians, from +z toward +x. The launch covers two automatic strokes in one second (30 frames). Later decisions hold the tilt for two frames. A positive push requests a stroke on flat snow when the previous stroke ends. The decision that causes a fall includes the rest of the fall.

The first 704 values form an 8 × 8 map with 11 features per cell. They describe the terrain, forest boundaries, start, finish and changes in height. The next 16 describe the current cell, motion, slope, goal and walls. The last seven give the sine and cosine of the heading, the fraction of a stroke left, the stroke side, push availability, elapsed time divided by 60 and the launch indicator. No pretrained skier supplies the observation.

The reward sums all frame scores for the decision. Reaching the goal adds 1 point. A fall into water costs 1. Either event terminates the episode. Each second costs 0.045 points. Changes in tilt and roll rate, proximity to trees, impacts and wall contact also cost points. The 60-second limit truncates the episode and costs 20 points.

### SF Circuit

The rival uses the bundled neural driver for its color. The seed selects a track, grid position and one of seven themes. Each decision holds `[steering, gas, brake]` for six physics ticks at 180 ticks per second. The 60 sensors include motion, road geometry, the rival and bridge cues. The final six values hold the two previous commands after clipping, newest first.

The reward starts with distance gained along the track. Each second costs 2 points plus 24 times the fraction of wheels on grass. A wall or scenery impact costs 7 points. Kart impacts cost 2.25 each plus 4.5 per second of contact. Each finish earns 2 points. A strict win adds 5. If the rival finishes first, it continues to drive until your episode ends.

Your finish or stall terminates the episode. The stall counter increases when progress falls below 0.025 track units in a decision and resets otherwise. A stall costs 2 points at 35 consecutive decisions on pavement or 75 if any wheel is on grass. A rival stall or the 40-second limit truncates the episode.

### Campus Hide and Seek

The default seeker pursues two hiders. For a hider, choose `role="hider"` and `hider_index=0` or `1`. The other players use the bundled route policy for their roles. The simulator follows each route for 13 or 12 ticks in alternation at 50 ticks per second, about four decisions per second.

The first 540 values form ten rows of 54 route features. The first value of each row marks a valid choice. The remaining 1,152 values hold 16 records of 72 features each, with the newest record last and zero padding at the start. Each record ends with eight features of the previous route. The geometry matters because route indices change at each decision.

The seeker earns 3 points per capture and pays 0.1 per second. It also earns rewards for patrols and progress toward known hiders. A hider earns 3 per flag, pays 0.05 per active second and loses 2.5 on capture. Its reward also reflects progress toward the flag and distance from the seeker. Both roles incur costs for impacts, contact and slow or stalled movement.

A capture ends the controlled hider's episode on that decision, even if the other hider escapes. The seeker plays until both captures. The 60-second limit truncates any unfinished episode.
