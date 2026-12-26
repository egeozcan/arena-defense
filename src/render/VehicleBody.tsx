import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { MeshStandardMaterial } from 'three';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { Arch, Hull } from './bodywork';
import { HeadLamp } from './headlamps';
import { Badge, farmTexture } from './farm-parts';
import { Box, Paint, type Vec } from './vehicle-parts';
import { fleetBadge, grilleTexture } from './vehicle-finishes';
import { Bolts } from './equipment';
import { Ladder, Panel, Slots } from './panels';
import { Rod, rubber, Stripes, sides, ink, chrome, steel } from './construction-parts';

function Lamp({
  position,
  role,
  side = 0,
  vehicle,
  sim,
}: {
  position: Vec;
  role: 'brake' | 'reverse' | 'indicator';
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
      role === 'brake'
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

/** Where a part sits on a mudguard: `a` runs from the front edge over the top to the back. */
const over = (r: number, a: number, x = 0): Vec => [x, Math.sin(a) * r, Math.cos(a) * r];

/** The edge of a mudguard, rolled round a wire so that it neither cuts nor flutters. */
function Hem({ r, a, wide, paint }: { r: number; a: number; wide: number; paint: string }) {
  return (
    <group position={over(r, a)}>
      <Rod from={[-wide / 2, 0, 0]} to={[wide / 2, 0, 0]} radius={0.05} color={paint} />
      {[-1, 1].map((s) => (
        <Rod
          key={s}
          from={[s * (wide / 2 - 0.05), 0, 0]}
          to={[s * (wide / 2 + 0.012), 0, 0]}
          radius={0.03}
          color={chrome}
        />
      ))}
    </group>
  );
}

/** What each workshop has added to the same pressed mudguard. */
function FenderTrim({ kind, side, r }: { kind: VehicleKind; side: number; r: number }) {
  if (kind === 'harvester')
    return (
      <group position={[side * 0.13, 0, 0]}>
        <Arch r={r + 0.062} thick={0.05} wide={0.06} from={0.98} to={2.3} color="#fff1d2" />
      </group>
    );
  if (kind === 'blower' || kind === 'sprayer')
    // Gills let the hot air out: three short ones, or a row right over the top.
    return (kind === 'blower' ? [1.18, 1.36, 1.54, 1.72] : [1.3, 1.5, 1.7, 1.9, 2.1]).map((a) => (
      <group key={a} position={over(r + 0.085, a, side * 0.02)} rotation={[Math.PI / 2 - a, 0, 0]}>
        <Paint size={[0.3, 0.03, 0.07]} color={ink} />
        <Paint
          position={[0, 0.018, 0.022]}
          rotation={[0.5, 0, 0]}
          size={[0.26, 0.016, 0.06]}
          color={kind === 'blower' ? chrome : steel}
        />
      </group>
    ));
  if (kind === 'mixer')
    // One steel step on the way up to the drum: rubber bars to stand on, a bright nose, two bolts.
    return (
      <group position={over(r + 0.09, 1.6, side * 0.03)} rotation={[-0.03, 0, 0]}>
        <Paint size={[0.4, 0.06, 0.32]} color={ink} />
        {[-0.09, -0.03, 0.03, 0.09].map((z) => (
          <Paint key={z} position={[0, 0.034, z]} size={[0.33, 0.022, 0.032]} color={steel} />
        ))}
        <Paint position={[0, 0.026, 0.152]} size={[0.4, 0.032, 0.03]} color="#f0b13a" />
        <Paint position={[0, 0.026, -0.152]} size={[0.4, 0.032, 0.03]} color="#f0b13a" />
      </group>
    );
  // The baler's guards are riveted together from two halves.
  return (
    <>
      <Arch r={r + 0.05} thick={0.05} wide={0.09} from={0.9} to={2.5} color={ink} />
      {[1.05, 1.3, 1.55, 1.8, 2.05, 2.3].map((a) => (
        <group key={a} position={over(r + 0.105, a)} rotation={[Math.PI / 2 - a, 0, 0]}>
          <Rod from={[0, 0, 0]} to={[0, 0.02, 0]} radius={0.022} color={chrome} />
        </group>
      ))}
    </>
  );
}

function Fender({
  kind,
  side,
  paint,
  wheels,
  vehicle,
  sim,
}: {
  kind: VehicleKind;
  side: number;
  paint: string;
  wheels: { front: number; rear: number };
  vehicle?: SimVehicle;
  sim?: SimView;
}) {
  const { front, rear } = wheels;
  return (
    <>
      <group position={[side * 0.9, front, 0.75]}>
        <Arch
          r={front + 0.09}
          wide={0.5}
          from={0.66}
          to={2.7}
          crown={0.035}
          color={paint}
          finish="moulded"
        />
        {[0.64, 2.72].map((a) => (
          <Hem key={a} r={front + 0.125} a={a} wide={0.5} paint={paint} />
        ))}
        {/* A rubber flare runs along the outer edge. */}
        <group position={[side * 0.235, 0, 0]}>
          <Arch r={front + 0.045} thick={0.12} wide={0.075} from={0.56} to={2.8} color={rubber} />
        </group>
        <FenderTrim kind={kind} side={side} r={front + 0.09} />
        {/* Struts carry it from the frame. */}
        {[1.15, 2.05].map((a) => (
          <Rod
            key={a}
            from={[-side * 0.24, 0.08, Math.cos(a) * 0.2]}
            to={[-side * 0.2, Math.sin(a) * (front + 0.1), Math.cos(a) * (front + 0.1)]}
            radius={0.03}
            color={ink}
          />
        ))}
        <group
          position={[
            -side * 0.02,
            Math.sin(0.74) * (front + 0.16) + 0.05,
            Math.cos(0.74) * (front + 0.16),
          ]}
        >
          <Paint position={[0, -0.1, -0.05]} size={[0.13, 0.16, 0.12]} color={ink} />
          {/* The truck has its lamps in the nose. */}
          {kind !== 'mixer' && (
            <HeadLamp kind={kind} at={[0, 0.05, 0.02]} r={0.115} color={paint} />
          )}
          <group position={[side * 0.17, 0.0, 0.0]}>
            <Paint size={[0.12, 0.1, 0.1]} color={ink} />
            <group scale={[0.55, 0.8, 1]}>
              <Lamp
                position={[0, 0, 0.05]}
                role="indicator"
                side={side}
                vehicle={vehicle}
                sim={sim}
              />
            </group>
          </group>
        </group>
      </group>
      <group position={[side * 0.88, rear, -0.72]}>
        <Arch
          r={rear + 0.1}
          wide={0.48}
          from={0.5}
          to={2.62}
          crown={0.03}
          color={paint}
          finish="moulded"
        />
        <Hem r={rear + 0.135} a={2.64} wide={0.48} paint={paint} />
        {/* A rubber flap keeps the mud off whoever follows. */}
        <group position={over(rear + 0.135, 2.64)}>
          <Paint
            position={[0, -0.13, -0.03]}
            rotation={[0.16, 0, 0]}
            size={[0.44, 0.27, 0.03]}
            color="#1d232b"
          />
          <Paint
            position={[0, -0.215, -0.062]}
            rotation={[0.16, 0, 0]}
            size={[0.3, 0.05, 0.012]}
            color={chrome}
          />
        </group>
        <group position={[side * 0.225, 0, 0]}>
          <Arch r={rear + 0.06} thick={0.11} wide={0.07} from={0.34} to={2.83} color={rubber} />
        </group>
      </group>
    </>
  );
}

export function Frame({
  kind,
  farm,
  paint,
  wheels,
  vehicle,
  sim,
}: {
  kind: VehicleKind;
  farm: boolean;
  paint: string;
  wheels: { front: number; rear: number };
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
            <Fender
              kind={kind}
              vehicle={vehicle}
              sim={sim}
              side={side}
              paint={paint}
              wheels={wheels}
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
            <Ladder
              at={[side * 0.9, 0.65, -0.06]}
              turn={[0, (side * Math.PI) / 2, 0]}
              w={0.25}
              h={0.27}
              rungs={2}
            />
          </group>
        ))}
    </>
  );
}

