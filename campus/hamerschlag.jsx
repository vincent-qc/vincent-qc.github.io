import * as T from 'three'
import { createRoot, extend } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import Hall from '../old/src/scenes/about/hammerschlag/hammerschlag'
import { batch } from '../little-worlds/batch.js'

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
export function addHamerschlag(scene, renderer, position, scale, onReady) {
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
        <Hall position={position} scale={scale} />
      </group>
    )
  }
  const root = createRoot(renderer.domElement)
  root.configure({
    gl: renderer,
    frameloop: 'never',
    dpr: renderer.getPixelRatio(),
    shadows: true,
    flat: true,
  })
  root.render(<CampusModel />)
}
