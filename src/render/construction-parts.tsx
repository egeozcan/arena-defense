import { CatmullRomCurve3, Quaternion, Shape, Vector3 } from 'three';
import { Enamel, type Vec } from './vehicle-parts';
import { finish } from './construction-finish';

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
  return <meshStandardMaterial color={color} metalness={0.45} roughness={0.36} />;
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
  const shape = new Shape();
  outline.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  return (
    <group position={position}>
      <mesh position={[width / 2, 0, 0]} rotation={[0, -Math.PI / 2, 0]} castShadow receiveShadow>
        <extrudeGeometry
          args={[
            shape,
            { depth: width, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 },
          ]}
        />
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
  segments = 10,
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
    <mesh position={center} quaternion={orientation} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius, length, segments]} />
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
  const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  return (
    <mesh castShadow receiveShadow>
      <tubeGeometry args={[path, points.length * 3, radius, 6, false]} />
      <Alloy color={color} />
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
        segments={14}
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

export function ForgedHook() {
  return (
    <group rotation={[0, -1.08, 0]}>
      <Plate
        width={0.129}
        bevel={0.024}
        color={steel}
        outline={[
          [-0.079, 0.268],
          [0.081, 0.268],
          [0.088, 0.15],
          [0.256, 0.039],
          [0.286, -0.147],
          [0.175, -0.301],
          [-0.007, -0.355],
          [-0.187, -0.303],
          [-0.296, -0.145],
          [-0.302, 0.083],
          [-0.263, 0.132],
          [-0.186, -0.073],
          [-0.11, -0.152],
          [0, -0.179],
          [0.101, -0.129],
          [0.115, -0.031],
          [0.044, 0.025],
          [-0.08, 0.104],
        ]}
      />
      <Rod from={[0, 0.169, 0]} to={[0, 0.049, -0.216]} radius={0.03} color={gold} />
    </group>
  );
}
