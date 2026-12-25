import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  type BufferGeometry,
  CanvasTexture,
  type Group,
  type InstancedMesh,
  type Mesh,
  Object3D,
  Sphere,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import { wheelSteering } from '../sim/vehicle-motion';
import { UPGRADE_COLORS } from './vehicle-appearance';
import { shadeFirst } from './parcels';
import {
  SPROCKET_PHASE,
  TRACK_HALF_LENGTH,
  TRACK_LINK_COUNT,
  TRACK_RADIUS,
  trackLinkPose,
} from './running-gear';
import {
  carrierGeometry,
  hubGeometry,
  type RimStyle,
  rollerGeometry,
  sprocketGeometry,
  TIRE_BODY,
  tireGeometry,
  TRACK_WHEELS,
  trackShoeGeometry,
  type TrackStyle,
  wheelGeometry,
} from './gear-geometry';

// One rubber map for every wheel, including the lettering on both sidewalls.
function rubberMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const g = canvas.getContext('2d')!;
  g.translate(256, 256);
  const compound = g.createRadialGradient(0, 0, 0, 0, 0, 256);
  compound.addColorStop(0.48, '#ffffff');
  compound.addColorStop(0.5, '#171412');
  compound.addColorStop(0.64, '#3a3532');
  compound.addColorStop(0.8, '#2e2a27');
  compound.addColorStop(0.91, '#1d1916');
  g.fillStyle = compound;
  g.fillRect(-256, -256, 512, 512);

  function rib(radius: number, width: number, color: string) {
    g.beginPath();
    g.arc(0, 0, radius, 0, Math.PI * 2);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  rib(151, 3, '#56504a');
  rib(160, 4, '#1b1816');
  rib(163, 2, '#575049');
  rib(207, 3, '#171412');
  rib(210, 2, '#5b544c');
  g.setLineDash([3, 10.5]);
  rib(215, 8, '#443f3a');
  g.setLineDash([]);
  for (const word of ['TERRA', 'GRIP']) {
    g.font = '900 30px sans-serif';
    g.textAlign = 'center';
    for (let i = 0; i < word.length; i++) {
      g.save();
      g.rotate((i - (word.length - 1) / 2) * 0.135);
      g.fillStyle = '#141b20';
      g.fillText(word[i], 0, -172);
      g.fillStyle = '#b9b8a6';
      g.fillText(word[i], 0, -174);
      g.restore();
    }
    for (let i = -4; i <= 4; i++) {
      g.save();
      g.rotate(Math.PI / 2 + i * 0.12);
      g.transform(1, 0, -0.37, 1, -69, 0);
      g.fillStyle = i === 4 ? '#db903a' : '#4c4640';
      g.fillRect(-5, -196, 10, 21);
      g.restore();
    }
    g.rotate(Math.PI);
  }
  // Seed the rubber grain so every preview and baked icon uses the same finish.
  const pixels = g.getImageData(0, 0, 512, 512);
  let seed = 41;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grit = (seed >>> 28) - 8;
    for (let c = 0; c < 3; c++) pixels.data[i + c] += grit;
  }
  g.putImageData(pixels, 0, 0);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const RIMS: Partial<Record<VehicleKind, RimStyle>> = {
  harvester: 'spoke',
  sprayer: 'dish',
  baler: 'star',
  blower: 'swept',
  mixer: 'truck',
};
// Fixed set of shared shapes; tintable hub caps keep the cache independent of paint combinations.
const tires = { big: tireGeometry(0.58), small: tireGeometry(0.43) };
const made = new Map<string, BufferGeometry>();
function shared(key: string, make: () => BufferGeometry) {
  let geometry = made.get(key);
  if (!geometry) made.set(key, (geometry = make()));
  return geometry;
}
let rubber: CanvasTexture | undefined;

interface RunningGearProps {
  x: number;
  kind: VehicleKind;
  paint: string;
  vehicle?: SimVehicle;
  interpolation?: { current: number };
  traction?: number;
}

function travelAt(vehicle: SimVehicle | undefined, x: number, alpha: number) {
  if (!vehicle) return 0;
  return x < 0
    ? vehicle.pleftTravel + (vehicle.leftTravel - vehicle.pleftTravel) * alpha
    : vehicle.prightTravel + (vehicle.rightTravel - vehicle.prightTravel) * alpha;
}

