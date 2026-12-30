"""Offscreen WebGL for the same poses that produced the Gym transition."""

import base64
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from pathlib import Path
from urllib.parse import urlsplit

import numpy as np

ASSETS = Path(__file__).with_name("assets")
WIDTH, HEIGHT = 768, 704


class Renderer:
    def __init__(self):
        # Playwright's synchronous driver owns an event loop. Isolate it from
        # notebooks and from other environments in the same Python process.
        self._thread = ThreadPoolExecutor(max_workers=1)
        self._driver = self._browser = self._page = None

    def _start(self):
        try:
            from playwright.sync_api import sync_playwright, Error
        except ImportError as exc:
            raise RuntimeError("Install little-rl-worlds with the [video] extra.") from exc
        self._driver = sync_playwright().start()
        chromium = self._driver.chromium
        args = ["--enable-unsafe-swiftshader", "--disable-background-networking"]
        try:
            self._browser = chromium.launch(args=args)
        except Error as error:
            try:
                self._browser = chromium.launch(channel="chrome", args=args)
            except Error:
                raise RuntimeError(
                    "Cannot start Chromium. Run python -m playwright install --only-shell chromium."
                ) from error

    def start_episode(self, name, seed, theme, initial):
        self._thread.submit(self._load, name, seed, theme, initial).result()

    def _load(self, name, seed, theme, initial):
        if self._browser is None:
            self._start()
        if self._page is not None:
            self._page.close()
        page = self._page = self._browser.new_page(viewport={"width": WIDTH, "height": HEIGHT})
        script = "layout.js" if name == "campus" else "view.js"
        files = {
            f"/{name}/index.html": "text/html",
            f"/{name}/{script}": "application/javascript",
            "/body.glb": "model/gltf-binary",
        }

        # Serve only packaged resources. No HTTP listener or network access.
        def serve(route):
            path = urlsplit(route.request.url).path
            if path in files:
                route.fulfill(path=ASSETS / path[1:], content_type=files[path])
            else:
                route.abort()

        page.route("**/*", serve)
        page.add_init_script("window.littleRLWorldsCapture = " + json.dumps({"initial": initial}))
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(f"https://little-rl-worlds.invalid/{name}/index.html?embed=1&seed={seed}&theme={theme}")
        ready = "window.littleRLWorldsCapture.draw"
        if name == "campus":
            ready += " && window.littleRLWorldsCapture.hall"
        try:
            page.wait_for_function(f"() => !!({ready})", timeout=30000)
        except Exception as exc:
            raise RuntimeError(f"Could not load {name} WebGL scene. {' '.join(errors)}") from exc

    def draw(self, poses):
        data = self._thread.submit(self._page.evaluate, """poses => {
            window.littleRLWorldsCapture.draw(poses)
            return document.querySelector('canvas').toDataURL('image/png').split(',')[1]
        }""", poses).result()
        from PIL import Image
        with Image.open(BytesIO(base64.b64decode(data))) as image:
            return np.array(image.convert("RGB"))

    def _close(self):
        try:
            if self._browser:
                self._browser.close()
        finally:
            if self._driver:
                self._driver.stop()

    def close(self):
        try:
            self._thread.submit(self._close).result()
        finally:
            self._thread.shutdown()
