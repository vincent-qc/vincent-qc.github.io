import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Vector2 } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import vertexShader from "./common.vert?raw";
import ascii from "./ascii.frag?raw";
import sketch from "./sketch.frag?raw";
import glitch from "./glitch.frag?raw";

const fragments = { ascii, sketch, glitch };
type Effect = "normal" | keyof typeof fragments;

export default function PostProcessing({ effect }: { effect: Effect }) {
  const { gl, scene, camera, size } = useThree();
  const time = useRef(0);

  // All effects read the same transparent render target. Keep only the
  // selected pass active, and let Fiber draw the unfiltered scene directly.
  const pipeline = useMemo(() => {
    if (effect === "normal") return null;
    const composer = new EffectComposer(gl);
    const render = new RenderPass(scene, camera);
    render.clearAlpha = 0;
    const pass = new ShaderPass({
      vertexShader,
      fragmentShader: fragments[effect],
      uniforms: {
        tDiffuse: { value: null },
        uResolution: { value: new Vector2() },
        uCharSize: { value: 4 },
        uThreshold: { value: 0.075 },
        uLineWidth: { value: 0.5 },
        uMinNeighbors: { value: 5 },
        uIntensity: { value: 0.6 },
        uTime: { value: 0 },
      },
    });
    composer.addPass(render);
    composer.addPass(pass);
    return { composer, pass };
  }, [gl, camera, scene, effect]);

  useEffect(() => {
    if (!pipeline) return;
    pipeline.composer.setSize(size.width, size.height);
    pipeline.pass.uniforms.uResolution.value.set(size.width, size.height);
  }, [pipeline, size]);

  useEffect(() => {
    return () => {
      pipeline?.pass.dispose();
      pipeline?.composer.dispose();
    };
  }, [pipeline]);

  useFrame((_, delta) => {
    if (!pipeline) return;
    if (effect === "glitch") {
      time.current += delta;
      pipeline.pass.uniforms.uTime.value = time.current;
    }
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.clear();
    pipeline.composer.render();
    gl.autoClear = autoClear;
  }, pipeline ? 1 : -999);

  return null;
}
