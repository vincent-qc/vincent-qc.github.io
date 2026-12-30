import { OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useState } from "react";
import { useWindowSize } from "usehooks-ts";
import PostProcessing from "../shaders/PostProcessing";
import { Page, usePageStore } from "../stores/page.store";
import AboutScene from "./about/about";

const CONTACT_EFFECTS = ["normal", "ascii", "sketch", "glitch"] as const;

function Scene() {
  const unit = useWindowSize().width / 70;
  const page = usePageStore((state) => state.page);
  const [contactEffectIndex, setContactEffectIndex] = useState(0);

  useEffect(() => {
    if (page !== Page.CONTACT) return;

    let timeoutId: number;

    const scheduleNext = () => {
      const duration = 500 + 4000 * Math.random();
      timeoutId = window.setTimeout(() => {
        let index = -1;
        while (index === -1 || index === contactEffectIndex) {
          index = Math.random() > 0.8 ? 3 : Math.floor(Math.random() * 3);
        }
        setContactEffectIndex(index);
        scheduleNext();
      }, duration);
    };

    scheduleNext(); // Start the first cycle

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const effect =
    page === Page.CONTACT
      ? CONTACT_EFFECTS[contactEffectIndex]
      : page === Page.PROJECTS
        ? "ascii"
        : "normal";

  return (
    <div className="relative flex h-full w-full items-center justify-center p-4">
      <Canvas
        orthographic
        shadows
        camera={{
          position: [10, 10, 10],
          near: -2000,
        }}
        gl={{ alpha: true, antialias: true }}
        style={{ background: "transparent" }}
      >
        {/* Scene effects */}
        <OrbitControls
          maxPolarAngle={Math.PI / 2}
          maxAzimuthAngle={Math.PI / 2}
          minAzimuthAngle={0}
        />

        <PostProcessing effect={effect} />

        {/* Lighting */}
        <ambientLight intensity={0.6} />
        <directionalLight position={[100, 100, 0]} intensity={1.8} castShadow />
        <directionalLight position={[0, 100, 50]} intensity={1.8} />
        <pointLight position={[20, 20, 20]} intensity={1} decay={0.5} />

        {/* Scene */}
        <Suspense fallback={null}>
          <mesh scale={[unit, unit, unit]} receiveShadow>
            <AboutScene />
          </mesh>
        </Suspense>
      </Canvas>
    </div>
  );
}

export default Scene;