/** Where the exhaust stands on each. */
function stackSeat(kind: VehicleKind): Vec {
  if (kind === 'crane' || kind === 'excavator') return [0.62, 1.42, -0.98];
  if (kind === 'harvester') return [-0.56, 1.6, -1.74];
  if (kind === 'bulldozer') return [0.44, 1.24, 0.2];
  return [-0.68, 1.23, -1.01];
}

function Stack({ kind }: { kind: VehicleKind }) {
  return (
    <group position={stackSeat(kind)}>
      {/* Heat has turned the pipe straw and brown; a shield with slots keeps hands off it. */}
      {/* A cast foot on four bolts, and ribs under it that carry the weight. */}
      <Paint position={[0, 0.02, 0]} size={[0.3, 0.05, 0.3]} color={ink} />
      {[-0.11, 0.11].flatMap((x) =>
        [-0.11, 0.11].map((z) => (
          <Rod
            key={`${x}${z}`}
            from={[x, 0.04, z]}
            to={[x, 0.066, z]}
            radius={0.022}
            color={chrome}
          />
        )),
      )}
      <Rod from={[0, 0.03, 0]} to={[0, 0.1, 0]} radius={0.115} color={steel} />
      {[-0.08, 0.08].map((z) => (
        <Rod key={z} from={[0, 0.01, z]} to={[0.16, -0.26, z]} radius={0.028} color={ink} />
      ))}
      <Rod from={[0, 0, 0]} to={[0, 0.7, 0]} radius={0.076} color="#8c7a70" />
      <Rod from={[0, 0.7, 0]} to={[0, 0.846, 0]} radius={0.0765} color="#5f6a80" />
      <Rod from={[0, 0.09, 0]} to={[0, 0.58, 0]} radius={0.107} color="#a5afb4" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI) / 4, 0]}>
          <Box position={[0, 0.335, 0.106]} size={[0.026, 0.24, 0.008]} color="#141a21" />
        </group>
      ))}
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

