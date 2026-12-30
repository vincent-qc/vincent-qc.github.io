import * as T from 'three'
import { createRoot, extend } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import Hall from '../../../old/src/scenes/about/hammerschlag/hammerschlag'
import { batch } from '../../lib/visualization/batch.js'

// Use the existing R3F model with the same WebGL context as the map.
extend({
  ColorManagement: T.ColorManagement,
  Mesh: T.Mesh,
  Group: T.Group,
  BoxGeometry: T.BoxGeometry,
  ExtrudeGeometry: T.ExtrudeGeometry,
  CylinderGeometry: T.CylinderGeometry,
  MeshStandardMaterial: T.MeshStandardMaterial,
  MeshPhysicalMaterial: T.MeshPhysicalMaterial,
})

// Bake the portfolio hall into one opaque mesh for either campus renderer.
export function addHamerschlag(
  scene,
  renderer,
  position,
  scale,
  { onReady, singleLayerColor } = {},
) {
  function CampusModel() {
    const hall = useRef()
    useLayoutEffect(() => {
      const model = hall.current.clone()
      batch(model)
      scene.add(model)
      renderer.shadowMap.needsUpdate = true
      onReady?.()
    }, [])
    return (
      <group ref={hall}>
        <Hall
          position={position}
          scale={scale}
          singleLayerColor={singleLayerColor}
        />
      </group>
    )
  }
  const root = createRoot(renderer.domElement)
  root.configure({
    gl: renderer,
    frameloop: 'never',
    dpr: renderer.getPixelRatio(),
    // Preserve the host renderer’s shadow texture format and canvas size.
    shadows: { type: renderer.shadowMap.type },
    size: {
      width: renderer.domElement.clientWidth,
      height: renderer.domElement.clientHeight,
      top: 0,
      left: 0,
    },
    flat: true,
  })
  root.render(<CampusModel />)
  return root
}