export function Wheel({
  x,
  z,
  big = false,
  r = big ? 0.58 : 0.43,
  traction = 0,
  steering = false,
  rear = false,
  paint,
  kind,
  vehicle,
  interpolation,
}: RunningGearProps & {
  z: number;
  big?: boolean;
  r?: number;
  steering?: boolean;
  rear?: boolean;
}) {
  const knuckle = useRef<Group>(null),
    rotor = useRef<Group>(null);
  const radius = big ? 0.58 : 0.43;
  const scale = r / radius;
  const style = RIMS[kind] ?? 'spoke',
    chains = traction >= 2;
  useFrame(() => {
    const alpha = interpolation?.current ?? 1;
    const steer = vehicle ? vehicle.psteer + (vehicle.steer - vehicle.psteer) * alpha : 0;
    if (knuckle.current) knuckle.current.rotation.y = steering ? wheelSteering(steer, x, rear) : 0;
    // The local axle points toward -X; negative rotation rolls toward +Z.
    if (rotor.current) rotor.current.rotation.y = -travelAt(vehicle, x, alpha) / r;
  });
  return (
    <group position={[x, r, z]} ref={knuckle} name={kind + '-wheel'}>
      <group rotation={[0, 0, Math.PI / 2]} scale={[scale, 1, scale]}>
        <group ref={rotor}>
          <mesh geometry={big ? tires.big : tires.small} castShadow {...tireShade} receiveShadow>
            <meshStandardMaterial map={(rubber ??= rubberMap())} vertexColors roughness={0.88} />
          </mesh>
          <group scale={[1, x > 0 ? -1 : 1, 1]}>
            <mesh
              geometry={shared(`${style}${radius}${chains}`, () =>
                wheelGeometry(radius, chains, style),
              )}
              receiveShadow
            >
              <meshStandardMaterial vertexColors metalness={0.38} roughness={0.42} />
            </mesh>
            <mesh
              geometry={shared(`hub${style}`, () => hubGeometry(style))}
              scale={[radius, 1, radius]}
              receiveShadow
            >
              <meshStandardMaterial
                vertexColors
                color={traction >= 1 ? UPGRADE_COLORS.traction : paint}
                metalness={0.26}
                roughness={0.29}
              />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

const TRACKS: Partial<Record<VehicleKind, TrackStyle>> = { crane: 'girder', bulldozer: 'plated' };
const shoes = trackShoeGeometry(false);
const wideShoes = trackShoeGeometry(true);
const clawedShoes = trackShoeGeometry(true, true);
/** Of a shoe only its plate and its cleat throw a shadow: two boxes. */
const shoeShade = shadeFirst(72);
const tireShade = shadeFirst(TIRE_BODY);
const beltBounds = new Sphere(new Vector3(0, 0.39, 0), 1.5);

export function Track({ x, vehicle, interpolation, traction = 0, paint, kind }: RunningGearProps) {
  const color = traction >= 1 ? UPGRADE_COLORS.traction : paint;
  const style = TRACKS[kind] ?? 'wheels',
    stand = TRACK_WHEELS[style];
  const carrier = useMemo(() => carrierGeometry(color, style), [color, style]);
  useEffect(() => () => carrier.dispose(), [carrier]);
  const sprocket = useMemo(() => sprocketGeometry(color), [color]);
  useEffect(() => () => sprocket.dispose(), [sprocket]);
  const links = useRef<InstancedMesh>(null),
    wheels = useRef<InstancedMesh>(null),
    drive = useRef<Mesh>(null);
  const object = useMemo(() => new Object3D(), []);
  const pose = useMemo(() => ({ y: 0, z: 0, tilt: 0 }), []);
  const lastTravel = useRef<number | null>(null);
  useFrame(() => {
    const travel = travelAt(vehicle, x, interpolation?.current ?? 1);
    if (!links.current || !wheels.current || travel === lastTravel.current) return;
    object.scale.setScalar(1);
    for (let i = 0; i < TRACK_LINK_COUNT; i++) {
      trackLinkPose(i, travel, pose);
      object.position.set(0, 0.39 + pose.y, pose.z);
      object.rotation.x = pose.tilt;
      object.updateMatrix();
      links.current.setMatrixAt(i, object.matrix);
    }
    for (const [i, { z, r }] of stand.entries()) {
      object.position.set(0, 0.098 + r, TRACK_HALF_LENGTH * z);
      object.scale.set(1, r, r);
      object.rotation.x = travel / r;
      object.updateMatrix();
      wheels.current.setMatrixAt(i, object.matrix);
    }
    if (drive.current) drive.current.rotation.x = SPROCKET_PHASE + travel / TRACK_RADIUS;
    links.current.instanceMatrix.needsUpdate = wheels.current.instanceMatrix.needsUpdate = true;
    lastTravel.current = travel;
  });
  return (
    <group position={[x, 0, 0]} scale={[Math.sign(x), 1, 1]} name={kind + '-crawler'}>
      <mesh geometry={carrier} receiveShadow>
        <meshStandardMaterial vertexColors metalness={0.28} roughness={0.43} />
      </mesh>
      <mesh
        ref={drive}
        geometry={sprocket}
        position={[0, 0.39, -TRACK_HALF_LENGTH]}
        rotation={[SPROCKET_PHASE, 0, 0]}
        receiveShadow
      >
        <meshStandardMaterial vertexColors metalness={0.35} roughness={0.42} />
      </mesh>
      <instancedMesh
        ref={wheels}
        args={[shared(`roller${style}`, () => rollerGeometry(style)), undefined, stand.length]}
        boundingSphere={beltBounds}
        receiveShadow
      >
        <meshStandardMaterial vertexColors metalness={0.4} roughness={0.46} />
      </instancedMesh>
      <instancedMesh
        ref={links}
        args={[undefined, undefined, TRACK_LINK_COUNT]}
        geometry={traction >= 4 ? clawedShoes : traction >= 2 ? wideShoes : shoes}
        boundingSphere={beltBounds}
        castShadow
        {...shoeShade}
        receiveShadow
      >
        <meshStandardMaterial vertexColors metalness={0.29} roughness={0.66} />
      </instancedMesh>
    </group>
  );
}
