"""Line-delimited request/response transport for a single simulator."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import weakref


def _node() -> str:
    try:
        from nodejs_wheel.executable import ROOT_DIR
    except ImportError:
        pass
    else:
        # nodejs_wheel.node() waits for completion. Use the same binary with
        # Popen so this process can serve many decisions and episodes.
        binary = Path(ROOT_DIR) / ("node.exe" if os.name == "nt" else "bin/node")
        if binary.is_file():
            return str(binary)
    system = shutil.which("node")
    if system:
        return system
    raise RuntimeError(
        "No simulator runtime found. Run python -m pip install "
        "'nodejs-wheel-binaries>=22.13.1,<25' "
        "or put Node.js 22.13+ on PATH."
    )


def _stop(process):
    try:
        process.stdin.close()
    except BrokenPipeError:
        pass
    try:
        process.wait(timeout=2)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()
    finally:
        process.stdout.close()


class Worker:
    def __init__(self, name):
        root = Path(__file__).resolve().parent
        # Installed package data or the original tree for editable installs.
        runtime = root / "runtime"
        if not runtime.is_dir():
            runtime = root.parent
        script = runtime / "lib" / "sim" / "worker.mjs"
        self.process = subprocess.Popen(
            [_node(), str(script), name],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
        )
        self.close = weakref.finalize(self, _stop, self.process)

    def request(self, **message):
        try:
            self.process.stdin.write(json.dumps(message, allow_nan=False) + "\n")
            self.process.stdin.flush()
            line = self.process.stdout.readline()
            if line:
                return json.loads(line)
        except BrokenPipeError:
            pass
        self.close()
        raise RuntimeError(
            f"Simulator exited with status {self.process.returncode}. "
            "Check the error above and the nodejs-wheel-binaries installation."
        )
