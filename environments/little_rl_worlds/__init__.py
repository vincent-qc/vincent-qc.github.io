"""Import this package to register the three LittleRLWorlds Gymnasium IDs."""

import gymnasium as gym
from gymnasium import spaces
import numpy as np

from ._worker import Worker
from ._evaluation import evaluate

__all__ = ["SkiEnv", "CircuitEnv", "CampusEnv", "evaluate"]


class _Simulation(gym.Env):
    metadata = {"render_modes": ["rgb_array"]}

    def __init__(self, name, width, actions, render_mode=None, **defaults):
        if render_mode not in (None, "rgb_array"):
            raise ValueError("Use render_mode=None or 'rgb_array'.")
        self.render_mode = render_mode
        self.metadata = dict(self.metadata, render_fps={"ski": 15, "circuit": 30, "campus": 4}[name])
        self.video_fps = 25 if name == "campus" else 30
        self._renderer = None
        self.observation_space = spaces.Box(-np.inf, np.inf, (width,), np.float32)
        self.action_space = actions
        self._name = name
        self._defaults = self._validate(**defaults)
        self._worker = None
        self._active = False

    def _validate(self):
        return {}

    def reset(self, *, seed=None, options=None):
        """Start an episode and return (observation, info).

        The simulator uses the low 32 bits of seed. If you omit seed, Gymnasium's
        random generator supplies a new one. The options dictionary can set a
        positive max_steps limit for this episode. Circuit also accepts color.
        Campus accepts role and hider_index.
        """
        super().reset(seed=seed)
        options = dict(options or {})
        limit = options.pop("max_steps", None)
        if limit is not None and (type(limit) is not int or limit < 1):
            raise ValueError("max_steps must be a positive integer")
        settings = self._validate(**(self._defaults | options))
        # Preserve native map seeds. Later unseeded episodes follow Gym's RNG.
        self._seed = int(self.np_random.integers(2**32)) if seed is None else int(seed) % 2**32
        self._steps = 0
        self._limit = limit
        if self._worker is None:
            self._worker = Worker(self._name)
        self._poses = []
        self._rgb = None
        obs, _, _, _, info = self._request(
            seed=self._seed, options=settings, render=bool(self.render_mode)
        )
        self._theme = info.get("theme", "")
        return obs, info

    def step(self, action):
        """Apply one decision and return (obs, reward, terminated, truncated, info).

        The observation is a flat float32 array. The reward covers every physics
        tick in this decision. Check info["reason"] for the outcome. Call reset()
        after a terminal outcome or truncation before you take another step.
        """
        if not self._active:
            raise gym.error.ResetNeeded("Call reset() before the next step.")
        if isinstance(self.action_space, spaces.Box):
            action = np.asarray(action, dtype=np.float32)
            if action.shape != self.action_space.shape or not np.isfinite(action).all():
                raise ValueError(f"Expected a finite action of shape {self.action_space.shape}")
            action = action.clip(self.action_space.low, self.action_space.high).tolist()
        else:
            if not self.action_space.contains(action):
                raise ValueError(f"Expected an action in {self.action_space}")
            action = int(action)
        self._steps += 1
        return self._request(action=action)

    def _request(self, **message):
        try:
            result = self._worker.request(**message)
            if self.render_mode:
                self._poses.extend(result.pop())
            raw, reward, terminated, truncated, info = result
            obs = np.asarray(raw, dtype=np.float32)
            if obs.shape != self.observation_space.shape or not np.isfinite(obs).all():
                raise RuntimeError("Invalid observation from simulator")
            if not terminated and not truncated and self._steps == self._limit:
                truncated = True
                info["reason"] = "step_limit"
            info["seed"] = self._seed
            self._active = not (terminated or truncated)
            return obs, float(reward), terminated, truncated, info
        except BaseException:
            self.close()
            raise

    def render(self):
        """Return a (704, 768, 3) uint8 RGB frame in rgb_array mode, else None.

        The video extra draws the current state without advancing the simulator.
        """
        if not self.render_mode:
            return None
        if self._worker is None:
            raise gym.error.ResetNeeded("Call reset() before render().")
        if self._rgb is None:
            if self._renderer is None:
                from ._render import Renderer
                self._renderer = Renderer()
            try:
                self._renderer.start_episode(self._name, self._seed, self._theme, self._poses[0])
            except BaseException:
                self._renderer.close()
                self._renderer = None
                raise
        if self._poses:
            self._rgb = self._renderer.draw(self._poses)
            self._poses.clear()
        return self._rgb.copy()

    def _video_frames(self):
        # Capture intermediate simulator poses, including the full launch.
        # Campus uses every second 50 Hz tick across alternating 13/12-tick decisions.
        start = 0
        for i, pose in enumerate(self._poses):
            last = not self._active and i + 1 == len(self._poses)
            if self._name == "campus" and pose["ticks"] % 2 and not last:
                continue
            self._rgb = self._renderer.draw(self._poses[start:i + 1])
            start = i + 1
            yield self._rgb
        del self._poses[:start]

    def close(self):
        """Release the simulation worker and any browser. Repeated calls are safe."""
        self._active = False
        if self._worker is not None:
            self._worker.close()
            self._worker = None
        if self._renderer is not None:
            self._renderer.close()
            self._renderer = None


