import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, MeshStandardMaterial } from 'three';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { cabLayout } from './vehicle-appearance';
import { Box, Paint } from './vehicle-parts';
import { fleetBadge, glassTexture } from './vehicle-finishes';

const seal = '#192c37',
  ivory = '#fff1cb',
  chrome = '#c9dad9';

type CabProps = {
  kind: VehicleKind;
  paint: string;
  sim?: SimView;
  vehicle?: SimVehicle;
};

function Window({ width, height }: { width: number; height: number }) {
  return (
    <mesh>
      <planeGeometry args={[width, height]} />
      <meshPhysicalMaterial
        map={glassTexture()}
        transparent
        opacity={0.78}
        roughness={0.13}
        clearcoat={1}
        clearcoatRoughness={0.09}
        metalness={0.22}
      />
    </mesh>
  );
}

function Beacon({ sim, vehicle }: Pick<CabProps, 'sim' | 'vehicle'>) {
  const reflector = useRef<Group>(null);
  const lens = useRef<MeshStandardMaterial>(null);
  useFrame(({ clock, frameloop }) => {
    const t = sim ? sim.effectTick / 60 : frameloop === 'demand' ? 0 : clock.elapsedTime;
    const phase = t * 5.7 + (vehicle?.id ?? 0) * 2.4;
    if (reflector.current) reflector.current.rotation.y = phase;
    if (lens.current) lens.current.emissiveIntensity = 0.34 + 0.92 * Math.cos(phase) ** 8;
  });
  return (
    <>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.145, 0.157, 0.068, 20]} />
        <meshStandardMaterial color={seal} roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.144, 0]} userData={{ dynamic: true }}>
        <cylinderGeometry args={[0.105, 0.132, 0.16, 20]} />
        <meshStandardMaterial ref={lens} color="#ff9d16" emissive="#ff6c08" roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.222, 0]}>
        <cylinderGeometry args={[0.083, 0.107, 0.026, 20]} />
        <meshStandardMaterial color="#ffd657" roughness={0.32} />
      </mesh>
      <group ref={reflector} userData={{ dynamic: true }}>
        {[0, Math.PI].map((r) => (
          <mesh key={r} rotation={[0, r, 0]} position={[0, 0.147, r ? -0.12 : 0.12]}>
            <boxGeometry args={[0.063, 0.118, 0.016]} />
            <meshBasicMaterial color="#fff4b1" />
          </mesh>
        ))}
      </group>
    </>
  );
}

function Interior({ vehicle }: Pick<CabProps, 'vehicle'>) {
  const wheel = useRef<Group>(null);
  useFrame(() => {
    if (wheel.current) wheel.current.rotation.z = -(vehicle?.steer ?? 0) * 2.6;
  });
  return (
    <>
      <Paint position={[0, 0.31, -0.13]} size={[0.43, 0.14, 0.4]} color="#865531" />
      <Paint
        position={[0, 0.52, -0.26]}
        size={[0.44, 0.5, 0.13]}
        rotation={[-0.16, 0, 0]}
        color="#c77938"
      />
      <Paint position={[0, 0.78, -0.31]} size={[0.33, 0.17, 0.13]} color="#dab173" />
      <Box position={[0, 0.33, 0.32]} size={[0.67, 0.17, 0.18]} color={seal} />
      <Box
        position={[0, 0.42, 0.269]}
        size={[0.057, 0.196, 0.057]}
        rotation={[-0.78, 0, 0]}
        color={seal}
      />
      <group position={[0, 0.48, 0.21]} rotation={[0.8, 0, 0]}>
        <mesh>
          <torusGeometry args={[0.165, 0.025, 6, 16]} />
          <meshStandardMaterial color={seal} roughness={0.85} />
        </mesh>
        <group ref={wheel} userData={{ dynamic: true }}>
          <Box size={[0.32, 0.035, 0.04]} color={chrome} />
          <Box position={[0, -0.077, 0]} size={[0.032, 0.15, 0.035]} color={seal} />
        </group>
      </group>
    </>
  );
}

function Mirror({ side, x }: { side: number; x: number }) {
  return (
    <group position={[x, 0.74, 0.36]}>
      <Box
        position={[side * 0.107, 0.059, 0]}
        size={[0.25, 0.04, 0.044]}
        rotation={[0, 0, side * 0.35]}
        color={seal}
      />
      <Box position={[side * 0.214, 0.018, 0]} size={[0.038, 0.174, 0.047]} color={seal} />
      <group position={[side * 0.214, -0.103, 0]} rotation={[0, side * 0.28, 0]}>
        <Paint size={[0.137, 0.22, 0.077]} color={seal} />
        <Box position={[0, 0, -0.04]} size={[0.109, 0.19, 0.01]} color="#8cb7c5" />
        <Box position={[0, 0.022, 0.04]} size={[0.117, 0.035, 0.011]} color="#ffaf24" />
      </group>
    </group>
  );
}

