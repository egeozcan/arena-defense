import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, Group, Shape } from 'three';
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
import { Hose } from './construction-parts';
import { Box, Enamel, Paint } from './vehicle-parts';
import type { VehicleToolProps } from './vehicle-tool-props';
import { Nozzle, TurbineWheel } from './equipment';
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

function Harvester({ c, tiers, appearance, tool, reel, cockpit }: VehicleToolProps) {
  const knife = useRef<Group>(null);
  const leftRotor = useRef<Group>(null);
  const rightRotor = useRef<Group>(null);
  useFrame(() => {
    // An eccentric drive from the reel shaft powers the reciprocating knife.
    if (!reel.current) return;
    const phase = reel.current.rotation.x;
    if (knife.current) knife.current.position.x = Math.sin(phase * 2) * 0.053;
    if (leftRotor.current) leftRotor.current.rotation.z = phase * 1.4;
    if (rightRotor.current) rightRotor.current.rotation.z = -phase * 1.4;
  });
  const lift = tiers.unique >= 2 ? 0.78 : 0.58;
  return (
    <>
      <group position={[0, 1.08, 0.74]} rotation={[0.38, 0, 0]}>
        <Paint size={[1.18, 0.36, 1.14]} color={c} />
        <Paint position={[0, 0.174, 0]} size={[0.82, 0.055, 0.76]} color={ink} />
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
          <Box key={s} position={[s * 0.49, 0.179, 0]} size={[0.058, 0.015, 0.98]} color={ivory} />
        ))}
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
              position={[s * 1.06, 1.05, -0.1]}
              ref={s < 0 ? leftRotor : rightRotor}
              userData={moving}
            >
              <TurbineWheel r={0.36} accent={UPGRADE_COLORS.unique} />
            </group>
          ))}
        <Paint position={[0, 0.026, -0.064]} size={[3.24, 0.36, 0.27]} color={c} />
        <Paint position={[0, -0.146, 0.26]} size={[3.25, 0.105, 0.68]} color={ink} />
        <group ref={reel} userData={moving} position={[0, 0.341, 0.36]}>
          <Pickup />
        </group>
        {sides.map((s) => (
          <group key={s} position={[s * 1.54, 0, 0]}>
            <Paint
              position={[0, 0.016, 0.38]}
              size={[0.21, 0.255, 1.04]}
              rotation={[0.18, 0, 0]}
              color={c}
            />
            <Paint
              position={[0, 0.207, 0.24]}
              size={[0.17, 0.25, 0.53]}
              rotation={[-0.66, 0, 0]}
              color={c}
            />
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
            {[0, 1, 2].map((n) => (
              <Box
                key={n}
                position={[0, 0.098 - n * 0.015, 0.604 + n * 0.08]}
                size={[0.17, 0.016, 0.047]}
                rotation={[0.18, s * 0.27, 0]}
                color={ivory}
              />
            ))}
          </group>
        ))}
        <group ref={knife} userData={moving}>
          <Box position={[0, -0.134, 0.601]} size={[2.85, 0.058, 0.104]} color={gold} />
          {Array.from({ length: 12 }, (_, i) => (
            <group key={i} position={[(i - 5.5) * 0.227, -0.14, 0.763]} scale={[1, 0.28, 1]}>
              <Shaft
                at={[0, 0, 0]}
                axis="z"
                r={0.11}
                end={0.011}
                length={0.398}
                facets={4}
                color={ivory}
              />
              <Shaft
                at={[0, 0.09, -0.103]}
                axis="y"
                r={0.027}
                length={0.071}
                facets={6}
                color={steel}
              />
            </group>
          ))}
        </group>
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
          <meshPhysicalMaterial map={farmTexture('tank')} roughness={0.35} clearcoat={0.72} />
        </mesh>
        {sides.map((s) => (
          <group key={s}>
            <mesh position={[0, 0, s * 0.45]} scale={[1, 1, 0.31]} castShadow receiveShadow>
              <sphereGeometry args={[0.53, 32, 12]} />
              <Enamel color="#e2eeae" />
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
      <Paint position={[0, 1.08, 0.784]} size={[1.3, 0.648, 1.213]} color={c} />
      <Paint position={[0, 1.416, 0.78]} size={[1.25, 0.105, 1.16]} color={ivory} />
      <Paint position={[0, 1.475, 1.035]} size={[0.711, 0.037, 0.405]} color={ink} />
      {[0, 1, 2, 3].map((i) => (
        <Box
          key={i}
          position={[0, 1.503, 0.902 + i * 0.087]}
          size={[0.631, 0.034, 0.045]}
          color={steel}
        />
      ))}
      <Paint position={[0, 1.068, 1.389]} size={[1.111, 0.431, 0.067]} color={ink} />
      {[0, 1, 2].map((n) => (
        <Box
          key={n}
          position={[0, 0.954 + n * 0.107, 1.432]}
          size={[0.965, 0.044, 0.053]}
          color={steel}
        />
      ))}
      <Paint position={[0, 0.384, 1.56]} size={[1.682, 0.123, 0.58]} color={c} />
      <group ref={reel} userData={moving} position={[0, 0.713, 1.573]}>
        <Pickup compact />
      </group>
      {sides.map((s) => (
        <group key={s}>
          <Paint
            position={[s * 0.743, 0.57, 1.567]}
            size={[0.16, 0.376, 0.453]}
            rotation={[-0.31, 0, 0]}
            color={c}
          />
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
      <Paint position={[0, 1.762, 0.348]} size={[0.672, 0.69, 0.56]} color={ink} />
      {sides.map((s) => (
        <group key={s}>
          <Shaft at={[s * 0.374, 1.815, 0.352]} axis="y" r={0.066} length={0.765} color={silver} />
          <Shaft at={[s * 0.374, 1.61, 0.352]} axis="y" r={0.087} length={0.397} color={gold} />
          <Shaft
            at={[s * 0.48, 1.478, 0.824]}
            axis="y"
            r={0.059}
            length={0.081}
            facets={6}
            color={gold}
          />
          <Hose
            radius={0.026}
            points={[
              [s * 0.48, 1.49, 0.824],
              [s * 0.53, 1.58, 0.769],
              [s * 0.263, 1.718, 0.687],
              [s * 0.234, 1.924, 0.508],
            ]}
          />
        </group>
      ))}
      <group ref={upper} userData={moving} position={[0, PRESS.height, 0]}>
        <Shaft at={[0, -0.5, 0]} axis="y" r={0.53} length={0.16} color={steel} facets={24} />
        <Shaft at={[0, -0.45, 0]} axis="y" r={0.536} length={0.044} color={ink} facets={24} />
        <group ref={tool} userData={moving} scale={[appearance.toolWidth, 1, appearance.reach]}>
          {!cockpit && <ToolUpgrades kind="baler" upgrades={tiers} paint={c} />}
          <Paint position={[0, 0, 0.065]} size={[1.08, 0.812, 1.02]} color={c} />
          <Paint position={[0, 0.405, 0.0]} size={[0.486, 0.028, 0.551]} color={ink} />
          {[0, 1, 2].map((n) => (
            <Box
              key={n}
              position={[0, 0.428, -0.164 + n * 0.154]}
              size={[0.423, 0.032, 0.095]}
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
                at={[s * 0.541, 0, -0.057]}
                axis="x"
                r={0.216}
                length={0.041}
                color={gold}
                facets={24}
              />
              <group position={[s * 0.565, 0, -0.057]} rotation={[0, (s * Math.PI) / 2, 0]}>
                <Badge mark="wheat" r={0.19} />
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
          <group ref={bale} userData={moving} position={[0, 0, PRESS.reach]}>
            <mesh position={[0, 0, -0.194]} castShadow receiveShadow>
              <boxGeometry args={[0.657, 0.461, 0.388]} />
              <meshStandardMaterial map={farmTexture('straw')} roughness={0.96} />
            </mesh>
            {[-0.2, 0.2].map((x) => (
              <Box key={x} position={[x, 0, -0.19]} size={[0.037, 0.471, 0.394]} color="#7b4c29" />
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

function Blower({ c, tiers, tool, upper, reel, cockpit }: VehicleToolProps) {
  return (
    <>
      <Paint position={[0, 1.108, 0.774]} size={[1.355, 0.507, 0.964]} color={c} />
      <Paint position={[0, 1.079, 1.249]} size={[1.029, 0.315, 0.09]} color={ink} />
      {Array.from({ length: 9 }, (_, i) => (
        <Box
          key={i}
          position={[(i - 4) * 0.103, 1.077, 1.301]}
          size={[0.048, 0.244, 0.033]}
          color={silver}
        />
      ))}
      <group ref={upper} userData={moving} position={[0, 1.65, 0.65]}>
        <Shaft at={[0, -0.316, 0.05]} axis="y" r={0.51} length={0.152} color={ink} facets={24} />
        <Paint position={[0, -0.216, 0.081]} size={[1.84, 0.163, 0.302]} color={steel} />
        {sides.map((s) => (
          <group key={s}>
            <Paint position={[s * 0.871, 0.164, 0.099]} size={[0.143, 0.838, 0.227]} color={c} />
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
            <Bead at={[0, 0, 0.399]} r={0.812} wire={0.077} color={ivory} />
            <group ref={reel} userData={moving} position={[0, 0, 0.285]}>
              {Array.from({ length: 5 }, (_, i) => (
                <group key={i} rotation={[0, 0, i * Math.PI * 0.4]}>
                  <mesh rotation={[0, 0.39, 0]} castShadow receiveShadow>
                    <extrudeGeometry args={[blade, bladeProfile]} />
                    <Enamel color={ivory} />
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
