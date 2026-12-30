"""Evaluate a Python policy, optionally with a streamed recording."""

from contextlib import ExitStack
from pathlib import Path

import gymnasium as gym


def evaluate(env_id, policy, *, seed=0, video=None, max_steps=None, **env_kwargs):
    """Evaluate a Python policy for one episode.

    Pass a registered env_id and a callable policy(obs, info) that returns
    one action. The seed selects the episode. Use max_steps to limit the
    number of decisions and env_kwargs to choose a color or role. To record
    the live 3D scene, install the video extra and pass an MP4 path as video.

    The result contains return (sum of rewards), seed, reason, time in
    simulated seconds, terminated and truncated.
    """
    mode = "rgb_array" if video is not None else None
    with gym.make(env_id, render_mode=mode, **env_kwargs) as env, ExitStack() as stack:
        obs, info = env.reset(seed=seed, options={"max_steps": max_steps})
        if video is not None:
            try:
                from imageio_ffmpeg import write_frames
            except ImportError as exc:
                raise RuntimeError("Install little-rl-worlds with the [video] extra.") from exc
            path = Path(video)
            path.parent.mkdir(parents=True, exist_ok=True)
            first = env.render()
            writer = write_frames(
                str(path), first.shape[1::-1], fps=env.unwrapped.video_fps,
                codec="libx264", quality=8, output_params=["-movflags", "+faststart"],
            )
            stack.callback(writer.close)
            next(writer)
            writer.send(first)
        total = 0.0
        while True:
            obs, reward, terminated, truncated, info = env.step(policy(obs, info))
            total += reward
            if video is not None:
                for frame in env.unwrapped._video_frames():
                    writer.send(frame)
            if terminated or truncated:
                return {
                    "return": total, "seed": info["seed"], "reason": info["reason"],
                    "time": info["time"], "terminated": terminated, "truncated": truncated,
                }