// Origin at the cab floor. Offset the crawler cabs to clear the boom, bring
// the truck cab ahead of the drum, and lower the baler below the turntable.
export function VehicleCab({ kind, paint, vehicle, sim }: CabProps) {
  const { narrow, x, y, z, width, height } = cabLayout(kind);
  const half = width / 2;
  return (
    <group position={[x, y, z]} scale={[1, height, 1]}>
      <Paint position={[0, 0.095, 0]} size={[width + 0.04, 0.29, 1.04]} color={paint} />
      <Paint position={[0, 0.233, 0]} size={[width, 0.074, 0.999]} color={seal} />
      <Interior vehicle={vehicle} />
      <group position={[0, 0.583, 0.457]} rotation={[-0.12, 0, 0]}>
        <Window width={width - 0.094} height={0.68} />
        <Box position={[0, 0.332, 0]} size={[width - 0.06, 0.054, 0.072]} color={seal} />
        <Box position={[0, -0.323, 0]} size={[width - 0.06, 0.038, 0.045]} color={seal} />
        <Box
          position={[0.055, -0.211, 0.018]}
          size={[width * 0.41, 0.025, 0.022]}
          rotation={[0, 0, 0.4]}
          color={seal}
        />
        <Paint
          position={[width * 0.17, -0.135, 0.035]}
          size={[width * 0.41, 0.037, 0.023]}
          rotation={[0, 0, 0.26]}
          color="#263846"
        />
        <Box position={[-width * 0.13, -0.297, 0.03]} size={[0.078, 0.04, 0.036]} color={chrome} />
      </group>
      <group position={[0, 0.573, -0.468]} rotation={[0, Math.PI, 0]}>
        <Window width={width - 0.1} height={0.66} />
      </group>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Paint
            position={[side * (half - 0.047), 0.57, 0.428]}
            size={[0.115, 0.735, 0.114]}
            rotation={[-0.12, 0, 0]}
            color={paint}
          />
          <Paint
            position={[side * (half - 0.055), 0.57, -0.431]}
            size={[0.128, 0.72, 0.125]}
            color={paint}
          />
          <group
            position={[side * (half - 0.023), 0.571, -0.01]}
            rotation={[0, (side * Math.PI) / 2, 0]}
          >
            <Window width={0.85} height={0.679} />
            <Box position={[side * 0.207, 0, 0.007]} size={[0.049, 0.683, 0.04]} color={seal} />
            <Box position={[side * 0.207, 0, 0.032]} size={[0.02, 0.68, 0.013]} color={chrome} />
          </group>
          <Paint
            position={[side * (half + 0.024), 0.138, -0.18]}
            size={[0.054, 0.056, 0.205]}
            color={seal}
          />
          <Box
            position={[side * (half + 0.057), 0.144, -0.18]}
            size={[0.021, 0.022, 0.155]}
            color={chrome}
          />
          {!(side === 1 && (kind === 'harvester' || narrow)) && (
            <Mirror side={side} x={side * (half - 0.03)} />
          )}
        </group>
      ))}
      <Paint position={[0, 0.913, -0.025]} size={[width + 0.09, 0.096, 1.068]} color={seal} />
      <Paint position={[0, 0.997, -0.025]} size={[width + 0.18, 0.135, 1.158]} color={ivory} />
      <Paint position={[0, 1.055, -0.055]} size={[width - 0.056, 0.067, 0.919]} color={ivory} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Paint
            position={[side * (half - 0.105), 1.087, -0.05]}
            size={[0.057, 0.042, 0.82]}
            color={paint}
          />
          <Paint
            position={[side * (half - 0.086), 0.952, 0.558]}
            size={[0.249, 0.121, 0.096]}
            color={seal}
          />
          {[-1, 1].map((i) => (
            <mesh key={i} position={[side * (half - 0.086) + i * 0.049, 0.953, 0.608]}>
              <boxGeometry args={[0.079, 0.07, 0.017]} />
              <meshStandardMaterial color="#ffefbb" emissive="#ffdf92" emissiveIntensity={0.56} />
            </mesh>
          ))}
        </group>
      ))}
      {kind !== 'baler' && (
        <mesh position={[0, 1.091, 0.089]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[width * 0.51, width * 0.255]} />
          <meshStandardMaterial map={fleetBadge(kind)} roughness={0.55} />
        </mesh>
      )}
      <group position={[0, 1.081, -0.302]}>
        <Beacon sim={sim} vehicle={vehicle} />
      </group>
    </group>
  );
}
