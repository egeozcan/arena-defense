import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { MeshStandardMaterial } from 'three';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { Box, Paint, type Vec } from './vehicle-parts';
import { fleetBadge, grilleTexture } from './vehicle-finishes';
import { Rod, Stripes, sides, ink, chrome, steel } from './construction-parts';

function Lamp({
  position,
  role,
  side = 0,
  vehicle,
  sim,
}: {
  position: Vec;
  role: 'head' | 'brake' | 'reverse' | 'indicator';
  side?: number;
  vehicle?: SimVehicle;
  sim?: SimView;
}) {
  const material = useRef<MeshStandardMaterial>(null);
  const color = role === 'brake' ? '#fa5940' : role === 'indicator' ? '#ffb83b' : '#fff4c4';
  useFrame(() => {
    if (!material.current) return;
    const braking =
      vehicle &&
      vehicle.acceleration * Math.sign(vehicle.speed) < -1.5 &&
      Math.abs(vehicle.speed) > 0.2;
    const reversing = vehicle && vehicle.speed < -0.15;
    const indicating =
      vehicle && Math.sign(vehicle.steer) === side && Math.abs(vehicle.steer) > 0.22;
    material.current.emissiveIntensity =
      role === 'head'
        ? 0.45
        : role === 'brake'
          ? braking
            ? 2.5
            : 0.15
          : role === 'reverse'
            ? reversing
              ? 1.8
              : 0
            : indicating && Math.floor((sim?.tick ?? 0) / 18) % 2 === 0
              ? 2
              : 0.05;
  });
  return (
    <mesh position={position} userData={{ dynamic: true }}>
      <boxGeometry args={[role === 'reverse' ? 0.08 : 0.17, 0.09, 0.055]} />
      <meshStandardMaterial
        ref={material}
        color={color}
        emissive={color}
        roughness={0.2}
        metalness={0.25}
      />
    </mesh>
  );
}

function Fender({
  side,
  paint,
  tireScale,
  vehicle,
  sim,
}: {
  side: number;
  paint: string;
  tireScale: number;
  vehicle?: SimVehicle;
  sim?: SimView;
}) {
  return (
    <group position={[side * 0.91, 1.255 + (tireScale - 1) * 1.16, 0.75]}>
      <Paint size={[0.504, 0.138, 0.815]} color={paint} />
      <Paint position={[0, -0.071, 0]} size={[0.492, 0.055, 0.817]} color={ink} />
      <Box position={[side * 0.253, 0.006, 0]} size={[0.012, 0.03, 0.69]} color="#fff4dd" />
      {sides.map((end) => (
        <group key={end} position={[0, -0.068, end * 0.493]} rotation={[end * 0.575, 0, 0]}>
          <Paint size={[0.507, 0.136, 0.307]} color={paint} />
          <Paint position={[0, -0.066, 0]} size={[0.499, 0.066, 0.336]} color={ink} />
          <Box
            position={[side * 0.25, 0.005, 0]}
            size={[0.021, 0.067, 0.135]}
            color={end > 0 ? '#ffba29' : '#c4302e'}
          />
        </group>
      ))}
      <group position={[0, -0.153, 0.609]} rotation={[0.04, 0, 0]}>
        <Paint size={[0.246, 0.212, 0.142]} color={ink} />
        <Lamp position={[0, 0.045, 0.072]} role="head" />
        <Lamp
          position={[0, -0.049, 0.072]}
          role="indicator"
          side={side}
          vehicle={vehicle}
          sim={sim}
        />
      </group>
      {sides.map((i) => (
        <group key={i}>
          <Paint position={[i * 0.125, 0.067, 0]} size={[0.043, 0.032, 0.627]} color={paint} />
          <Rod
            from={[i * 0.168, 0.068, 0.313]}
            to={[i * 0.168, 0.082, 0.313]}
            radius={0.021}
            color={chrome}
            segments={6}
          />
        </group>
      ))}
    </group>
  );
}

