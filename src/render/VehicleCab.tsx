import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { cabBend } from './cab-shape';
import { cabLayout } from './vehicle-appearance';
import { Hull } from './bodywork';
import { Driver } from './driver';
import { Rod } from './construction-parts';
import { Beacon, Lens, looking } from './lamps';
import { Grab, Panel } from './panels';
import { Box, Paint, type Vec } from './vehicle-parts';
import { fleetBadge, glassTexture } from './vehicle-finishes';

const seal = '#192c37',
  ivory = '#fff1cb',
  chrome = '#c9dad9';

/** Keeps its shape when the cab round it is bent. */
const stiff = { stiff: true };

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
        // Dark, or full light would turn the whole pane milky.
        color="#6f828e"
        transparent
        roughness={0.09}
        clearcoat={0.6}
        clearcoatRoughness={0.05}
        metalness={0.1}
        // Whoever drives has to be seen through whatever lies on the pane.
        envMapIntensity={0.55}
        depthWrite={false}
        {...looking}
      />
    </mesh>
  );
}

function Interior({ kind, paint, vehicle }: Pick<CabProps, 'kind' | 'paint' | 'vehicle'>) {
  const wheel = useRef<Group>(null);
  useFrame(() => {
    if (wheel.current) wheel.current.rotation.z = -(vehicle?.steer ?? 0) * 2.6;
  });
  return (
    <>
      <Paint position={[0, 0.31, -0.13]} size={[0.43, 0.14, 0.4]} color="#865531" />
      <Paint
        position={[0, 0.52, -0.26]}
        size={[0.5, 0.5, 0.13]}
        rotation={[-0.16, 0, 0]}
        color="#c77938"
      />
      <Box position={[0, 0.33, 0.32]} size={[0.67, 0.17, 0.18]} color={seal} />
      <group position={[0, 0.1, -0.06]} scale={1.13}>
        <Driver kind={kind} livery={paint} vehicle={vehicle} />
      </group>
      <Box
        position={[0, 0.42, 0.269]}
        size={[0.057, 0.196, 0.057]}
        rotation={[-0.78, 0, 0]}
        color={seal}
      />
      <group position={[0, 0.45, 0.23]} rotation={[0.95, 0, 0]}>
        <mesh>
          <torusGeometry args={[0.158, 0.021, 8, 28]} />
          <meshStandardMaterial color={seal} roughness={0.85} />
        </mesh>
        <group ref={wheel} userData={{ dynamic: true }}>
          <Box size={[0.3, 0.03, 0.03]} color={chrome} />
          <Box position={[0, -0.077, 0]} size={[0.032, 0.15, 0.035]} color={seal} />
        </group>
      </group>
    </>
  );
}

/** A post of the cab: a box section that stands in a square shoe and tapers toward the roof. */
function Pillar({ at, lean = 0, paint }: { at: Vec; lean?: number; paint: string }) {
  return (
    <group position={at} rotation={[lean - Math.PI / 2, 0, 0]}>
      <Hull
        color={paint}
        cuts={[
          { z: -0.38, w: 0.118, h: 0.122, r: 0.024 },
          { z: 0.1, w: 0.108, h: 0.112, r: 0.022 },
          { z: 0.38, w: 0.096, h: 0.102, r: 0.02 },
        ]}
      />
      <Hull
        color={paint}
        end={0.012}
        cuts={[
          { z: -0.38, w: 0.168, h: 0.172, r: 0.028 },
          { z: -0.292, w: 0.16, h: 0.164, r: 0.028 },
        ]}
      />
    </group>
  );
}

/** A small round one on a bent wire. */
function RoundMirror({ side, x }: { side: number; x: number }) {
  return (
    // On a stalk at the foot of the pillar, where it hides nobody's face.
    <group position={[x, 0.2, 0.46]}>
      <Rod from={[0, 0, 0]} to={[side * 0.13, 0.02, 0.1]} radius={0.016} color={chrome} />
      <Rod
        from={[side * 0.13, 0.02, 0.1]}
        to={[side * 0.2, 0.06, 0.13]}
        radius={0.016}
        color={chrome}
      />
      <group position={[side * 0.22, 0.13, 0.13]} rotation={[0, side * 0.24, 0]}>
        <Rod from={[0, 0, -0.028]} to={[0, 0, 0.018]} radius={0.095} color={chrome} segments={22} />
        <Rod from={[0, 0, 0.01]} to={[0, 0, 0.045]} radius={0.06} color={chrome} segments={18} />
        <Rod from={[0, 0, -0.034]} to={[0, 0, -0.02]} radius={0.08} color="#8cb7c5" segments={22} />
      </group>
    </group>
  );
}

