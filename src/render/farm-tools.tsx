import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, Group, Shape } from 'three';
import { Random } from '../sim/data';
import { PRESS } from '../sim/projectiles';
import {
  Badge,
  Bead,
  Pickup,
  Shaft,
  farmTexture,
  gold,
  ink,
  ivory,
  silver,
  steel,
} from './farm-parts';
import { Hose, Plate, Rod, Stripes } from './construction-parts';
import { Arch, Ball, Hull } from './bodywork';
import { Box, Coat, Enamel, Paint, type Vec } from './vehicle-parts';
import { worn } from './vehicle-paint';
import { knifeSection } from './vehicle-shapes';
import { useRest } from './tool-rest';
import type { VehicleToolProps } from './vehicle-tool-props';
import { Bolts, Nozzle, Ram, TurbineWheel } from './equipment';
import { THRESHER, THRESHER_R } from './farm-upgrades';
import { Panel, Seam } from './panels';
import { UPGRADE_COLORS } from './vehicle-appearance';
import { ToolUpgrades } from './vehicle-upgrades';

const sides = [-1, 1];
const moving = { dynamic: true };

export function FarmTools(props: VehicleToolProps) {
  switch (props.kind) {
    case 'harvester':
      return <Harvester {...props} />;
    case 'sprayer':
      return <Sprayer {...props} />;
    case 'baler':
      return <Baler {...props} />;
    case 'blower':
      return <Blower {...props} />;
    default:
      return null;
  }
}

/** The lid over the reel drive: a pressed panel with louvres, on four bolts, and a tie-down. */
function CheekCover({ s }: { s: number }) {
  return (
    <group position={[s * 0.117, 0.0, 0.14]}>
      <Paint size={[0.05, 0.27, 0.5]} color={ivory} />
      <Paint position={[s * 0.012, 0, 0]} size={[0.05, 0.2, 0.42]} color={ink} />
      {[-0.13, -0.065, 0, 0.065, 0.13].map((z) => (
        <Box
          key={z}
          position={[s * 0.038, 0, z]}
          rotation={[0, s * 0.5, 0]}
          size={[0.02, 0.15, 0.04]}
          color={steel}
        />
      ))}
      <Bolts
        way={s > 0 ? 'x' : '-x'}
        r={0.017}
        at={[
          [s * 0.026, 0.115, -0.225],
          [s * 0.026, 0.115, 0.225],
          [s * 0.026, -0.115, -0.225],
          [s * 0.026, -0.115, 0.225],
        ]}
      />
    </group>
  );
}

