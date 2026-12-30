export default function BaseMesh({
  scale,
  position,
  singleLayerColor,
}: {
  scale: [number, number, number];
  position: [number, number, number];
  singleLayerColor?: string;
}) {
  return (
    <group position={position} scale={scale} castShadow receiveShadow>
      {/* First layer */}
      <group>
        <mesh position={[0, 0, -21]}>
          <boxGeometry args={[57, 1, 19]} />
          <meshStandardMaterial color={singleLayerColor ?? "#D3D3D3"} />
        </mesh>
        <mesh position={[0, 0, -2]}>
          <boxGeometry args={[19, 1, 19]} />
          <meshStandardMaterial color={singleLayerColor ?? "#D3D3D3"} />
        </mesh>
      </group>
      {/* Second layer */}
      {!singleLayerColor && (
        <group position={[0, -1, 0]}>
          <mesh position={[0, 0, -21]}>
            <boxGeometry args={[59, 1, 21]} />
            <meshStandardMaterial color="#D3D3D3" />
          </mesh>
          <mesh position={[0, 0, -2]}>
            <boxGeometry args={[21, 1, 21]} />
            <meshStandardMaterial color="#D3D3D3" />
          </mesh>
        </group>
      )}

      {/* Third Layer */}
      {!singleLayerColor && (
        <group position={[0, -2, 0]}>
          <mesh position={[0, 0, -21]}>
            <boxGeometry args={[61, 1, 23]} />
            <meshStandardMaterial color="#D3D3D3" />
          </mesh>
          <mesh position={[0, 0, -2]}>
            <boxGeometry args={[23, 1, 23]} />
            <meshStandardMaterial color="#D3D3D3" />
          </mesh>
        </group>
      )}
    </group>
  );
}