/** Heaped grain, for all to see what it reaps. */
function GrainTank({ paint, stack }: { paint: string; stack: boolean }) {
  return (
    <group position={[0, 1.28, -1.2]}>
      <Hull
        color={paint}
        position={[0, 0.32, 0]}
        cuts={[
          { z: -0.44, w: 1.36, h: 0.78, r: 0.12, top: 1.2 },
          { z: -0.2, w: 1.5, h: 0.86, r: 0.12, top: 1.18 },
          { z: 0.36, w: 1.5, h: 0.86, r: 0.12, top: 1.18 },
        ]}
      />
      <Hull
        color={ink}
        position={[0, 0.76, -0.03]}
        end={0.03}
        cuts={[
          { z: -0.46, w: 1.66, h: 0.09, r: 0.04 },
          { z: 0.4, w: 1.78, h: 0.09, r: 0.04 },
        ]}
      />
      <mesh position={[0, 0.76, -0.03]} scale={[0.78, 0.3, 0.37]} castShadow receiveShadow>
        <sphereGeometry args={[1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial map={farmTexture('straw')} color="#ffdf8c" roughness={0.95} />
      </mesh>
      {sides.map((side) => (
        <group key={side}>
          <group position={[side * 0.835, 0.3, -0.02]} rotation={[0, (side * Math.PI) / 2, -0]}>
            <group rotation={[0.16, 0, 0]}>
              <mesh>
                <circleGeometry args={[0.245, 28]} />
                <meshStandardMaterial color="#fff1d2" roughness={0.5} />
              </mesh>
              <group position={[0, 0, 0.006]}>
                <Badge mark="wheat" r={0.215} />
              </group>
            </group>
          </group>
          <Bolts
            r={0.015}
            at={[-0.34, -0.12, 0.1, 0.32].map((z) => [side * 0.835, 0.803, z - 0.03] as Vec)}
          />
          {/* Ribs stiffen the sheet. */}
          {[-0.36, 0.3].map((z) => (
            <Rod
              key={z}
              from={[side * 0.71, -0.02, z]}
              to={[side * 0.86, 0.68, z]}
              radius={0.03}
              color={paint}
            />
          ))}
        </group>
      ))}
      {/* Behind, the hatch to clean it out by, over the slots the fan blows through. */}
      <Panel
        at={[0, 0.4, -0.455]}
        turn={[0.1, Math.PI, 0]}
        w={0.82}
        h={0.36}
        color={paint}
        hinge={1}
      />
      <Slots at={[0, 0.08, -0.44]} turn={[0, Math.PI, 0]} count={3} w={0.8} color={paint} />
      {stack && <Rod from={[0.3, 0.4, -0.5]} to={[0.3, 0.5, -0.5]} radius={0.1} color={steel} />}
    </group>
  );
}

/** Tonnes of iron behind the slew ring keep the arm from tipping it over. */
function Counterweight({ paint, kind }: { paint: string; kind: VehicleKind }) {
  return (
    <group position={[0, 1.2, 0]}>
      <Hull
        color={ink}
        end={0.08}
        cuts={[
          { z: -1.66, w: 0.96, h: 0.5, r: 0.14 },
          { z: -1.56, w: 1.36, h: 0.58, r: 0.15 },
          { z: -1.36, w: 1.68, h: 0.62, r: 0.14 },
          { z: -1.08, w: 1.8, h: 0.62, r: 0.12 },
        ]}
      />
      <Hull
        color={paint}
        position={[0, 0.02, 0]}
        end={0.02}
        cuts={[
          { z: -1.675, w: 0.98, h: 0.2, r: 0.05 },
          { z: -1.57, w: 1.39, h: 0.2, r: 0.05 },
          { z: -1.36, w: 1.71, h: 0.2, r: 0.05 },
          { z: -1.12, w: 1.83, h: 0.2, r: 0.05 },
        ]}
      />
      <mesh position={[0, 0.03, -1.682]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.5, 0.25]} />
        <meshStandardMaterial map={fleetBadge(kind)} roughness={0.55} />
      </mesh>
    </group>
  );
}

/** The hump beside the cab where the engine breathes. */
function EngineHump({ paint }: { paint: string }) {
  return (
    <group position={[0.46, 1.4, -0.52]}>
      <Hull
        color={paint}
        cuts={[
          { z: -0.58, w: 0.7, h: 0.32, r: 0.12, crown: 0.02 },
          { z: 0.1, w: 0.8, h: 0.4, r: 0.13, crown: 0.03 },
          { z: 0.56, y: -0.05, w: 0.74, h: 0.26, r: 0.1 },
        ]}
        seams={[-0.42, 0.28]}
      />
      {[0, 1, 2, 3, 4].map((n) => (
        <Box
          key={n}
          position={[0, 0.215 - Math.abs(n - 3) * 0.006, 0.16 - n * 0.1]}
          rotation={[-0.3, 0, 0]}
          size={[0.5, 0.026, 0.06]}
          color={ink}
        />
      ))}
      <Box position={[0.4, 0.02, -0.16]} size={[0.02, 0.17, 0.62]} color={ink} />
      {[-0.4, -0.27, -0.14, -0.01, 0.1].map((z) => (
        <Box
          key={z}
          position={[0.413, 0.02, z]}
          rotation={[0, 0.5, 0]}
          size={[0.02, 0.15, 0.07]}
          color={steel}
        />
      ))}
    </group>
  );
}

export function EngineDeck({
  kind,
  paint,
  speedTier,
  vehicle,
  sim,
  cockpit = false,
}: {
  kind: VehicleKind;
  paint: string;
  speedTier: number;
  vehicle?: SimVehicle;
  sim?: SimView;
  cockpit?: boolean;
}) {
  const crawler = kind === 'crane' || kind === 'excavator';
  const tracked = crawler || kind === 'bulldozer';
  const truck = kind === 'mixer';
  const wide = tracked ? 0.865 : 0.745;
  const rear = kind === 'crane' ? -1.67 : kind === 'excavator' ? -1.62 : -1.141;
  const nose = tracked ? 0.68 : 0.414;
  const y = tracked ? 1.073 : 0.975;
  return (
    <>
      <Hull
        color={paint}
        position={[0, y, 0]}
        end={0.08}
        cuts={[
          { z: -1.12, w: wide * 2 - 0.12, h: tracked ? 0.4 : 0.6, r: 0.1 },
          { z: -0.95, w: wide * 2 + 0.01, h: tracked ? 0.44 : 0.64, r: 0.075 },
          { z: nose - 0.14, w: wide * 2 + 0.01, h: tracked ? 0.44 : 0.64, r: 0.075 },
          { z: nose + 0.01, w: wide * 2 - 0.1, h: tracked ? 0.38 : 0.6, r: 0.1 },
        ]}
        seams={[0.08]}
      />
      <Paint
        position={[0, tracked ? 0.872 : 0.713, (nose - 1.11) / 2]}
        size={[wide * 2 + 0.018, 0.085, nose + 1.116]}
        color={ink}
      />
      {crawler && <EngineHump paint={paint} />}
      {kind === 'excavator' && <Counterweight paint={paint} kind={kind} />}
      {/* Looking back from the seat, the tank and stack stand directly in front of the eye. */}
      {!cockpit && kind === 'harvester' && <GrainTank paint={paint} stack={speedTier < 2} />}
      {!cockpit && !truck && speedTier < 2 && <Stack kind={kind} />}
      {kind !== 'crane' && kind !== 'excavator' && <Radiator kind={kind} tracked={tracked} />}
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
          {tracked && (
            <Panel
              at={[side * (wide + 0.012), 1.03, 0.36]}
              turn={[0, (side * Math.PI) / 2, 0]}
              w={0.44}
              h={0.25}
              color={paint}
              hinge={-side}
            />
          )}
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
              <Paint position={[0, -0.05, -0.02]} size={[0.27, 0.15, 0.128]} color={ink} />
              <HeadLamp kind={kind} at={[0, 0.07, 0.06]} r={0.105} color={paint} />
              <Lamp
                position={[0, -0.075, 0.05]}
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