function Harvester({ c, tiers, appearance, tool, reel, cockpit, onShow }: VehicleToolProps) {
  const lift = tiers.unique >= 2 ? 0.78 : 0.58,
    drop = useRest(tool, onShow, tiers),
    wide = tiers.unique >= 1;
  const knife = useRef<Group>(null);
  const leftRotor = useRef<Group>(null);
  const rightRotor = useRef<Group>(null);
  useFrame(() => {
    if (tool.current) tool.current.position.y = lift - drop.current;
    // An eccentric drive from the reel shaft powers the reciprocating knife.
    if (!reel.current) return;
    const phase = reel.current.rotation.x;
    if (knife.current) knife.current.position.x = Math.sin(phase * 2) * 0.053;
    if (leftRotor.current) leftRotor.current.rotation.z = phase * 1.4;
    if (rightRotor.current) rightRotor.current.rotation.z = -phase * 1.4;
  });
  return (
    <>
      <group position={[0, 1.08, 0.74]} rotation={[0.38, 0, 0]}>
        <Hull
          color={c}
          end={0.08}
          cuts={[
            { z: -0.66, y: -0.08, w: 1.36, h: 0.5, r: 0.14, crown: 0.015 },
            { z: 0, y: -0.03, w: 1.24, h: 0.42, r: 0.13, crown: 0.02 },
            { z: 0.6, y: -0.02, w: 1.04, h: 0.38, r: 0.12, crown: 0.01 },
          ]}
          seams={[-0.44, 0.44]}
        />
        <Paint position={[0, 0.18, 0]} size={[0.82, 0.055, 0.76]} color={ink} />
        {Array.from({ length: 7 }, (_, i) => (
          <Box
            key={i}
            position={[0, 0.212, (i - 3) * 0.094]}
            rotation={[-0.22, 0, 0]}
            size={[0.74, 0.035, 0.049]}
            color={steel}
          />
        ))}
        {sides.map((s) => (
          <group key={s}>
            <Box position={[s * 0.49, 0.183, 0]} size={[0.058, 0.015, 0.92]} color={ivory} />
            {/* The lid is held down by a rubber strap on each side. */}
            <group position={[s * 0.45, 0.19, 0.24]}>
              <Box size={[0.13, 0.03, 0.05]} color={ink} />
              <Box position={[s * 0.05, 0.018, 0]} size={[0.05, 0.022, 0.07]} color={silver} />
            </group>
          </group>
        ))}
        <Seam at={[0, 0.186, 0.455]} turn={[-Math.PI / 2, 0, 0]} long={1.02} />
        <Bolts
          r={0.018}
          at={[-0.4, -0.13, 0.13, 0.4].map((x) => [x, 0.182, 0.505] as [number, number, number])}
        />
      </group>
      {sides.map((s) => (
        <Hose
          key={s}
          radius={0.026}
          points={[
            [s * 0.47, 1.13, 0.82],
            [s * 0.6, 1.17, 1.12],
            [s * 0.7, 1.01, 1.39],
            [s * 0.81, lift + 0.12, 1.41],
          ]}
        />
      ))}
      <group
        ref={tool}
        userData={moving}
        position={[0, lift, 1.45]}
        scale={[appearance.toolWidth, 1, 1]}
      >
        {/* The raised crossbar and turbines run right through the driver's sightline. */}
        <ToolUpgrades
          kind="harvester"
          upgrades={cockpit && tiers.unique >= 4 ? { ...tiers, unique: 3 } : tiers}
          paint={c}
          turning
        />
        {!cockpit &&
          tiers.unique >= 5 &&
          sides.map((s) => (
            <group
              key={s}
              position={[s * THRESHER[0], THRESHER[1], THRESHER[2]]}
              ref={s < 0 ? leftRotor : rightRotor}
              userData={moving}
            >
              <TurbineWheel r={THRESHER_R} accent={UPGRADE_COLORS.unique} />
            </group>
          ))}
        {/* A trough of sheet metal, its upper lip rolled forward over the reel. */}
        <group rotation={[0, Math.PI / 2, 0]}>
          <Hull
            color={c}
            end={0.03}
            cuts={[
              { z: -1.62, w: 0.3, h: 0.4, r: 0.12, y: 0.03 },
              { z: 1.62, w: 0.3, h: 0.4, r: 0.12, y: 0.03 },
            ]}
          />
        </group>
        <Shaft at={[0, 0.27, -0.02]} axis="x" r={0.06} length={3.2} color={c} />
        <Box position={[0, 0.1, 0.092]} size={[3.02, 0.05, 0.02]} color={ivory} />
        <Paint position={[0, -0.146, 0.26]} size={[3.25, 0.105, 0.68]} color={ink} />
        {/* The floor the crop slides over: straw keeps it bright, pressed ribs keep it stiff. */}
        <mesh position={[0, -0.09, 0.33]} receiveShadow>
          <boxGeometry args={[2.86, 0.018, 0.54]} />
          <Coat color="#48565f" finish="metal" />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <group key={i} position={[(i - 5.5) * 0.216, -0.081, 0.33]}>
            <Shaft at={[0, 0, 0]} axis="z" r={0.018} length={0.48} color="#7d8b94" facets={10} />
          </group>
        ))}
        <group ref={reel} userData={moving} position={[0, 0.341, 0.36]}>
          <Pickup />
        </group>
        {sides.map((s) => (
          <group key={s} position={[s * 1.54, 0, 0]}>
            {/* The snout that parts the crop: a tall cheek that runs out into a nose. On a wider
                table it stands further out, and here only a rib is left to carry the reel. */}
            <Hull
              color={c}
              end={0.05}
              cuts={[
                { z: -0.24, y: 0.05, w: 0.2, h: 0.46, r: 0.09 },
                { z: 0.12, y: 0.12, w: 0.25, h: 0.66, r: 0.115 },
                ...(wide
                  ? [
                      { z: 0.42, y: 0.14, w: 0.24, h: 0.56, r: 0.11 },
                      { z: 0.6, y: 0.16, w: 0.2, h: 0.4, r: 0.095 },
                    ]
                  : [
                      { z: 0.46, y: 0.08, w: 0.26, h: 0.56, r: 0.12 },
                      { z: 0.82, y: -0.04, w: 0.21, h: 0.3, r: 0.1 },
                      { z: 1.14, y: -0.13, w: 0.09, h: 0.12, r: 0.045 },
                    ]),
              ]}
            />
            {!wide && (
              <>
                <Paint position={[0, -0.19, 0.4]} size={[0.2, 0.07, 1.1]} color={ink} />
                <CheekCover s={s} />
              </>
            )}
            <Shaft at={[0, 0.34, 0.36]} axis="x" r={0.19} length={0.21} color={c} facets={20} />
            <Shaft
              at={[s * 0.11, 0.34, 0.36]}
              axis="x"
              r={0.127}
              length={0.042}
              color={ink}
              facets={16}
            />
            <Shaft
              at={[s * 0.14, 0.34, 0.36]}
              axis="x"
              r={0.07}
              length={0.044}
              color={gold}
              facets={6}
            />
            {(wide ? [] : [0, 1, 2]).map((n) => (
              <Hull
                key={n}
                color={ivory}
                end={0.008}
                position={[0, 0, 0.6 + n * 0.12]}
                rotation={[0.34, 0, 0]}
                cuts={[0, 0.045].map((z) => ({
                  z,
                  y: 0.015 - n * 0.015,
                  w: 0.262 - n * 0.02,
                  h: 0.46 - n * 0.07,
                  r: 0.11,
                }))}
              />
            ))}
          </group>
        ))}
        <group ref={knife} userData={moving}>
          <Box position={[0, -0.13, 0.606]} size={[2.85, 0.04, 0.1]} color={steel} />
          {Array.from({ length: 13 }, (_, i) => (
            <group key={i} position={[(i - 6) * 0.216, -0.122, 0.62]}>
              <mesh geometry={knifeSection(0.21, 0.34, 0.022)} castShadow receiveShadow>
                <Coat color="#74848e" finish="metal" />
              </mesh>
              {sides.map((s) => (
                <Shaft
                  key={s}
                  at={[s * 0.05, 0.026, 0]}
                  axis="y"
                  r={0.016}
                  length={0.018}
                  color={ink}
                />
              ))}
            </group>
          ))}
        </group>
        {/* Cast fingers hold the crop against the blades that run between them. */}
        {Array.from({ length: 14 }, (_, i) => (
          <group key={i} position={[(i - 6.5) * 0.216, -0.152, 0.6]}>
            <Shaft
              at={[0, 0, 0.21]}
              axis="z"
              r={0.034}
              end={0.01}
              length={0.46}
              facets={10}
              color={steel}
            />
            <Box position={[0, 0.03, 0.02]} size={[0.07, 0.03, 0.09]} color={ink} />
          </group>
        ))}
      </group>
      {/* A folded unloading auger clears the driver mirror and the front wheel. */}
      <Paint position={[0.76, 1.34, -0.69]} size={[0.45, 0.22, 0.44]} color={c} />
      <Shaft at={[0.95, 1.54, -0.69]} axis="y" r={0.153} length={0.48} color={ink} />
      <group position={[0.95, 1.8, -0.63]} rotation={[-0.093, 0.09, 0]}>
        <Shaft at={[0, 0, 0.093]} axis="z" r={0.144} length={1.68} color={c} facets={20} />
        {[-0.704, -0.18, 0.68, 0.8].map((z) => (
          <Shaft
            key={z}
            at={[0, 0, z]}
            axis="z"
            r={0.15}
            length={0.062}
            color={z > 0 ? ivory : ink}
            facets={20}
          />
        ))}
        <Paint
          position={[0, -0.02, 0.97]}
          rotation={[0.56, 0, 0]}
          size={[0.32, 0.31, 0.38]}
          color={ink}
        />
        <Paint position={[0, -0.16, 1.05]} size={[0.345, 0.094, 0.32]} color={gold} />
        <Box position={[0, -0.209, 1.05]} size={[0.273, 0.013, 0.254]} color={ink} />
      </group>
    </>
  );
}