class SkiEnv(_Simulation):
    """Ski alone from the start to the finish flags.

    Pass [heading, tilt, push] in [-1, 1]. The first decision uses only the
    heading, in units of pi radians. Later decisions use tilt and request a
    stroke for positive push values. The observation contains 704 map values
    and 23 state values. Set render_mode="rgb_array" for 3D frames.
    """

    def __init__(self, *, render_mode=None):
        super().__init__("ski", 64 * 11 + 23, spaces.Box(-1.0, 1.0, (3,)), render_mode)


class CircuitEnv(_Simulation):
    """Race three laps against the other color's bundled neural driver.

    Choose color="blue" (default) or "red". Pass [steering, gas, brake] at
    30 decisions per simulated second. Steering ranges from -1 to 1 and both
    pedals range from 0 to 1. The last six of 60 sensors hold the two most
    recent clipped commands. Set render_mode="rgb_array" for 3D frames.
    """

    def __init__(self, *, color="blue", render_mode=None):
        actions = spaces.Box(np.array([-1, 0, 0], np.float32), np.ones(3, np.float32))
        super().__init__("circuit", 60, actions, render_mode, color=color)

    def _validate(self, color):
        if color not in ("blue", "red"):
            raise ValueError("color must be 'blue' or 'red'")
        return {"color": color}


class CampusEnv(_Simulation):
    """Choose routes as the seeker or as one of two hiders.

    Choose role="seeker" (default) or "hider". For a hider, hider_index
    selects player 0 (default) or 1. The other players use the bundled route
    policy. Select a valid index from info["action_mask"] each decision.
    The observation contains ten route rows and 16 history records, all
    flattened into 1,692 values. Set render_mode="rgb_array" for 3D frames.
    """

    def __init__(self, *, role="seeker", hider_index=0, render_mode=None):
        super().__init__(
            "campus", 10 * 54 + 16 * 72, spaces.Discrete(10), render_mode,
            role=role, hider_index=hider_index,
        )

    def _validate(self, role, hider_index):
        if role not in ("seeker", "hider"):
            raise ValueError("role must be 'seeker' or 'hider'")
        if type(hider_index) is not int or hider_index not in (0, 1):
            raise ValueError("hider_index must be 0 or 1")
        return {"role": role, "hider_index": hider_index}

    def _request(self, **message):
        obs, reward, terminated, truncated, info = super()._request(**message)
        self._mask = obs[:540:54].astype(bool)
        info["action_mask"] = self._mask.astype(np.int8)
        return obs, reward, terminated, truncated, info

    def action_masks(self) -> np.ndarray:
        """Return a Boolean array of length ten for the current route choices.

        True marks a valid index. Use the int8 copy in info["action_mask"]
        with action_space.sample(mask=...). The mask can change at every step.
        """
        if not self._active:
            raise gym.error.ResetNeeded("Call reset() to get a live action mask.")
        return self._mask.copy()


gym.register(id="LittleRLWorlds/Ski-v0", entry_point=SkiEnv)
gym.register(id="LittleRLWorlds/Circuit-v0", entry_point=CircuitEnv)
gym.register(id="LittleRLWorlds/Campus-v0", entry_point=CampusEnv)