export function Frame({
  farm,
  paint,
  tireScale,
  vehicle,
  sim,
}: {
  farm: boolean;
  paint: string;
  tireScale: number;
  vehicle?: SimVehicle;
  sim?: SimView;
}) {
  return (
    <>
      <Paint position={[0, 0.602, 0]} size={[farm ? 1.39 : 1.28, 0.39, 2.1]} color={ink} />
      <Paint position={[0, 0.635, 1.041]} size={[farm ? 1.45 : 1.11, 0.184, 0.146]} color={steel} />
      {!farm && (
        <>
          <mesh position={[0, 0.815, -0.15]} castShadow receiveShadow>
            <cylinderGeometry args={[0.637, 0.634, 0.121, 28]} />
            <meshStandardMaterial color={steel} metalness={0.5} roughness={0.35} />
          </mesh>
          <Stripes position={[0, 0.632, 1.116]} width={0.81} height={0.094} />
          {sides.map((side) => (
            <Rod
              key={side}
              from={[side * 0.47, 0.636, 1.108]}
              to={[side * 0.47, 0.636, 1.132]}
              radius={0.042}
              segments={6}
              color={chrome}
            />
          ))}
        </>
      )}
      {farm &&
        sides.map((side) => (
          <group key={side}>
            <Fender vehicle={vehicle} sim={sim} side={side} paint={paint} tireScale={tireScale} />
            <Paint
              position={[side * 0.882, 0.97 + (tireScale - 1) * 0.86, -0.702]}
              size={[0.469, 0.105, 0.843]}
              color={ink}
            />
            <Paint
              position={[side * 0.882, 1.019 + (tireScale - 1) * 0.86, -0.701]}
              size={[0.48, 0.083, 0.859]}
              color={paint}
            />
            <Box position={[side * 0.702, 0.687, 0]} size={[0.117, 0.236, 0.633]} color={ink} />
            <Paint
              position={[side * 0.781, 0.672, -0.06]}
              size={[0.279, 0.076, 0.257]}
              color={steel}
            />
            {[-1, 0, 1].map((i) => (
              <Box
                key={i}
                position={[side * 0.796, 0.717, i * 0.066 - 0.06]}
                size={[0.21, 0.021, 0.027]}
                color={chrome}
              />
            ))}
          </group>
        ))}
    </>
  );
}

function Stack({ crawler }: { crawler: boolean }) {
  const x = crawler ? 0.5 : -0.68;
  return (
    <group position={[x, 1.23, crawler ? -0.759 : -1.01]}>
      <Rod from={[0, 0, 0]} to={[0, 0.846, 0]} radius={0.076} />
      <Rod from={[0, 0.09, 0]} to={[0, 0.58, 0]} radius={0.107} color={steel} />
      {[0.118, 0.535, 0.819].map((y) => (
        <Rod
          key={y}
          from={[0, y, 0]}
          to={[0, y + 0.031, 0]}
          radius={y > 0.8 ? 0.084 : 0.111}
          color={chrome}
        />
      ))}
      <Rod from={[0, 0.73, 0]} to={[0, 0.759, 0]} radius={0.082} color={ink} />
      <Rod from={[0, 0.851, 0]} to={[0, 0.855, 0]} radius={0.059} color="#101922" />
      <Paint
        position={[0, 0.903, -0.013]}
        size={[0.193, 0.031, 0.2]}
        rotation={[-0.34, 0, 0]}
        color={ink}
      />
      <Box position={[0, 0.854, -0.084]} size={[0.056, 0.077, 0.025]} color={steel} />
    </group>
  );
}

function Radiator({ kind, tracked }: { kind: VehicleKind; tracked: boolean }) {
  return (
    <group position={[0, tracked ? 1.134 : 1.015, -1.132]} scale={[1, tracked ? 0.72 : 1, 1]}>
      <Paint size={[0.854, 0.365, 0.076]} color={ink} />
      <mesh position={[0, 0, -0.042]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.8, 0.304]} />
        <meshStandardMaterial map={grilleTexture()} roughness={0.65} />
      </mesh>
      {[-2, -1, 0, 1, 2].map((n) => (
        <Box
          key={n}
          position={[0, n * 0.056, -0.056]}
          rotation={[0.35, 0, 0]}
          size={[0.797, 0.022, 0.035]}
          color={steel}
        />
      ))}
      <mesh position={[0, 0, -0.079]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.32, 0.16]} />
        <meshStandardMaterial map={fleetBadge(kind)} roughness={0.55} />
      </mesh>
    </group>
  );
}