/** What lifts the boom: two pairs of arms from the frame to a mast, and a ram that lifts them. */
function BoomCarrier({ c }: { c: string }) {
  return (
    <>
      <Paint position={[0, 0.66, 1.0]} size={[1.02, 0.2, 0.16]} color={ink} />
      {sides.map((s) => (
        <group key={s}>
          <Paint position={[s * 0.44, 0.74, 1.07]} size={[0.13, 0.42, 0.12]} color={ink} />
          <Rod from={[s * 0.44, 0.6, 1.08]} to={[s * 0.44, 0.82, 1.48]} radius={0.045} color={c} />
          <Rod from={[s * 0.44, 0.88, 1.08]} to={[s * 0.44, 1.1, 1.48]} radius={0.045} color={c} />
          <Paint position={[s * 0.44, 1.08, 1.49]} size={[0.12, 0.72, 0.07]} color={c} />
          {[
            [0.6, 1.08],
            [0.88, 1.08],
            [0.82, 1.48],
            [1.1, 1.48],
          ].map(([y, z]) => (
            <Shaft
              key={`${y}${z}`}
              at={[s * 0.505, y, z]}
              axis="x"
              r={0.035}
              length={0.05}
              facets={6}
              color={silver}
            />
          ))}
        </group>
      ))}
      <Paint position={[0, 0.78, 1.49]} size={[0.98, 0.1, 0.09]} color={ink} />
      <Ram from={[0, 0.62, 1.09]} to={[0, 1.04, 1.47]} r={0.055} accent={gold} />
    </>
  );
}

