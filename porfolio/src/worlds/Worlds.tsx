import { useEffect, useRef } from "react";
import { islandDelay } from "../styles/motion";

// Register while the text animates. The worker only handles versioned 3D files.
async function registerCache() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  try {
    const worker = navigator.serviceWorker;
    await worker.register("/island-cache.js", { updateViaCache: "none" });
    if (!worker.controller) {
      await new Promise<void>(resolve => {
        worker.addEventListener("controllerchange", () => resolve(), { once: true });
      });
    }
  } catch {
    // Storage restrictions should never prevent the normal network load.
  }
}

// Give the worker a short head start without blocking a fresh visit indefinitely.
function prepareCache() {
  return Promise.race([registerCache(), new Promise(resolve => setTimeout(resolve, 200))]);
}

const islandWidth = getComputedStyle(document.documentElement).getPropertyValue("--breakpoint-island").trim();
const desktop = matchMedia(`(min-width: ${islandWidth})`);
let cacheReady = desktop.matches ? prepareCache() : undefined;

const islands = {
  "who am i": ["campus", "CMU Hide and Seek"],
  "my work": ["circuit", "SF Circuit"],
  writings: ["ski", "Ski Mountain"],
} as const;

export default function Worlds({ section }: { section: keyof typeof islands }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, title] = islands[section];

  useEffect(() => {
    // Start the clock with the text, before loading the viewer or its assets.
    const revealAt = performance.now() + islandDelay * 1000;
    const element = canvas.current!;
    let cancelled = false;
    let dispose: (() => void) | undefined;

    // Skip the 3D bundle entirely on the text-only layout.
    async function load() {
      if (!desktop.matches) return;
      desktop.removeEventListener("change", load);
      cacheReady ??= prepareCache();
      await cacheReady;
      if (cancelled) return;
      import("./viewer.js").then(({ mount }) => {
        if (!cancelled) dispose = mount(element, revealAt);
      }).catch((error) => console.warn("Unable to display the islands", error));
    }
    desktop.addEventListener("change", load);
    load();
    return () => {
      cancelled = true;
      desktop.removeEventListener("change", load);
      dispose?.();
    };
  }, []);

  return (
    <div className="island-panel">
      <canvas
        ref={canvas}
        data-world={world}
        role="img"
        aria-label={title + ". Drag to orbit, scroll to zoom, right-drag to pan."}
        className="invisible data-[revealed]:visible block h-full! w-full! data-[interactive]:cursor-grab data-[interactive]:active:cursor-grabbing"
      />
    </div>
  );
}