export function EngineDeck({
  kind,
  paint,
  speedTier,
  vehicle,
  sim,
}: {
  kind: VehicleKind;
  paint: string;
  speedTier: number;
  vehicle?: SimVehicle;
  sim?: SimView;
}) {
  const crawler = kind === 'crane' || kind === 'excavator';
  const tracked = crawler || kind === 'bulldozer';
  const truck = kind === 'mixer';
  const wide = tracked ? 0.865 : 0.745;
  const rear = kind === 'crane' ? -1.67 : -1.141;
  const nose = tracked ? 0.68 : 0.414;
  const y = tracked ? 1.073 : 0.975;
  return (
    <>
      <Paint
        position={[0, y, (nose - 1.11) / 2]}
        size={[wide * 2, tracked ? 0.438 : 0.638, nose + 1.11]}
        color={paint}
      />
      <Paint
        position={[0, tracked ? 0.872 : 0.713, (nose - 1.11) / 2]}
        size={[wide * 2 + 0.018, 0.085, nose + 1.116]}
        color={ink}
      />
      {crawler && (
        <>
          <Paint position={[0.47, 1.334, -0.551]} size={[0.725, 0.227, 1.049]} color={paint} />
          {[0, 1, 2, 3, 4].map((n) => (
            <Box
              key={n}
              position={[0.466, 1.448, -0.128 - n * 0.088]}
              size={[0.479, 0.026, 0.046]}
              color={ink}
            />
          ))}
        </>
      )}
      {!truck && speedTier < 2 && <Stack crawler={crawler} />}
      {kind !== 'crane' && <Radiator kind={kind} tracked={tracked} />}
      <Paint
        position={[0, tracked ? 0.936 : 0.667, rear]}
        size={[1.58, 0.166, 0.171]}
        color={ink}
      />
      <Stripes
        position={[0, tracked ? 0.936 : 0.667, rear - 0.088]}
        rotation={[0, Math.PI, 0]}
        width={0.931}
        height={0.092}
      />
      {sides.map((side) => (
        <group key={side}>
          <group position={[wide * side, 1.164, -0.493]} rotation={[0, (side * Math.PI) / 2, 0]}>
            <Paint size={[1.038, 0.21, 0.036]} color={ink} />
            <mesh position={[-side * 0.228, 0, 0.022]}>
              <planeGeometry args={[0.47, 0.178]} />
              <meshStandardMaterial map={grilleTexture()} roughness={0.65} />
            </mesh>
            {[0, 1, 2, 3].map((n) => (
              <Box
                key={n}
                position={[-side * (0.067 + n * 0.109), 0, 0.035]}
                rotation={[0, -side * 0.41, 0]}
                size={[0.042, 0.17, 0.047]}
                color={steel}
              />
            ))}
            <mesh position={[side * 0.245, 0, 0.024]}>
              <planeGeometry args={[0.378, 0.181]} />
              <meshStandardMaterial map={fleetBadge(kind)} roughness={0.55} />
            </mesh>
          </group>
          <group position={[side * 0.584, tracked ? 1.071 : 0.884, rear]}>
            <Paint size={[0.353, 0.181, 0.127]} color={ink} />
            <Lamp position={[side * 0.056, 0, -0.065]} role="brake" vehicle={vehicle} sim={sim} />
            <Lamp
              position={[-side * 0.095, 0, -0.065]}
              role="reverse"
              vehicle={vehicle}
              sim={sim}
            />
          </group>
          {tracked && (
            <group position={[side * 0.724, 1.076, nose + 0.018]}>
              <Paint size={[0.243, 0.21, 0.128]} color={ink} />
              <Lamp position={[0, 0.047, 0.067]} role="head" />
              <Lamp
                position={[0, -0.051, 0.067]}
                role="indicator"
                side={side}
                vehicle={vehicle}
                sim={sim}
              />
            </group>
          )}
        </group>
      ))}
    </>
  );
}