function Sprayer({ c, tiers, appearance, tool, cockpit, sim, vehicle, working }: VehicleToolProps) {
  const needle = useRef<Group>(null);
  const valves = useRef<Group>(null);
  useFrame(({ clock }) => {
    const age =
      sim && vehicle
        ? sim.effectTick - vehicle.firedTick
        : working
          ? (clock.elapsedTime * 60) % 20
          : Infinity;
    const t = age >= 0 && age < 20 ? age : 0;
    // The valve rail opens, springs back and settles. Pressure peaks at the
    // instant of release and falls away with a damped bounce on the gauge.
    const surge = Math.sin(t * Math.PI * 0.15) * Math.exp(-t * 0.18);
    if (needle.current) needle.current.rotation.z = 0.47 - 2.4 * surge;
    if (valves.current) valves.current.rotation.x = -0.07 - 0.25 * surge;
  });
  return (
    <group ref={tool} userData={moving}>
      {!cockpit && <ToolUpgrades kind="sprayer" upgrades={tiers} mount="tank" paint={c} />}
      <group position={[0, 1.354, 0.662]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.53, 0.53, 0.9, 32, 1, true]} />
          <meshPhysicalMaterial
            map={farmTexture('tank')}
            roughness={0.3}
            clearcoat={0.6}
            {...worn('tank')}
          />
        </mesh>
        {sides.map((s) => (
          <group key={s}>
            <mesh position={[0, 0, s * 0.45]} scale={[1, 1, 0.31]} castShadow receiveShadow>
              <sphereGeometry args={[0.53, 32, 12]} />
              <Enamel color="#e2eeae" finish="tank" />
            </mesh>
            <Shaft
              at={[0, 0, s * 0.337]}
              axis="z"
              r={0.548}
              length={0.102}
              color={ink}
              facets={32}
            />
            <Shaft
              at={[0, 0, s * 0.337]}
              axis="z"
              r={0.554}
              length={0.055}
              color={silver}
              facets={32}
            />
          </group>
        ))}
        <Shaft at={[0, 0.532, 0]} axis="y" r={0.16} length={0.082} color={ink} />
        <Shaft at={[0, 0.598, 0]} axis="y" r={0.176} length={0.072} color={gold} />
        <Box position={[0, 0.64, 0]} size={[0.258, 0.049, 0.066]} color={ink} />
        <Shaft at={[0, 0.064, 0.594]} axis="z" r={0.248} length={0.098} color={ink} facets={32} />
        <Bead at={[0, 0.064, 0.638]} r={0.216} wire={0.022} color={silver} />
        <group position={[0, 0.064, 0.645]}>
          <Badge mark="dial" r={0.203} />
          <group ref={needle} userData={moving}>
            <Box position={[0, 0.055, 0.01]} size={[0.022, 0.172, 0.014]} color="#dc4526" />
          </group>
          <Shaft at={[0, 0, 0.02]} axis="z" r={0.032} length={0.035} color={ink} />
        </group>
      </group>
      {sides.map((s) => (
        <group key={s}>
          <Shaft at={[s * 0.46, 1.481, 0.65]} axis="x" r={0.07} length={0.177} color={gold} />
          <Hose
            points={[
              [s * 0.52, 1.481, 0.65],
              [s * 0.73, 1.62, 0.82],
              [s * 1.12, 1.56, 1.36],
              [s * 1.33, 1.32, 1.56],
            ]}
            radius={0.038}
          />
          <Shaft
            at={[s * 1.319, 1.379, 1.56]}
            r={0.06}
            length={0.091}
            axis="y"
            facets={6}
            color={gold}
          />
          <Paint position={[s * 0.327, 1.11, 1.297]} size={[0.093, 0.125, 0.578]} color={steel} />
        </group>
      ))}
      {!cockpit && <BoomCarrier c={c} />}
      {/* Only the boom grows with its reach. The round tank keeps its shape. */}
      <group scale={[appearance.reach, 1, 1]}>
        {!cockpit && <ToolUpgrades kind="sprayer" upgrades={tiers} mount="boom" paint={c} />}
        <Paint position={[0, 1.353, 1.56]} size={[4.8, 0.067, 0.094]} color={c} />
        {sides.map((s) => (
          <group key={s}>
            {Array.from({ length: 7 }, (_, i) => (
              <Box
                key={i}
                position={[s * (0.2 + i * 0.327), 1.244, 1.56]}
                size={[0.042, 0.37, 0.05]}
                rotation={[0, 0, (i % 2 ? -1 : 1) * s * 1.02]}
                color="#36765d"
              />
            ))}
            <Paint position={[s * 2.37, 1.24, 1.56]} size={[0.137, 0.346, 0.207]} color={c} />
            <Box position={[s * 2.37, 1.24, 1.671]} size={[0.093, 0.17, 0.023]} color={gold} />
            <Shaft
              at={[s * 2.37, 1.365, 1.672]}
              axis="z"
              r={0.027}
              length={0.035}
              facets={6}
              color={silver}
            />
          </group>
        ))}
        <Shaft at={[0, 1.13, 1.56]} axis="x" r={0.058} length={4.84} color={ink} />
        <group ref={valves} userData={moving} position={[0, 1.13, 1.56]}>
          {[-2, -1, 0, 1, 2].map((x) => (
            <group key={x} position={[x, 0, 0]} rotation={[0, x * 0.137, 0]}>
              <Shaft at={[0, -0.084, 0]} axis="y" r={0.05} length={0.198} color={silver} />
              <Shaft at={[0, 0, 0]} axis="x" r={0.09} length={0.166} color={c} />
              {sides.map((e) => (
                <Shaft
                  key={e}
                  at={[e * 0.085, 0, 0]}
                  axis="x"
                  r={0.098}
                  length={0.024}
                  color={ink}
                />
              ))}
              <Nozzle at={[0, -0.2, -0.07]} r={0.082} long={0.24} accent={ink} color={gold} />
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

/**
 * Where the straw is rolled up before it goes to the press: a drum between two round doors, with a
 * coil of straw behind the spokes.
 */
function RollingChamber({ c }: { c: string }) {
  return (
    <group position={[0, 1.27, 0.7]} scale={[1.08, 1.27, 1.27]}>
      <Shaft at={[0, 0, 0]} axis="x" r={0.64} length={1.14} color={c} facets={44} />
      {[-0.36, 0.36].map((x) => (
        <group key={x}>
          <Shaft
            at={[x, 0, 0]}
            axis="x"
            r={0.647}
            length={0.104}
            color={ink}
            facets={44}
            cast={false}
          />
          <Shaft
            at={[x, 0, 0]}
            axis="x"
            r={0.66}
            length={0.07}
            color={ivory}
            facets={44}
            cast={false}
          />
        </group>
      ))}
      {/* Below the window a hatch to clear a jam by, and rivets where the sheet is lapped. */}
      <group rotation={[-0.1, 0, 0]}>
        <Panel at={[0, 0, 0.638]} w={0.56} h={0.2} color={c} />
      </group>
      {sides.map((s) =>
        [0.05, 0.3, 0.55, 0.8, 1.05, 1.3, 1.55].map((a) => (
          <group key={`${s}${a}`} rotation={[-a, 0, 0]}>
            <Shaft
              at={[s * 0.47, 0, 0.643]}
              axis="z"
              r={0.021}
              length={0.022}
              color={silver}
              facets={12}
              cast={false}
            />
          </group>
        )),
      )}
      {/* A window in the gate: rubber belts roll the straw into a bale behind it. */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.648, 0.648, 0.58, 18, 1, true, 0.34, 1.06]} />
        <meshStandardMaterial map={farmTexture('straw')} roughness={0.95} />
      </mesh>
      {[-0.21, -0.07, 0.07, 0.21].map((x) => (
        <Arch
          key={x}
          position={[x, 0, 0]}
          r={0.648}
          thick={0.018}
          wide={0.085}
          from={0.34}
          to={1.4}
          color={ink}
        />
      ))}
      {[0.32, 1.42].map((a) => (
        <group key={a} rotation={[-a, 0, 0]}>
          <Paint position={[0, 0, 0.65]} size={[0.66, 0.075, 0.07]} color={ink} />
          <Shaft at={[0, 0, 0.69]} axis="x" r={0.024} length={0.56} color={silver} />
          {sides.map((s) => (
            <Shaft
              key={s}
              at={[s * 0.29, 0, 0.69]}
              axis="x"
              r={0.034}
              length={0.03}
              color={gold}
              facets={6}
            />
          ))}
        </group>
      ))}
      {sides.map((s) => (
        <group key={s} position={[s * 0.57, 0, 0]} rotation={[0, (s * Math.PI) / 2, 0]}>
          <Shaft at={[0, 0, 0.02]} axis="z" r={0.665} length={0.09} color={ink} facets={44} />
          <Bead at={[0, 0, 0.065]} r={0.6} wire={0.05} color={c} />
          {/* The hoop is bolted together from six pieces, with a pale lip round the window. */}
          <Bead at={[0, 0, 0.1]} r={0.553} wire={0.012} color={ivory} />
          {Array.from({ length: 6 }, (_, i) => (
            <group key={i} rotation={[0, 0, (i * Math.PI) / 3 + 0.2 + Math.PI / 6]}>
              <Paint position={[0.603, 0, 0.093]} size={[0.088, 0.13, 0.05]} color={ink} />
              {sides.map((e) => (
                <Shaft
                  key={e}
                  at={[0.603, e * 0.036, 0.122]}
                  axis="z"
                  r={0.017}
                  length={0.02}
                  color={silver}
                  facets={6}
                />
              ))}
            </group>
          ))}
          <mesh position={[0, 0, 0.068]}>
            <circleGeometry args={[0.56, 36]} />
            <meshStandardMaterial map={farmTexture('straw')} roughness={0.95} />
          </mesh>
          {[0.17, 0.31, 0.45].map((r) => (
            <Bead key={r} at={[0, 0, 0.07]} r={r} wire={0.022} color="#c98f2e" />
          ))}
          {[0, 1, 2].map((i) => (
            <group key={i} rotation={[0, 0, (i * Math.PI) / 3 + 0.2]}>
              <Paint position={[0, 0, 0.1]} size={[1.16, 0.07, 0.045]} color={c} />
              {/* Pressed channels keep the spokes stiff. */}
              {sides.map((e) => (
                <Box
                  key={e}
                  position={[e * 0.355, 0, 0.1225]}
                  size={[0.3, 0.022, 0.006]}
                  color={ink}
                />
              ))}
            </group>
          ))}
          <Shaft at={[0, 0, 0.11]} axis="z" r={0.16} length={0.08} color={gold} facets={28} />
          <Shaft at={[0, 0, 0.16]} axis="z" r={0.06} length={0.05} color={silver} facets={6} />
        </group>
      ))}
    </group>
  );
}

/** The lip of the baler from its side, a strap's thickness larger, as [ahead, up]. */
const LIP: [number, number][] = [
  [-0.4, 0.322],
  [0.14, 0.302],
  [0.44, 0.202],
  [0.56, 0.115],
  [0.582, 0.05],
  [0.582, -0.05],
  [0.54, -0.105],
  [0.44, -0.142],
  [0.14, -0.2],
  [-0.4, -0.3],
];

/** It eats its way along the field: a jaw over the pickup, teeth, and a cheek on either side. */
function Mouth({ c }: { c: string }) {
  return (
    <>
      <Hull
        color={c}
        position={[0, 1.02, 1.22]}
        cuts={[
          { z: -0.5, w: 1.3, h: 0.62, r: 0.14 },
          { z: 0.14, y: 0.05, w: 1.4, h: 0.48, r: 0.2 },
          { z: 0.44, y: 0.03, w: 1.5, h: 0.32, r: 0.15 },
          { z: 0.56, y: 0, w: 1.44, h: 0.2, r: 0.09 },
        ]}
      />
      <Paint position={[0, 0.9, 1.5]} size={[1.3, 0.12, 0.36]} color={ink} />
      {/* Two straps hold the lip down, and slots in it let the dust out. */}
      {sides.map((s) => (
        <group key={s}>
          <Plate
            position={[s * 0.5, 1.02, 1.22]}
            width={0.09}
            bevel={0.012}
            color={ink}
            outline={LIP}
          />
          <Bolts
            way="z"
            r={0.024}
            at={[
              [s * 0.5, 1.03, 1.798],
              [s * 0.5, 1.15, 1.752],
            ]}
          />
        </group>
      ))}
      {[-2, -1, 0, 1, 2].map((i) => (
        <group key={i} position={[i * 0.15, 1.2, 1.63]} rotation={[0.52, 0, 0]}>
          <Paint size={[0.085, 0.05, 0.2]} color={ink} />
        </group>
      ))}
      {/* The wind guard: a rail of spring tines that presses the straw down on the pickup. */}
      <Shaft at={[0, 0.93, 1.7]} axis="x" r={0.034} length={1.3} color={steel} />
      {Array.from({ length: 11 }, (_, i) => (i - 5) * 0.118).map((x) => (
        <group key={x} position={[x, 0.93, 1.7]}>
          <Shaft at={[0, 0, 0]} axis="x" r={0.05} length={0.04} color={ink} />
          <Hose
            points={[
              [0, 0, 0],
              [0, -0.04, 0.12],
              [0, -0.13, 0.2],
              [0, -0.24, 0.2],
            ]}
            radius={0.0145}
            color={silver}
          />
        </group>
      ))}
      {sides.map((s) => (
        <group key={s} position={[s * 0.86, 0.5, 1.4]}>
          <Hull
            color={c}
            end={0.03}
            cuts={[
              { z: -0.06, w: 0.25, h: 0.64, r: 0.11 },
              { z: 0.26, y: -0.03, w: 0.24, h: 0.54, r: 0.11 },
              { z: 0.52, y: -0.12, w: 0.15, h: 0.3, r: 0.07 },
              { z: 0.68, y: -0.2, w: 0.07, h: 0.12, r: 0.03 },
            ]}
          />
          {/* A wear plate over the lower half, a pressed rib above it, and the pin it swings on. */}
          <Plate
            position={[s * 0.112, 0, 0]}
            width={0.05}
            bevel={0.014}
            color={ink}
            outline={[
              [-0.02, -0.06],
              [0.24, -0.08],
              [0.46, -0.16],
              [0.62, -0.25],
              [0.44, -0.27],
              [-0.02, -0.29],
            ]}
          />
          <Plate
            position={[s * 0.118, 0, 0]}
            width={0.034}
            bevel={0.012}
            color={c}
            outline={[
              [-0.03, 0.05],
              [0.2, 0.03],
              [0.36, -0.02],
              [0.3, 0.13],
              [0.14, 0.24],
              [-0.03, 0.25],
            ]}
          />
          <group position={[s * 0.139, -0.16, 0.2]} rotation={[0, (s * Math.PI) / 2, 0]}>
            <Stripes position={[0, 0, 0]} rotation={[0, 0, 0]} width={0.36} height={0.09} />
          </group>
          <Bolts
            way={s > 0 ? 'x' : '-x'}
            r={0.018}
            at={[
              [s * 0.136, -0.24, 0.03],
              [s * 0.136, -0.24, 0.4],
              [s * 0.136, -0.2, 0.5],
            ]}
          />
          <Shaft
            at={[s * 0.13, 0.13, 0.1]}
            axis="x"
            r={0.066}
            length={0.05}
            color={gold}
            facets={24}
          />
          <Shaft
            at={[s * 0.15, 0.13, 0.1]}
            axis="x"
            r={0.036}
            length={0.04}
            color={silver}
            facets={6}
          />
        </group>
      ))}
    </>
  );
}

/** Stalks on the face of the bale in the muzzle, from their root to their tip. */
const TUFTS = (() => {
  const rng = new Random(414);
  return Array.from({ length: 46 }, (_, i) => {
    const [x, y] = [(rng.next() - 0.5) * 0.6, (rng.next() - 0.5) * 0.42],
      long = 0.05 + rng.next() * 0.07,
      turn = rng.next() * 6.28;
    return {
      at: [x, y, -0.02] as Vec,
      to: [x + Math.cos(turn) * long, y + Math.sin(turn) * long, 0.012 + rng.next() * 0.045] as Vec,
      r: 0.007 + rng.next() * 0.006,
      color: ['#e9b949', '#f7d675', '#c98f2e'][i % 3],
    };
  });
})();

/** The spring that throws the bale, wound up at the tail of the press. */
function Mainspring() {
  return (
    <group position={[0, 0, -0.56]}>
      <Shaft at={[0, 0, -0.17]} axis="z" r={0.075} length={0.52} color={steel} />
      {[0, 1, 2, 3].map((i) => (
        <Bead
          key={i}
          at={[0, 0, -0.05 - i * 0.095]}
          r={0.2 - i * 0.014}
          wire={0.036}
          color={silver}
        />
      ))}
      <Shaft at={[0, 0, -0.42]} axis="z" r={0.2} length={0.075} color={gold} facets={28} />
      <Shaft at={[0, 0, -0.47]} axis="z" r={0.075} length={0.06} color={ink} facets={6} />
    </group>
  );
}

function Baler({
  c,
  tiers,
  appearance,
  tool,
  upper,
  reel,
  cockpit,
  sim,
  vehicle,
  working,
}: VehicleToolProps) {
  const bale = useRef<Group>(null);
  // The first press is a modest one. It is every upgrade that makes a cannon of it.
  const bore = 0.86 + 0.14 * Math.min(1, (tiers.attack + tiers.unique) / 5);
  useFrame(({ clock }) => {
    if (!bale.current) return;
    const age =
      sim && vehicle
        ? sim.effectTick - vehicle.firedTick
        : working
          ? (clock.elapsedTime * 60) % 45
          : Infinity;
    // Feed the next block into the opening only after the released bale clears it.
    const u = Math.min(1, Math.max(0, (age - 3) / 12));
    bale.current.position.z = PRESS.reach - 0.39 * (1 - u * u * (3 - 2 * u));
  });
  return (
    <>
      <RollingChamber c={c} />
      <Mouth c={c} />
      {/* A tray of bare steel with a painted lip, where the straw has rubbed it. */}
      <mesh position={[0, 0.39, 1.55]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 0.1, 0.56]} />
        <Coat color="#aab4ba" finish="metal" />
      </mesh>
      <Paint position={[0, 0.375, 1.835]} size={[1.7, 0.15, 0.075]} color={ink} />
      <Stripes position={[0, 0.378, 1.876]} width={1.5} height={0.09} />
      <group ref={reel} userData={moving} position={[0, 0.713, 1.573]}>
        <Pickup compact />
      </group>
      {sides.map((s) => (
        <group key={s}>
          <Shaft at={[s * 0.754, 0.713, 1.573]} axis="x" r={0.145} length={0.171} color={ink} />
          <Shaft
            at={[s * 0.844, 0.713, 1.573]}
            axis="x"
            r={0.084}
            length={0.046}
            color={gold}
            facets={6}
          />
        </group>
      ))}
      {/* The shoulders of the turret grow out of the chamber and lean back over the cab. */}
      <Hull
        color={c}
        position={[0, 1.79, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        end={0.05}
        cuts={[
          { z: -0.34, y: -0.52, w: 1.0, h: 0.86, r: 0.2 },
          { z: -0.04, y: -0.44, w: 0.9, h: 0.66, r: 0.2 },
          { z: 0.12, y: -0.38, w: 0.9, h: 0.64, r: 0.24 },
          { z: 0.23, y: -0.29, w: 0.96, h: 0.76, r: 0.32 },
          { z: 0.31, y: -0.21, w: 1.04, h: 0.92, r: 0.42 },
        ]}
      />
      <Shaft at={[0, 2.1, 0.02]} axis="y" r={0.6} length={0.07} color={ink} facets={40} />
      {sides.map((s) => (
        <group key={s}>
          <Paint position={[s * 0.47, 1.68, 0.42]} size={[0.05, 0.2, 0.3]} color={ink} />
        </group>
      ))}
      {sides.map((s) => (
        <group key={s}>
          <Shaft at={[s * 0.374, 1.815, 0.352]} axis="y" r={0.066} length={0.765} color={silver} />
          <Shaft at={[s * 0.374, 1.61, 0.352]} axis="y" r={0.087} length={0.397} color={gold} />
          <Shaft
            at={[s * 0.48, 1.86, 0.7]}
            axis="y"
            r={0.059}
            length={0.081}
            facets={6}
            color={gold}
          />
          <Hose
            radius={0.026}
            points={[
              [s * 0.48, 1.88, 0.7],
              [s * 0.55, 1.98, 0.66],
              [s * 0.4, 2.06, 0.6],
              [s * 0.234, 2.02, 0.508],
            ]}
          />
        </group>
      ))}
      <group
        ref={upper}
        userData={moving}
        position={[0, PRESS.height - 0.47 * (1 - bore), 0]}
        scale={bore}
      >
        {/* A slewing ring: the gear under it stands still in the eye, the bolts do not. */}
        <Shaft at={[0, -0.47, 0]} axis="y" r={0.56} length={0.075} color={steel} facets={40} />
        {Array.from({ length: 28 }, (_, i) => (
          <group key={i} rotation={[0, (i / 28) * Math.PI * 2, 0]}>
            <Box position={[0, -0.47, 0.57]} size={[0.062, 0.07, 0.05]} color={steel} />
          </group>
        ))}
        <Shaft at={[0, -0.416, 0]} axis="y" r={0.53} length={0.05} color={ink} facets={40} />
        {Array.from({ length: 12 }, (_, i) => (
          <group key={i} rotation={[0, ((i + 0.5) / 12) * Math.PI * 2, 0]}>
            <Shaft
              at={[0, -0.386, 0.485]}
              axis="y"
              r={0.022}
              length={0.03}
              color={gold}
              facets={6}
            />
          </group>
        ))}
        <group ref={tool} userData={moving} scale={[appearance.toolWidth, 1, appearance.reach]}>
          {!cockpit && <ToolUpgrades kind="baler" upgrades={tiers} paint={c} />}
          <Hull
            color={c}
            end={0.07}
            cuts={[
              { z: -0.56, w: 0.56, h: 0.54, r: 0.26 },
              { z: -0.47, w: 0.9, h: 0.8, r: 0.38 },
              { z: -0.2, w: 1.14, h: 0.96, r: 0.38 },
              { z: 0.16, w: 1.1, h: 0.86, r: 0.22 },
              { z: 0.56, w: 1.08, h: 0.812, r: 0.12 },
            ]}
            seams={[-0.4]}
          />
          {/* Hoops hold the breech together when the spring lets go. */}
          <Hull
            color={ivory}
            end={0.02}
            cuts={[
              { z: -0.3, w: 1.13, h: 0.955, r: 0.4 },
              { z: -0.21, w: 1.18, h: 1.0, r: 0.4 },
              { z: -0.12, w: 1.18, h: 0.99, r: 0.37 },
            ]}
          />
          <Mainspring />
          <Paint position={[0, 0.415, 0.16]} size={[0.486, 0.05, 0.4]} color={ink} />
          {[0, 1, 2].map((n) => (
            <Box
              key={n}
              position={[0, 0.442, 0.05 + n * 0.115]}
              size={[0.423, 0.032, 0.07]}
              color={steel}
            />
          ))}
          <Paint position={[0, 0, 0.508]} size={[1.14, 0.869, 0.425]} color={ink} />
          <Paint position={[0, 0, 0.732]} size={[1.182, 0.901, 0.149]} color={ivory} />
          <Paint position={[0, 0, 0.82]} size={[1.03, 0.738, 0.069]} color={ink} />
          {sides.map((s) => (
            <group key={s}>
              <Paint position={[s * 0.53, 0, 0.909]} size={[0.123, 0.868, 0.29]} color={c} />
              <Shaft at={[0, s * 0.321, 0.947]} axis="x" r={0.08} length={0.988} color={gold} />
              {sides.map((edge) => (
                <Shaft
                  key={edge}
                  at={[s * 0.601, edge * 0.321, 0.947]}
                  axis="x"
                  r={0.058}
                  length={0.041}
                  color={silver}
                  facets={6}
                />
              ))}
              <Shaft
                at={[s * 0.541, 0.04, 0.09]}
                axis="x"
                r={0.196}
                length={0.041}
                color={gold}
                facets={24}
              />
              <group position={[s * 0.565, 0.04, 0.09]} rotation={[0, (s * Math.PI) / 2, 0]}>
                <Badge mark="wheat" r={0.17} />
              </group>
              <Shaft
                at={[s * 0.396, 0.408, 0.029]}
                axis="z"
                r={0.07}
                length={0.674}
                color={silver}
              />
              {[-0.247, 0.264].map((z) => (
                <Shaft
                  key={z}
                  at={[s * 0.396, 0.408, z]}
                  axis="z"
                  r={0.082}
                  length={0.084}
                  color={ink}
                />
              ))}
            </group>
          ))}
          {/* The muzzle opens like that of a blunderbuss: four steel lips with a painted rim. */}
          {sides.map((s) => (
            <group key={s}>
              <group position={[0, s * 0.445, 1.07]} rotation={[s * -0.42, 0, 0]}>
                <Paint size={[1.24, 0.05, 0.24]} color={steel} />
                <Paint position={[0, s * 0.01, 0.12]} size={[1.34, 0.085, 0.07]} color={gold} />
              </group>
              <group position={[s * 0.615, 0, 1.07]} rotation={[0, s * 0.42, 0]}>
                <Paint size={[0.05, 0.9, 0.24]} color={steel} />
                <Paint position={[s * 0.01, 0, 0.12]} size={[0.085, 1.0, 0.07]} color={gold} />
              </group>
              {/* What takes up the kick: a fat cylinder on the breech, its rod on the muzzle. */}
              <Shaft at={[s * 0.625, -0.27, 0.36]} axis="z" r={0.092} length={0.52} color={gold} />
              {[0.12, 0.6].map((z) => (
                <Shaft
                  key={z}
                  at={[s * 0.625, -0.27, z]}
                  axis="z"
                  r={0.106}
                  length={0.06}
                  color={ink}
                />
              ))}
              <Shaft at={[s * 0.625, -0.27, 0.76]} axis="z" r={0.046} length={0.4} color={silver} />
              <Paint position={[s * 0.625, -0.27, 0.94]} size={[0.13, 0.2, 0.09]} color={ink} />
              {/* Slots that let the powder smoke out. */}
              {[0, 1, 2].map((n) => (
                <Paint
                  key={n}
                  position={[s * 0.575, 0.13, 0.4 + n * 0.11]}
                  size={[0.03, 0.34, 0.055]}
                  color={steel}
                />
              ))}
            </group>
          ))}
          <group ref={bale} userData={moving} position={[0, 0, PRESS.reach]}>
            <mesh position={[0, 0, -0.194]} castShadow receiveShadow>
              <boxGeometry args={[0.657, 0.461, 0.388]} />
              <meshStandardMaterial map={farmTexture('straw')} roughness={0.96} />
            </mesh>
            {/* No press cuts clean: stalks stick out of its face in tufts. */}
            {TUFTS.map(({ at, to, r, color }, i) => (
              <Rod key={i} from={at} to={to} radius={r} color={color} />
            ))}
            {[-0.2, 0.2].map((x) => (
              <Box key={x} position={[x, 0, -0.17]} size={[0.037, 0.485, 0.4]} color="#7b4c29" />
            ))}
          </group>
        </group>
      </group>
    </>
  );
}

// Swept tips let each pitched blade cover a large fraction of the aperture
// while leaving distinct negative space between blades during spin-up.
const blade = new Shape();
blade.moveTo(-0.09, 0.09);
blade.bezierCurveTo(-0.065, 0.235, -0.08, 0.53, -0.197, 0.598);
blade.quadraticCurveTo(-0.163, 0.716, 0.154, 0.67);
blade.bezierCurveTo(0.302, 0.569, 0.211, 0.206, 0.047, 0.093);
blade.closePath();
const bladeProfile = {
  depth: 0.034,
  bevelSize: 0.013,
  bevelThickness: 0.013,
  bevelSegments: 1,
  curveSegments: 6,
};
/** The last hand's breadth of the blade, a hair prouder than the blade itself. */
const bladeTip = new Shape();
bladeTip.moveTo(-0.172, 0.555);
bladeTip.quadraticCurveTo(-0.197, 0.585, -0.197, 0.598);
bladeTip.quadraticCurveTo(-0.163, 0.716, 0.154, 0.67);
bladeTip.quadraticCurveTo(0.21, 0.63, 0.222, 0.575);
bladeTip.quadraticCurveTo(0.02, 0.6, -0.172, 0.555);
const tipProfile = { ...bladeProfile, depth: 0.036, bevelSize: 0.016, bevelThickness: 0.016 };

function Blower({ c, tiers, tool, upper, reel, cockpit }: VehicleToolProps) {
  return (
    <>
      {/* A nose like an aircraft's: it draws in the air that the fan throws. */}
      <Hull
        color={c}
        end={0.1}
        cuts={[
          { z: 0.24, y: 1.09, w: 1.44, h: 0.56, r: 0.14 },
          { z: 0.78, y: 1.09, w: 1.4, h: 0.58, r: 0.24 },
          { z: 1.16, y: 1.07, w: 1.24, h: 0.54, r: 0.26 },
          { z: 1.32, y: 1.06, w: 1.12, h: 0.48, r: 0.24 },
        ]}
        seams={[0.52, 1.15]}
        stripes={[
          [0.9, 0.12, ivory],
          [0.99, 0.022, ivory],
        ]}
      />
      <Hull
        color={silver}
        end={0.04}
        cuts={[
          { z: 1.22, y: 1.06, w: 1.16, h: 0.5, r: 0.245 },
          { z: 1.36, y: 1.06, w: 1.14, h: 0.48, r: 0.235 },
        ]}
      />
      <Hull
        color={ink}
        end={0.01}
        cuts={[
          { z: 1.3, y: 1.06, w: 1.0, h: 0.35, r: 0.17 },
          { z: 1.367, y: 1.06, w: 1.0, h: 0.35, r: 0.17 },
        ]}
      />
      {Array.from({ length: 9 }, (_, i) => (
        <Box
          key={i}
          position={[(i - 4) * 0.096, 1.06, 1.372]}
          size={[0.04, 0.31 - Math.max(0, Math.abs(i - 4) - 2) * 0.07, 0.036]}
          color={silver}
        />
      ))}
      <group ref={upper} userData={moving} position={[0, 1.65, 0.65]}>
        <Shaft at={[0, -0.316, 0.05]} axis="y" r={0.51} length={0.152} color={ink} facets={24} />
        <Shaft at={[0, -0.235, 0.05]} axis="y" r={0.42} length={0.05} color={gold} facets={32} />
        {/* The fan lies in a cradle, from one trunnion round below to the other. */}
        <group position={[0, 0.55, 0.05]} rotation={[0, Math.PI / 2, 0]}>
          <Arch
            r={0.86}
            thick={0.1}
            wide={0.3}
            from={Math.PI - 0.12}
            to={Math.PI * 2 + 0.12}
            crown={0.02}
            color={c}
          />
          <Arch r={0.945} thick={0.04} wide={0.12} from={Math.PI} to={Math.PI * 2} color={ivory} />
        </group>
        <Hull
          color={steel}
          position={[0, -0.27, 0.05]}
          rotation={[-Math.PI / 2, 0, 0]}
          cuts={[
            { z: -0.04, w: 0.92, h: 0.7, r: 0.3 },
            { z: 0.06, w: 0.7, h: 0.5, r: 0.24 },
          ]}
        />
        {sides.map((s) => (
          <group key={s}>
            <Hull
              color={c}
              position={[s * 0.92, 0.5, 0.075]}
              rotation={[Math.PI / 2, 0, 0]}
              cuts={[
                { z: -0.2, w: 0.13, h: 0.3, r: 0.06 },
                { z: 0.34, w: 0.13, h: 0.34, r: 0.06 },
              ]}
            />
            <Shaft
              at={[s * 0.868, 0.55, 0.099]}
              axis="x"
              r={0.157}
              length={0.21}
              color={ink}
              facets={20}
            />
            <Shaft
              at={[s * 0.985, 0.55, 0.099]}
              axis="x"
              r={0.11}
              length={0.058}
              color={gold}
              facets={20}
            />
            <Shaft
              at={[s * 1.024, 0.55, 0.099]}
              axis="x"
              r={0.063}
              length={0.031}
              color={steel}
              facets={6}
            />
          </group>
        ))}
        <group position={[0, 0.55, 0.099]}>
          <group ref={tool} userData={moving}>
            {!cockpit && <ToolUpgrades kind="blower" upgrades={tiers} paint={c} />}
            <Shaft
              at={[0, 0, -0.271]}
              axis="z"
              r={0.455}
              end={0.711}
              length={0.327}
              color={ink}
              facets={32}
            />
            <mesh position={[0, 0, 0.079]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.834, 0.652, 0.622, 32, 1, true]} />
              <Enamel color={c} />
            </mesh>
            <mesh position={[0, 0, 0.127]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.783, 0.625, 0.565, 32, 1, true]} />
              <Enamel side={BackSide} color={ink} />
            </mesh>
            <Bead at={[0, 0, -0.201]} r={0.666} wire={0.052} color={steel} />
            <Bead at={[0, 0, 0.269]} r={0.797} wire={0.04} color={ink} />
            <Bead at={[0, 0, 0.399]} r={0.812} wire={0.077} color={silver} />
            <group ref={reel} userData={moving} position={[0, 0, 0.285]}>
              {Array.from({ length: 5 }, (_, i) => (
                <group key={i} rotation={[0, 0, i * Math.PI * 0.4]}>
                  <mesh rotation={[0, 0.39, 0]} castShadow receiveShadow>
                    <extrudeGeometry args={[blade, bladeProfile]} />
                    <Coat color="#8fb0bf" finish="enamel" />
                  </mesh>
                  {/* A painted tip, so that the eye can follow it round. */}
                  <mesh rotation={[0, 0.39, 0]} position={[0, 0, -0.001]}>
                    <extrudeGeometry args={[bladeTip, tipProfile]} />
                    <Coat color={gold} />
                  </mesh>
                </group>
              ))}
              <Shaft
                at={[0, 0, -0.13]}
                axis="z"
                r={0.206}
                length={0.553}
                color={steel}
                facets={24}
              />
              <Shaft
                at={[0, 0, 0.171]}
                axis="z"
                r={0.223}
                end={0.177}
                length={0.105}
                color={gold}
                facets={24}
              />
              <group position={[0, 0, 0.227]}>
                <Badge mark="air" r={0.158} />
              </group>
            </group>
            {[0.365, 0.605].map((r) => (
              <Bead key={r} at={[0, 0, 0.508]} r={r} wire={0.013} color={steel} />
            ))}
            {Array.from({ length: 8 }, (_, i) => (
              <group key={i} rotation={[0, 0, (i + 0.5) * Math.PI * 0.25]}>
                <Box position={[0, 0.576, 0.5]} size={[0.021, 0.47, 0.027]} color={steel} />
                <Shaft
                  at={[0, 0.809, 0.48]}
                  axis="z"
                  r={0.033}
                  length={0.077}
                  color={ink}
                  facets={6}
                />
              </group>
            ))}
          </group>
        </group>
      </group>
    </>
  );
}
