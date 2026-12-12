import { useEffect, useMemo } from 'react';
import type { Side } from 'three';
import { RoundedBoxGeometry } from 'three-stdlib';
import { enamelRoughness, enamelTexture } from './vehicle-finishes';
import { surfaceTexture } from './textures';
export type Vec = [number, number, number];
export interface ShapeProps {
  position?: Vec;
  size?: Vec;
  color?: string;
  rotation?: Vec;
  surface?: Parameters<typeof surfaceTexture>[0];
}
export function Box({
  position = [0, 0, 0],
  size = [1, 1, 1],
  color = '#ccc',
  rotation = [0, 0, 0],
  surface,
}: ShapeProps) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={0.85}
        map={surface ? surfaceTexture(surface) : null}
      />
    </mesh>
  );
}
export function Paint({
  position = [0, 0, 0],
  size = [1, 1, 1],
  color = '#ccc',
  rotation = [0, 0, 0],
}: ShapeProps) {
  const geometry = useMemo(
    () => new RoundedBoxGeometry(...size, 1, Math.min(0.09, Math.min(...size) * 0.22)),
    [size[0], size[1], size[2]],
  );
  // Geometry supplied as a mesh property is not an owned R3F child.
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={position} rotation={rotation} castShadow receiveShadow>
      <Enamel color={color} />
    </mesh>
  );
}

export function Enamel({ color, side }: { color: string; side?: Side }) {
  return (
    <meshPhysicalMaterial
      color={color}
      side={side}
      map={enamelTexture()}
      roughnessMap={enamelRoughness()}
      roughness={0.59}
      metalness={0.18}
      clearcoat={0.82}
      clearcoatRoughnessMap={enamelRoughness()}
      clearcoatRoughness={0.34}
    />
  );
}
