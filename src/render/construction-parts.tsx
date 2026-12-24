import { Quaternion, Vector3 } from 'three';
import { Coat, Enamel, type Vec } from './vehicle-parts';
import { forged, plate, roundness, tubeAlong, turned } from './vehicle-shapes';
import { finish } from './construction-finish';

/** Rubber is black with a little brown in it, where painted frames are navy. */
export const rubber = '#302b28';
export const ink = '#253844',
  steel = '#617582',
  chrome = '#deebe9',
  gold = '#ffbd40';
export const sides = [-1, 1];

// Both the stock cheeks and the wider side plates follow the rolled bucket shell.
export const bucketCheek: [number, number][] = [
  [-0.28, 0.13],
  [0.12, 0.13],
  [0.44, -0.5],
  [-0.07, -0.55],
  [-0.21, -0.53],
  [-0.33, -0.47],
  [-0.42, -0.36],
  [-0.46, -0.22],
  [-0.44, -0.08],
  [-0.38, 0.04],
];

export function Alloy({ color }: { color: string }) {
  return <Coat color={color} />;
}

// A fabricated plate across the vehicle, defined by its side elevation (Z,Y).
export function Plate({
  position,
  outline,
  width,
  color,
  bevel = 0.021,
}: {
  position?: Vec;
  outline: [number, number][];
  width: number;
  color: string;
  bevel?: number;
}) {
  return (
    <group position={position}>
      <mesh
        geometry={plate(outline, width, bevel)}
        position={[width / 2, 0, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        castShadow
        receiveShadow
      >
        <Enamel color={color} />
      </mesh>
    </group>
  );
}

const up = new Vector3(0, 1, 0);

export function Rod({
  from,
  to,
  radius,
  color = ink,
  segments = roundness(radius),
}: {
  from: Vec;
  to: Vec;
  radius: number;
  color?: string;
  segments?: number;
}) {
  const delta = new Vector3(...to).sub(new Vector3(...from));
  const center = new Vector3(...from).addScaledVector(delta, 0.5);
  const length = delta.length();
  const orientation = new Quaternion().setFromUnitVectors(up, delta.normalize());
  return (
    <mesh
      geometry={turned(radius, radius, length, segments, Math.min(0.012, radius * 0.18))}
      position={center}
      quaternion={orientation}
      castShadow
      receiveShadow
    >
      <Alloy color={color} />
    </mesh>
  );
}

export function Hose({
  points,
  radius = 0.033,
  color = ink,
}: {
  points: Vec[];
  radius?: number;
  color?: string;
}) {
  return (
    <mesh geometry={tubeAlong(points, radius)} castShadow receiveShadow>
      <Coat color={color === ink ? rubber : color} finish={color === ink ? 'trim' : undefined} />
    </mesh>
  );
}

export function Pin({
  position,
  width,
  radius = 0.16,
  color = gold,
}: {
  position: Vec;
  width: number;
  radius?: number;
  color?: string;
}) {
  const half = width / 2;
  return (
    <group position={position}>
      <Rod from={[-half, 0, 0]} to={[half, 0, 0]} radius={radius} color={ink} segments={14} />
      <Rod
        from={[-half - 0.024, 0, 0]}
        to={[half + 0.024, 0, 0]}
        radius={radius * 0.76}
        color={color}
        segments={24}
      />
      <Rod
        from={[-half - 0.055, 0, 0]}
        to={[half + 0.055, 0, 0]}
        radius={radius * 0.43}
        color={chrome}
        segments={6}
      />
    </group>
  );
}

export function Stripes({
  position,
  rotation,
  width,
  height,
}: {
  position: Vec;
  rotation?: Vec;
  width: number;
  height: number;
}) {
  return (
    <mesh position={position} rotation={rotation} receiveShadow>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial map={finish('warning')} roughness={0.52} />
    </mesh>
  );
}

// Keep the barrel, gland and ram on one centerline.
export function Hydraulic({
  x,
  start,
  end,
  radius = 0.1,
  color = ink,
}: {
  color?: string;
  x: number;
  start: [number, number];
  end: [number, number];
  radius?: number;
}) {
  const dy = end[0] - start[0],
    dz = end[1] - start[1];
  const length = Math.hypot(dy, dz);
  const angle = Math.atan2(dz, dy);
  const sleeve = length * 0.62;
  return (
    <group position={[x, start[0], start[1]]} rotation={[angle, 0, 0]}>
      <Rod from={[0, 0, 0]} to={[0, sleeve, 0]} radius={radius} color={color} />
      <Rod from={[0, sleeve - 0.115, 0]} to={[0, sleeve, 0]} radius={radius * 1.14} color={steel} />
      <Rod from={[0, sleeve, 0]} to={[0, length, 0]} radius={radius * 0.61} color={chrome} />
    </group>
  );
}

const HOOK: Vec[] = [
  [0, 0.27, 0],
  [0, 0.13, 0.015],
  [0, 0.02, 0.17],
  [0, -0.13, 0.215],
  [0, -0.27, 0.12],
  [0, -0.315, -0.04],
  [0, -0.24, -0.19],
  [0, -0.09, -0.255],
  [0, 0.09, -0.29],
];
/** Forged round and thick where it carries, with a sprung latch across the mouth. */
export function ForgedHook() {
  return (
    <group rotation={[0, 0.62, 0]} scale={1.18}>
      <mesh
        geometry={forged(HOOK, [0.085, 0.08, 0.09, 0.105, 0.125, 0.125, 0.105, 0.075, 0.035])}
        castShadow
        receiveShadow
      >
        <Enamel color="#e2502c" />
      </mesh>
      <Rod from={[0, 0.14, 0]} to={[0, 0.03, -0.262]} radius={0.026} color={chrome} />
      <Rod from={[-0.07, 0.14, 0]} to={[0.07, 0.14, 0]} radius={0.045} color={gold} />
    </group>
  );
}
