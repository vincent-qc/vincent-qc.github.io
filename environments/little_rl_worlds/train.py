"""Train, save, reload and evaluate a small PPO policy with the train extra."""

import argparse
from pathlib import Path

import gymnasium as gym
from sb3_contrib import MaskablePPO
from stable_baselines3 import PPO

from . import CampusEnv, evaluate


def train_and_evaluate(env_id, *, steps=1024, seed=0, out="models", video=False, **env_kwargs):
    """Train a PPO policy, save it, reload it and evaluate it at seed + 1.

    The trainer rounds steps up to a multiple of 64. Campus uses MaskablePPO
    for its variable route choices. Pass environment options such as role or
    color by keyword. The model path is out/<game>.zip. A repeat run replaces
    the file. Set video=True to save the evaluation as out/<game>.mp4.

    The result adds the model path and actual step count to the fields
    from little_rl_worlds.evaluate.
    """
    if steps < 1:
        raise ValueError("steps must be positive")
    with gym.make(env_id, **env_kwargs) as env:
        masked = isinstance(env.unwrapped, CampusEnv)
        algorithm = MaskablePPO if masked else PPO
        model = algorithm(
            "MlpPolicy", env, device="cpu", seed=seed, n_steps=64, batch_size=32,
            n_epochs=4, verbose=0,
        )
        model.learn(total_timesteps=steps)
        path = Path(out) / f"{env.spec.name}.zip"
        path.parent.mkdir(parents=True, exist_ok=True)
        model.save(path)

    restored = algorithm.load(path, device="cpu")

    def predict(obs, info):
        kwargs = {"action_masks": info["action_mask"]} if masked else {}
        return restored.predict(obs, deterministic=True, **kwargs)[0]

    movie = path.with_suffix(".mp4") if video else None
    result = evaluate(env_id, predict, seed=seed + 1, video=movie, **env_kwargs)
    return {"model": str(path), "steps": model.num_timesteps, **result}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--steps", type=int, default=1024)
    parser.add_argument("--out", type=Path, default=Path("models"))
    parser.add_argument("--video", action="store_true", help="Record each evaluation as MP4.")
    args = parser.parse_args()
    for name in ("Ski", "Circuit", "Campus"):
        print(train_and_evaluate(f"LittleRLWorlds/{name}-v0", **vars(args)))
