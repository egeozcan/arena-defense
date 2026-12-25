import { Coat, type Vec } from './vehicle-parts';
import type { Finish } from './vehicle-paint';
import { arch, ball, girdle, hull, roundness, turned, type Cut } from './vehicle-shapes';

/** What one sees between two sheets. */
const SHADOW_GAP = '#141a22';

/**
 * The large panels of a body. Bolts and brackets are boxes and rods, but what gives a machine its
 * silhouette is pressed: it bulges, tapers and follows the wheels.
 */
export function Hull({
  cuts,
  end,
  color,
  finish,
  position,
  rotation,
  seams = [],
  stripes = [],
}: {
  cuts: Cut[];
  end?: number;
  color: string;
  finish?: Finish;
  position?: Vec;
  rotation?: Vec;
  /** Where one sheet ends and the next begins. */
  seams?: number[];
  /** What is painted round it: where, how wide and in which colour. */
  stripes?: [z: number, wide: number, color: string][];
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={hull(cuts, end)} castShadow receiveShadow>
        <Coat color={color} finish={finish} />
      </mesh>
      {seams.map((z) => (
        <mesh key={z} geometry={girdle(cuts, z, 0.013, 0.0015)} receiveShadow>
          <Coat color={SHADOW_GAP} finish="trim" />
        </mesh>
      ))}
      {stripes.map(([z, wide, hue]) => (
        <mesh key={z} geometry={girdle(cuts, z, wide, 0.004)} receiveShadow>
          <Coat color={hue} finish="enamel" />
        </mesh>
      ))}
    </group>
  );
}

export function Arch({
  r,
  thick = 0.07,
  wide,
  from,
  to,
  crown,
  color,
  finish,
  position,
}: {
  r: number;
  thick?: number;
  wide: number;
  from: number;
  to: number;
  crown?: number;
  color: string;
  finish?: Finish;
  position?: Vec;
}) {
  return (
    <mesh
      geometry={arch(r, thick, wide, from, to, crown)}
      position={position}
      castShadow
      receiveShadow
    >
      <Coat color={color} finish={finish} />
    </mesh>
  );
}

export function Ball({
  at = [0, 0, 0],
  size,
  turn,
  color,
  finish,
  glow = 0,
}: {
  at?: Vec;
  size: Vec;
  turn?: Vec;
  color: string;
  finish?: Finish;
  /** How much it shines by itself, for what sits in the shade but should be seen. */
  glow?: number;
}) {
  return (
    <mesh
      geometry={ball(Math.max(...size))}
      position={at}
      scale={size}
      rotation={turn}
      castShadow
      receiveShadow
    >
      {glow ? (
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={glow}
          roughness={0.35}
        />
      ) : (
        <Coat color={color} finish={finish} />
      )}
    </mesh>
  );
}

/** The bezel of a round lamp that looks along +z. The lens belongs to whoever lights it. */
export function Bezel({ r, color, rim = '#d6dfe2' }: { r: number; color: string; rim?: string }) {
  const sides = roundness(r);
  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      <mesh
        geometry={turned(r * 1.16, r * 0.78, r * 1.1, sides, 0.02)}
        position={[0, -r * 0.55, 0]}
      >
        <Coat color={color} />
      </mesh>
      <mesh
        geometry={turned(r * 1.13, r * 1.2, r * 0.22, sides, 0.014)}
        position={[0, r * 0.06, 0]}
      >
        <Coat color={rim} />
      </mesh>
      <mesh
        geometry={turned(r * 0.98, r * 0.98, r * 0.1, sides, 0.004)}
        position={[0, r * 0.14, 0]}
      >
        <Coat color="#1a2730" />
      </mesh>
    </group>
  );
}