/** A tall one between two stays, and a bulging one under it that sees round the corner. */
function TruckMirror({ side, x }: { side: number; x: number }) {
  return (
    <group position={[x, 0.56, 0.42]}>
      {[0.2, -0.24].map((y) => (
        <Rod
          key={y}
          from={[0, y * 0.8, 0]}
          to={[side * 0.24, y, 0.04]}
          radius={0.017}
          color={chrome}
        />
      ))}
      <Rod
        from={[side * 0.24, -0.26, 0.04]}
        to={[side * 0.24, 0.22, 0.04]}
        radius={0.017}
        color={chrome}
      />
      <group position={[side * 0.25, 0.04, 0.03]} rotation={[0, side * 0.24, 0]}>
        <Paint size={[0.15, 0.3, 0.066]} color={seal} />
        <Box position={[0, 0, -0.034]} size={[0.12, 0.265, 0.01]} color="#8cb7c5" />
        <Box position={[0, 0.07, 0.034]} size={[0.13, 0.035, 0.011]} color="#ffaf24" />
      </group>
      <group position={[side * 0.25, -0.185, 0.03]} rotation={[0, side * 0.24, 0]}>
        <Paint size={[0.15, 0.11, 0.07]} color={seal} />
        <Box position={[0, 0, -0.036]} size={[0.12, 0.08, 0.01]} color="#8cb7c5" />
      </group>
    </group>
  );
}

