# Little RL Worlds

Little RL Worlds lets you control one player in three Gymnasium games. Ski to the finish flags, race another kart for three laps or play hide and seek on campus. Python drives the same simulations as the portfolio. You can train without a browser and record the resulting policy in the original 3D scene.

[Python guide](GYM.md) · [Game rules](GYM.md#game-rules) · [Campus action masks](GYM.md#campus-action-masks) · [Video setup](GYM.md#record-3d-video)

## Run from source

Use Python 3.10 or later. Run these commands from the repository root. The first command installs the environments, their runtime and the optional training and video tools. The second trains each player for 64 decisions, saves the models and evaluates them after a reload.

```sh
python -m pip install -e "./environments[train,video]"
python -m little_rl_worlds.train --steps 64 --out models
```

The trainer uses Proximal Policy Optimization (PPO). This short run checks that training works. The [installation guide](GYM.md#install-locally) also covers the local wheel. The base install command is `python -m pip install little-rl-worlds`.

## Try a game

Import `little_rl_worlds` to register all three games. Each call to `step` applies one decision. The example below drives the blue kart against the bundled red driver.

```python
import gymnasium as gym
import little_rl_worlds

with gym.make("LittleRLWorlds/Circuit-v0") as env:
    obs, info = env.reset(seed=14)
    obs, reward, terminated, truncated, info = env.step([0, 1, 0])
    print(obs.shape, info["progress"])
```

| Gymnasium ID | Default player | Actions |
| --- | --- | --- |
| [`LittleRLWorlds/Ski-v0`](GYM.md#ski-mountain) | Skier | Launch heading, then tilt and push |
| [`LittleRLWorlds/Circuit-v0`](GYM.md#sf-circuit) | Blue kart | Steering, gas and brake |
| [`LittleRLWorlds/Campus-v0`](GYM.md#campus-hide-and-seek) | Seeker | One of up to ten routes |

## Record an episode

If you do not have Chrome, install the headless Chromium browser once.

```sh
python -m playwright install --only-shell chromium
```

Use `--video` to save each evaluation as an MP4 next to its model. To record a policy you already have, pass it to [`evaluate`](GYM.md#evaluate-a-policy) with a video path.

```sh
python -m little_rl_worlds.train --steps 64 --out recorded --video
```

## Build the distribution

Run `python -m pip install build` and `python -m build environments` from the repository root. The source archive and wheel appear in `environments/dist/`.

The [package manifest](pyproject.toml) lists the simulation modules and policies loaded by the Node worker. Keep it in sync with imports under each game’s `sim/` folder. The portfolio builds the current scenes from `visualization/`. The Python renderer loads the original browser bundles and notices in [assets](little_rl_worlds/assets/), including the dragon model shared with the site. Keep the Circuit-v0 layouts aligned with those bundles when editing the website’s waterfront layout.
