import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, type Group, type Material, type MeshPhysicalMaterial } from 'three';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { Coat } from './vehicle-parts';
import { lampTexture } from './vehicle-finishes';
import { lensDome, spun, turned } from './vehicle-shapes';

/** What a lens needs besides its colour: it looks into a silvered bowl with a bulb in it. */
export const lit = (glow: number) => ({
  map: lampTexture(),
  emissiveMap: lampTexture(),
  emissive: '#fff0cc',
  emissiveIntensity: glow,
  roughness: 0.24,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
});

/** A lens that looks along +z, its rim at the origin. */
export function Lens({
  r,
  glow = 0.75,
  square = false,
}: {
  r: number;
  glow?: number;
  square?: boolean;
}) {
  return (
    <mesh geometry={lensDome(square)} scale={[r, r, r * 0.42]}>
      <meshPhysicalMaterial {...lit(glow)} />
    </mesh>
  );
}

/** Looks through where the glass faces us, and shines where it turns away. */
export const looking = {
  onBeforeCompile: ((shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float edge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
      diffuseColor.a = mix(diffuseColor.a, 1.0, edge);
      #include <opaque_fragment>`,
    );
  }) as Material['onBeforeCompile'],
  customProgramCacheKey: () => 'rimmed-glass',
};

/** The amber light on the roof: a mirror turns round a bulb under ribbed glass. */
export function Beacon({ sim, vehicle }: { sim?: SimView; vehicle?: SimVehicle }) {
  const mirror = useRef<Group>(null);
  const glass = useRef<MeshPhysicalMaterial>(null);
  useFrame(({ clock, frameloop }) => {
    const t = sim ? sim.effectTick / 60 : frameloop === 'demand' ? 0 : clock.elapsedTime;
    const phase = t * 5.7 + (vehicle?.id ?? 0) * 2.4;
    if (mirror.current) mirror.current.rotation.y = phase;
    if (glass.current) glass.current.emissiveIntensity = 0.16 + 0.75 * Math.cos(phase) ** 8;
  });
  return (
    <>
      <mesh geometry={turned(0.142, 0.16, 0.06, 24, 0.014)} position={[0, 0.03, 0]} castShadow>
        <Coat color="#1a2730" />
      </mesh>
      <mesh geometry={turned(0.134, 0.138, 0.022, 24, 0.006)} position={[0, 0.07, 0]}>
        <Coat color="#d6dfe2" />
      </mesh>
      <mesh geometry={turned(0.03, 0.045, 0.05, 12, 0.006)} position={[0, 0.1, 0]}>
        <Coat color="#8a98a2" />
      </mesh>
      <group ref={mirror} userData={{ dynamic: true }}>
        <mesh position={[0, 0.15, 0]}>
          <sphereGeometry args={[0.034, 12, 10]} />
          <meshBasicMaterial color="#fff6cf" />
        </mesh>
        <mesh position={[0, 0.15, 0]}>
          <cylinderGeometry args={[0.078, 0.066, 0.12, 14, 1, true, Math.PI * 0.62, 2.4]} />
          <meshStandardMaterial
            color="#ffe2a4"
            emissive="#ff9a2e"
            emissiveIntensity={0.35}
            metalness={0.85}
            roughness={0.18}
            side={DoubleSide}
          />
        </mesh>
      </group>
      {[0.112, 0.15, 0.188].map((y, i) => (
        <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.123 - i * 0.0045, 0.0045, 6, 28]} />
          <meshStandardMaterial color="#a84a00" emissive="#ff7a00" emissiveIntensity={0.3} />
        </mesh>
      ))}
      <mesh
        geometry={spun(
          [
            [0.128, 0.078],
            [0.122, 0.17],
            [0.114, 0.206],
            [0.092, 0.232],
            [0.054, 0.246],
            [0, 0.25],
          ],
          28,
        )}
        userData={{ dynamic: true }}
      >
        <meshPhysicalMaterial
          ref={glass}
          // Deep amber: under the lamps of the garage anything redder bleaches to pink.
          color="#b85400"
          emissive="#ff8000"
          transparent
          opacity={0.9}
          roughness={0.6}
          envMapIntensity={0}
          clearcoat={0.3}
          clearcoatRoughness={0.12}
          depthWrite={false}
          {...looking}
        />
      </mesh>
    </>
  );
}
