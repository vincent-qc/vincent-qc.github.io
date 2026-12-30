import {
  Color, DataTexture, DepthTexture, LinearFilter, Matrix4, MeshBasicMaterial,
  RepeatWrapping, Scene, ShaderMaterial, SRGBColorSpace, Vector2, WebGLRenderTarget,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { random } from '../../../../environments/lib/util/random.mjs'
import contours from './contours.frag?raw'
import paint from './paint.frag?raw'
import glazing from './glazing.frag?raw'

// Independent repeatable noise channels for paper, pen pressure and pigment.
function paperGrain() {
  const rand = random(913)
  const bytes = Uint8Array.from({ length: 256 * 256 * 4 }, () => rand() * 256)
  const texture = new DataTexture(bytes, 256, 256)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

// Draw only the special surfaces in a second pass. Black with finite depth
// protects fine details. The red channel identifies siding and glass finishes.
// The proxies share geometry and skeletons but never reparent the originals.
function specialSurfaces(scene, name, materials) {
  const { fine, glass, missionBayGlass, siding, archGlass } = materials
  const mask = new Scene()
  mask.background = new Color(0)
  const parts = []
  function include(source, material) {
    if (!source.isMesh) return
    const mesh = source.clone(false)
    mesh.material = material
    mesh.matrixAutoUpdate = false
    mask.add(mesh)
    parts.push({ source, mesh })
  }
  scene.traverse(object => {
    if (object.isSkinnedMesh && object.name === 'Dragon') {
      object.traverse(part => include(part, fine))
    }
    const mat = object.material
    if (name === 'circuit' && object.name === 'House paint') include(object, siding)
    if (name === 'circuit' && object.name === 'Lantern glass') include(object, materials.lanternGlass)
    if (name === 'circuit' && object.name === 'House glass') include(object, archGlass)
    if (name === 'circuit' && object.name === 'Transamerica glass') include(object, glass)
    if (name === 'circuit' && object.name === 'Mission Bay glass') include(object, missionBayGlass)
    // Only group zero of the flush MB1/MB2 shells contains windows.
    if (name === 'circuit' && object.name === 'Mission Bay facade') include(object, [missionBayGlass])
    if (name !== 'campus' || !mat?.isMeshStandardMaterial || !mat.transparent) return
    if (mat.isMeshPhysicalMaterial || (mat.vertexColors && mat.opacity === 0.6)) include(object, glass)
  })
  return () => {
    // Follow live poses, hidden stair variants and halls that swap each round.
    for (const { source, mesh } of parts) {
      let parent = source
      while (parent && parent.visible) parent = parent.parent
      mesh.visible = !parent
      if (mesh.visible) mesh.matrix.copy(source.matrixWorld)
    }
    return mask
  }
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`

export function createDaylight(renderer) {
  const image = new WebGLRenderTarget(1, 1, {
    samples: Math.min(4, renderer.capabilities.maxSamples),
    depthTexture: new DepthTexture(1, 1),
    colorSpace: SRGBColorSpace,
  })
  const marks = new WebGLRenderTarget(1, 1, { depthBuffer: false })
  const details = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1) })
  const masks = new WeakMap()
  const grain = paperGrain()
  const size = new Vector2()
  const uniforms = {
    source: { value: image.texture },
    zBuffer: { value: image.depthTexture },
    detailDepth: { value: details.depthTexture },
    surfaces: { value: details.texture },
    edges: { value: marks.texture },
    grain: { value: grain },
    resolution: { value: size },
    pixelSize: { value: 1 },
    span: { value: 1 },
    density: { value: 1 },
    toWorld: { value: new Matrix4() },
    campus: { value: false },
    snow: { value: false },
    circuit: { value: false },
  }
  const fine = new MeshBasicMaterial({ color: 0 })
  function glassMaterial({ missionBay = false, paneUV = false, lantern = false } = {}) {
    return new ShaderMaterial({
      uniforms: { ...uniforms, missionBay: { value: missionBay }, lantern: { value: lantern } },
      vertexShader: /* glsl */ `
        varying vec3 p;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.);
          p = ${paneUV ? 'vec3(uv, 0.)' : 'world.xyz'};
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: glazing,
    })
  }
  // Mission Bay already has modeled floor bands and vertical posts.
  const materials = {
    fine,
    glass: glassMaterial(),
    missionBayGlass: glassMaterial({ missionBay: true }),
    archGlass: glassMaterial({ paneUV: true }),
    lanternGlass: glassMaterial({ paneUV: true, lantern: true }),
    siding: new MeshBasicMaterial({ color: new Color(0.8, 0, 0) }),
  }
  function pass(fragmentShader) {
    return new ShaderMaterial({
      uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false,
    })
  }
  const outline = pass(contours)
  const color = pass(paint)
  const quad = new FullScreenQuad(outline)
  return {
    resize(width, height) {
      // Supersample fine lines on small previews, cap fill cost on large screens.
      const density = devicePixelRatio < 1.5 ? 2 * devicePixelRatio : devicePixelRatio
      const ratio = Math.min(Math.max(2, density), Math.sqrt(2800000 / (width * height)))
      renderer.setDrawingBufferSize(width, height, ratio)
      renderer.getDrawingBufferSize(size)
      for (const target of [image, marks, details]) target.setSize(size.x, size.y)
      uniforms.density.value = ratio
    },
    render({ scene, name }, camera) {
      renderer.setRenderTarget(image)
      renderer.render(scene, camera)
      uniforms.toWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
      uniforms.span.value = camera.far - camera.near
      uniforms.pixelSize.value = (camera.top - camera.bottom) / (camera.zoom * size.y)
      uniforms.campus.value = name === 'campus'
      uniforms.snow.value = name === 'ski'
      uniforms.circuit.value = name === 'circuit'
      if (!masks.has(scene)) {
        masks.set(scene, specialSurfaces(scene, name, materials))
        // A new course replaces the island and its glass inside the same scene.
        if (name === 'circuit') {
          const invalidate = () => {
            masks.delete(scene)
            scene.removeEventListener('childremoved', invalidate)
          }
          scene.addEventListener('childremoved', invalidate)
        }
      }
      renderer.setRenderTarget(details)
      renderer.render(masks.get(scene)(), camera)
      renderer.setRenderTarget(marks)
      quad.material = outline
      quad.render(renderer)
      renderer.setRenderTarget(null)
      quad.material = color
      quad.render(renderer)
    },
    dispose() {
      for (const resource of [
        image, marks, details, ...Object.values(materials), quad, outline, color, grain,
      ]) {
        resource.dispose()
      }
    },
  }
}
