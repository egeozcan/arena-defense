// The same warm key and cool rim light the icon bake and the live garage model.
export function VehicleLighting({ shadows = false }: { shadows?: boolean }) {
  return (
    <>
      <ambientLight intensity={0.28} />
      <hemisphereLight args={['#e3f4ff', '#bd987b', 0.79]} />
      <directionalLight
        position={[-3, 10, 4.5]}
        color="#fff4dd"
        intensity={3.25}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={7}
        shadow-camera-bottom={-5}
        shadow-bias={-0.00015}
        shadow-normalBias={0.012}
        shadow-radius={3.5}
      />
      <directionalLight position={[5, 3, -6]} intensity={1.6} color="#b4dfff" />
    </>
  );
}