function Mirror({ kind, side, x }: { kind: VehicleKind; side: number; x: number }) {
  if (kind === 'mixer') return <TruckMirror side={side} x={x} />;
  if (kind === 'blower' || kind === 'sprayer' || kind === 'baler')
    return <RoundMirror side={side} x={x} />;
  return (
    <group position={[x, kind === 'bulldozer' ? 0.34 : 0.74, 0.36]}>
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

/** How each roof differs, so that no two machines share a hat. */
const ROOFS: Record<VehicleKind, { crown: number; over: number; visor: number }> = {
  harvester: { crown: 0.05, over: 0.24, visor: 0.12 },
  sprayer: { crown: 0.17, over: 0.12, visor: 0.03 },
  baler: { crown: 0.07, over: 0.16, visor: 0.06 },
  blower: { crown: 0.11, over: 0.1, visor: 0.1 },
  excavator: { crown: 0.04, over: 0.18, visor: 0.05 },
  crane: { crown: 0.04, over: 0.14, visor: 0.02 },
  bulldozer: { crown: 0.03, over: 0.34, visor: 0.14 },
  mixer: { crown: 0.06, over: 0.14, visor: 0.2 },
};

function Roof({ kind, paint, width }: { kind: VehicleKind; paint: string; width: number }) {
  const { crown, over, visor } = ROOFS[kind];
  const half = width / 2,
    top = 1.075 + crown;
  return (
    <>
      <Hull
        color={ivory}
        position={[0, 1, -0.025]}
        end={0.07}
        cuts={[
          { z: -0.6, y: -0.01, w: width + over - 0.12, h: 0.14, r: 0.065, crown: crown * 0.5 },
          { z: -0.36, w: width + over, h: 0.16, r: 0.075, crown },
          { z: 0.3, w: width + over, h: 0.16, r: 0.075, crown },
          {
            z: 0.6 + visor,
            y: -0.02 - visor * 0.16,
            w: width + over - 0.1,
            h: 0.1,
            r: 0.05,
            crown: crown * 0.4,
          },
        ]}
      />
      {/* A hatch with the number, tilted so that it reads from ahead as well as from above. */}
      {kind !== 'baler' && (
        <>
          <Hull
            color={paint}
            position={[0, top - 0.012, 0.12]}
            end={0.02}
            cuts={[
              { z: -0.21, y: 0.13, w: width * 0.6, h: 0.31, r: 0.022 },
              { z: 0.21, w: width * 0.6, h: 0.05, r: 0.022 },
            ]}
          />
          <mesh position={[0, top + 0.15, 0.123]} rotation={[0.554 - Math.PI / 2, 0, 0]}>
            <planeGeometry args={[width * 0.51, width * 0.255]} />
            <meshStandardMaterial map={fleetBadge(kind)} roughness={0.55} />
          </mesh>
        </>
      )}
      {kind === 'mixer' &&
        [-0.42, -0.21, 0, 0.21, 0.42].map((x) => (
          <Box
            key={x}
            position={[x * width, 1.055, 0.66]}
            size={[0.09, 0.05, 0.07]}
            color="#ff9d1e"
          />
        ))}
      {kind === 'mixer' &&
        [-1, 1].map((side) => (
          <group key={side} position={[side * (half - 0.1), top + 0.075, -0.2]}>
            {/* Air horns: this one wants the road to itself. */}
            <Rod from={[0, 0, -0.26]} to={[0, 0, 0.16]} radius={0.028} color={chrome} />
            <Hull
              color={chrome}
              cuts={[
                { z: 0.1, w: 0.06, h: 0.06, r: 0.03 },
                { z: 0.24, w: 0.09, h: 0.09, r: 0.045 },
                { z: 0.33, w: 0.16, h: 0.16, r: 0.08 },
              ]}
              end={0.01}
            />
            {[-0.18, 0.08].map((z) => (
              <Rod key={z} from={[0, -0.09, z]} to={[0, 0.01, z]} radius={0.022} color={seal} />
            ))}
          </group>
        ))}
      {kind === 'harvester' &&
        [-1, 1].map((side) => (
          <group key={side} position={[side * (half - 0.08), top + 0.05, 0.42]}>
            {/* The harvest goes on after dark. */}
            <Box position={[0, -0.05, 0]} size={[0.05, 0.08, 0.05]} color={seal} />
            <Paint size={[0.24, 0.15, 0.11]} color={seal} />
            <group position={[0, 0, 0.058]}>
              <Lens r={0.058} glow={0.7} />
            </group>
          </group>
        ))}
      {kind === 'crane' && (
        <group position={[0, 1.02, 0.68]} rotation={[0.24, 0, 0]}>
          {/* A cage over the windscreen for what may come off the hook. */}
          {[-0.36, -0.18, 0, 0.18, 0.36].map((x) => (
            <Rod
              key={x}
              from={[x * width * 1.2, 0.08, -0.12]}
              to={[x * width * 1.2, -0.12, 0.09]}
              radius={0.015}
              color={paint}
            />
          ))}
          {[
            [0.08, -0.12],
            [-0.12, 0.09],
          ].map(([y, z]) => (
            <Rod
              key={y}
              from={[-width * 0.47, y, z]}
              to={[width * 0.47, y, z]}
              radius={0.024}
              color={paint}
            />
          ))}
        </group>
      )}
      {kind === 'baler' &&
        [-1, 1].map((side) => (
          <Rod
            key={side}
            from={[side * (half - 0.04), top + 0.03, -0.46]}
            to={[side * (half - 0.04), top + 0.02, 0.5]}
            radius={0.03}
            color={paint}
          />
        ))}
      {kind === 'blower' && (
        <>
          {/* A ram scoop: this one lives on air. */}
          <Hull
            color={paint}
            position={[0, top + 0.03, -0.1]}
            end={0.03}
            cuts={[
              { z: -0.62, y: -0.05, w: 0.14, h: 0.06, r: 0.03 },
              { z: -0.2, y: 0.02, w: 0.36, h: 0.17, r: 0.08 },
              { z: 0.06, y: 0.04, w: 0.44, h: 0.21, r: 0.09 },
            ]}
          />
          <Box position={[0, top + 0.07, -0.028]} size={[0.34, 0.12, 0.02]} color="#101922" />
        </>
      )}
      {kind === 'sprayer' && (
        <Hull
          color={paint}
          position={[0, 1.13, -0.52]}
          cuts={[
            { z: -0.2, w: 0.5, h: 0.2, r: 0.07 },
            { z: 0.14, w: 0.56, h: 0.24, r: 0.08 },
          ]}
        />
      )}
      {kind === 'bulldozer' &&
        [-1, 1].map((side) => (
          <group key={side}>
            {/* The bars that hold if it rolls over. */}
            <Rod
              from={[side * (half + 0.1), 0.02, -0.5]}
              to={[side * (half + 0.1), 0.95, -0.5]}
              radius={0.05}
              color={paint}
            />
            <Rod
              from={[side * (half + 0.1), 0.0, 0.36]}
              to={[side * (half + 0.1), 0.95, 0.52]}
              radius={0.05}
              color={paint}
            />
          </group>
        ))}
      {kind === 'excavator' &&
        [-1, 1].map((side) => (
          <Rod
            key={side}
            from={[side * (half - 0.02), top + 0.06, -0.46]}
            to={[side * (half - 0.02), top + 0.06, 0.42]}
            radius={0.022}
            color={seal}
          />
        ))}
    </>
  );
}

// Origin at the cab floor. Offset the crawler cabs to clear the boom, bring
// the truck cab ahead of the drum, and lower the baler below the turntable.
export function VehicleCab({ kind, paint, vehicle, sim }: CabProps) {
  const { narrow, x, y, z, width, height } = cabLayout(kind);
  const half = width / 2;
  const bend = useMemo(() => ({ bend: cabBend(kind) }), [kind]);
  return (
    <group position={[x, y, z]} scale={[1, height, 1]} userData={bend}>
      <Hull
        color={paint}
        position={[0, 0.095, 0]}
        cuts={[
          { z: -0.53, w: width + 0.06, h: 0.29, r: 0.07, top: 0.96 },
          { z: 0.54, w: width + 0.06, h: 0.29, r: 0.07, top: 0.96 },
        ]}
      />
      <Paint position={[0, 0.233, 0]} size={[width, 0.074, 0.999]} color={seal} />
      <group userData={stiff}>
        <Interior kind={kind} paint={paint} vehicle={vehicle} />
      </group>
      <group position={[0, 0.583, 0.457]} rotation={[-0.12, 0, 0]}>
        <Window width={width - 0.094} height={0.68} />
        <Box position={[0, 0.332, 0]} size={[width - 0.06, 0.054, 0.072]} color={seal} />
        <Box position={[0, -0.323, 0]} size={[width - 0.06, 0.038, 0.045]} color={seal} />
        <Box
          position={[0.0, -0.268, 0.018]}
          size={[width * 0.3, 0.025, 0.022]}
          rotation={[0, 0, 0.16]}
          color={seal}
        />
        <Paint
          position={[width * 0.17, -0.25, 0.035]}
          size={[width * 0.5, 0.034, 0.023]}
          rotation={[0, 0, 0.03]}
          color="#263846"
        />
        <Box position={[-width * 0.13, -0.297, 0.03]} size={[0.078, 0.04, 0.036]} color={chrome} />
      </group>
      <group position={[0, 0.573, -0.468]} rotation={[0, Math.PI, 0]}>
        <Window width={width - 0.1} height={0.66} />
      </group>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Pillar at={[side * (half - 0.05), 0.57, 0.428]} lean={-0.12} paint={paint} />
          <Pillar at={[side * (half - 0.058), 0.57, -0.431]} paint={paint} />
          <group
            position={[side * (half - 0.023), 0.571, -0.01]}
            rotation={[0, (side * Math.PI) / 2, 0]}
          >
            <Window width={0.85} height={0.679} />
            <Box position={[side * 0.207, 0, 0.007]} size={[0.049, 0.683, 0.04]} color={seal} />
            <Box position={[side * 0.207, 0, 0.032]} size={[0.02, 0.68, 0.013]} color={chrome} />
          </group>
          {/* The foot of the door, hung at its front edge, and a rail to pull oneself up by. */}
          <Panel
            at={[side * (half + 0.026), 0.088, 0.095]}
            turn={[0, (side * Math.PI) / 2, 0]}
            w={0.66}
            h={0.21}
            color={paint}
            hinge={-side}
            latch={false}
          />
          <Grab
            at={[side * (half + 0.008), 0.55, -0.431]}
            turn={[0, (side * Math.PI) / 2, 0]}
            long={0.44}
          />
          <Paint
            position={[side * (half + 0.042), 0.138, -0.13]}
            size={[0.054, 0.056, 0.205]}
            color={seal}
          />
          <Box
            position={[side * (half + 0.075), 0.144, -0.13]}
            size={[0.021, 0.022, 0.155]}
            color={chrome}
          />
          {!(side === 1 && (kind === 'harvester' || narrow)) && (
            <Mirror kind={kind} side={side} x={side * (half - 0.03)} />
          )}
        </group>
      ))}
      <Paint position={[0, 0.913, -0.025]} size={[width + 0.09, 0.096, 1.068]} color={seal} />
      <Roof kind={kind} paint={paint} width={width} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Paint
            position={[side * (half - 0.086), 0.952, 0.558]}
            size={[0.249, 0.124, 0.096]}
            color={seal}
          />
          {[-1, 1].map((i) => (
            <group key={i} position={[side * (half - 0.086) + i * 0.054, 0.953, 0.606]}>
              <Lens r={0.045} glow={0.9} />
            </group>
          ))}
        </group>
      ))}
      <group position={[0, 1.07 + ROOFS[kind].crown, -0.302]} userData={stiff}>
        <Beacon sim={sim} vehicle={vehicle} />
      </group>
    </group>
  );
}
