import { Lettering } from './lettering';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, PlaneGeometry, Vector2, type Group } from 'three';
import { SPOUT } from '../sim/projectiles';
import { Hull } from './bodywork';
import { HeadLamp } from './headlamps';
import { Box, Coat, Paint } from './vehicle-parts';
import {
  Alloy,
  Hose,
  ForgedHook,
  Hydraulic,
  Pin,
  Plate,
  Rod,
  Stripes,
  bucketCheek,
  chrome,
  gold,
  ink,
  sides,
  steel,
} from './construction-parts';
import { finish } from './construction-finish';
import { Bolts, Spun } from './equipment';
import { Flanges, Nipples, Weld } from './fabrication';
import { Lens } from './lamps';
import { Ladder, Panel, Seam } from './panels';
import { fleetBadge, grilleTexture } from './vehicle-finishes';
import { useRest } from './tool-rest';
import type { VehicleToolProps } from './vehicle-tool-props';
import { ToolUpgrades } from './vehicle-upgrades';
import { UPGRADE_COLORS } from './vehicle-appearance';
import { toolPulse } from './tool-motion';

const { unique } = UPGRADE_COLORS;

export function ConstructionTools(props: VehicleToolProps) {
  switch (props.kind) {
    case 'excavator':
      return <Excavator {...props} />;
    case 'crane':
      return <Crane {...props} />;
    case 'bulldozer':
      return <Bulldozer {...props} />;
    case 'mixer':
      return <Mixer {...props} />;
    default:
      return null;
  }
}

function Bucket() {
  return (
    <>
      {/* Open mouth with a bent steel liner, reinforced cheeks and replaceable teeth. */}
      <Plate
        width={1}
        color="#5c6d77"
        outline={[
          [-0.27, 0.11],
          [-0.37, 0.02],
          [-0.43, -0.09],
          [-0.45, -0.22],
          [-0.41, -0.35],
          [-0.32, -0.46],
          [-0.2, -0.52],
          [-0.07, -0.54],
          [0.43, -0.51],
          [0.43, -0.42],
          [-0.07, -0.45],
          [-0.18, -0.43],
          [-0.28, -0.37],
          [-0.34, -0.28],
          [-0.35, -0.17],
          [-0.31, -0.05],
          [-0.18, 0.06],
        ]}
      />
      {sides.map((side) => (
        <group key={side} position={[side * 0.5, 0, 0]}>
          <Plate width={0.075} color={steel} outline={bucketCheek} />
          <Plate
            position={[side * 0.068, 0, 0]}
            width={0.022}
            color={ink}
            bevel={0.008}
            outline={[
              [-0.24, 0.05],
              [0.06, 0.05],
              [0.28, -0.43],
              [-0.08, -0.46],
              [-0.2, -0.43],
              [-0.3, -0.36],
              [-0.36, -0.24],
              [-0.35, -0.11],
              [-0.31, -0.02],
            ]}
          />
          <Plate
            position={[-side * 0.22, 0, 0]}
            width={0.075}
            color={steel}
            bevel={0.012}
            outline={[
              [-0.31, 0.1],
              [-0.41, 0.015],
              [-0.48, -0.09],
              [-0.5, -0.22],
              [-0.46, -0.37],
              [-0.35, -0.5],
              [-0.21, -0.57],
              [-0.06, -0.59],
              [0.23, -0.55],
              [0.23, -0.5],
              [-0.18, -0.49],
              [-0.37, -0.34],
              [-0.42, -0.19],
              [-0.36, 0],
            ]}
          />
          <Stripes
            position={[side * 0.092, -0.325, -0.05]}
            rotation={[0, (side * Math.PI) / 2, 0]}
            width={0.4}
            height={0.085}
          />
        </group>
      ))}
      <Pin position={[0, 0, 0]} width={1.16} radius={0.119} />
      <Paint position={[0, -0.485, 0.4]} size={[1.14, 0.135, 0.17]} color={steel} />
      {[-0.428, -0.143, 0.143, 0.428].map((x) => (
        <group key={x}>
          <Plate
            position={[x, 0, 0]}
            width={0.125}
            color={chrome}
            bevel={0.012}
            outline={[
              [0.26, -0.395],
              [0.46, -0.399],
              [0.653, -0.417],
              [0.65, -0.456],
              [0.46, -0.535],
              [0.26, -0.535],
            ]}
          />
          <Rod
            from={[x, -0.4, 0.36]}
            to={[x, -0.367, 0.36]}
            radius={0.036}
            color={ink}
            segments={6}
          />
        </group>
      ))}
    </>
  );
}

/** The two parts of the arm from the side, as distance ahead and height. */
const BOOM: [number, number][] = [
  [-0.2, 0.08],
  [0.2, -0.15],
  [1.06, 1.61],
  [2.01, 2.045],
  [2.13, 2.34],
  [1.93, 2.465],
  [0.79, 2.12],
];
const STICK: [number, number][] = [
  [-0.14, 0.09],
  [0.09, 0.43],
  [0.29, 0.43],
  [0.64, -0.25],
  [1.46, -1.45],
  [1.24, -1.56],
  [0.19, -0.4],
  [-0.12, -0.14],
];

function Excavator({
  kind,
  tool,
  c,
  tiers,
  appearance,
  sim,
  vehicle,
  working,
  cockpit,
}: VehicleToolProps) {
  const elbow = useRef<Group>(null),
    bucket = useRef<Group>(null),
    ram = useRef<Group>(null),
    shaft = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!elbow.current || !bucket.current) return;
    const age =
      sim && vehicle
        ? sim.effectTick - vehicle.firedTick
        : working
          ? (clock.elapsedTime * 60) % 60
          : -1;
    const swing = toolPulse(kind, age - 1) * 0.19;
    elbow.current.rotation.x = swing;
    bucket.current.rotation.x = toolPulse(kind, age - 3) * 0.52 - swing;
    if (!ram.current || !shaft.current) return;
    // The clevis is pinned to the back of the stick, so only the exposed
    // chrome rod changes length as the joint folds through its stroke.
    const dy = 0.53 + 0.34 * Math.cos(swing) - 0.21 * Math.sin(swing);
    const dz = 1.48 + 0.34 * Math.sin(swing) + 0.21 * Math.cos(swing);
    ram.current.rotation.x = Math.atan2(dz, dy);
    shaft.current.scale.y = Math.hypot(dy, dz);
  });
  return (
    <group
      ref={tool}
      userData={{ dynamic: true }}
      position={[0.4, 1.35, 0.3]}
      scale={[appearance.toolWidth * (cockpit ? 0.6 : 1), 1, appearance.reach]}
    >
      {/* Keep the distant working assembly in the driver's view. The lift arm
          passes directly across the sightline as the carriage slews. */}
      {!cockpit && (
        <>
          <ToolUpgrades kind={kind} upgrades={tiers} mount="boom" paint={c} />
          <Plate width={0.36} color={c} outline={BOOM} />
          <Flanges outline={BOOM} width={0.36} rim={0.085} color={c} />
          <Pin position={[0, 0, 0]} width={0.56} radius={0.225} />
          <Pin position={[0, 1.72, 0.47]} width={0.47} radius={0.108} />
          <Plate
            width={0.425}
            color={ink}
            outline={[
              [-0.239, 0.017],
              [-0.016, 0.172],
              [0.442, 0.101],
              [0.545, -0.25],
              [-0.237, -0.34],
            ]}
          />
          <Hydraulic x={0} start={[0.03, 0.43]} end={[1.8, 1.61]} radius={0.104} />
          <Pin
            position={[0, 0.03, 0.43]}
            width={tiers.unique >= 3 ? 0.837 : 0.485}
            radius={0.127}
          />
          <Pin
            position={[0, 1.8, 1.61]}
            width={tiers.unique >= 3 ? 0.837 : 0.44}
            radius={tiers.unique >= 3 ? 0.129 : 0.09}
          />
          {sides.map((side) => (
            <group key={side}>
              {/* Ears welded to the boom carry the pins of both rams. */}
              {[
                [
                  [0.36, 1.66],
                  [0.38, 1.8],
                  [0.5, 1.86],
                  [0.74, 1.94],
                  [0.6, 1.6],
                  [0.46, 1.6],
                ],
                [
                  [1.36, 1.8],
                  [1.5, 1.7],
                  [1.62, 1.66],
                  [1.74, 1.74],
                  [1.94, 2.02],
                  [1.44, 1.84],
                ],
              ].map((outline, i) => (
                <Plate
                  key={i}
                  position={[side * 0.185, 0, 0]}
                  width={0.05}
                  bevel={0.014}
                  color={c}
                  outline={outline as [number, number][]}
                />
              ))}
              {/* The foot and the bend are doubled, and the seams between show. */}
              <Plate
                position={[side * 0.207, 0, 0]}
                width={0.02}
                bevel={0.008}
                color={c}
                outline={[
                  [0.0, 0.16],
                  [0.17, 0.06],
                  [0.5, 0.74],
                  [0.28, 0.86],
                ]}
              />
              <Weld color={c} from={[side * 0.199, 0.88, 0.27]} to={[side * 0.199, 0.75, 0.52]} />
              <Weld color={c} from={[side * 0.199, 1.5, 0.95]} to={[side * 0.199, 1.98, 0.86]} />
              <Nipples
                side={side}
                at={[
                  [side * 0.225, 0.3, 0.16],
                  [side * 0.225, 0.62, 0.36],
                ]}
              />
              <group position={[side * 0.237, 2.069, 1.193]} rotation={[-0.397, 0, 0]}>
                <Stripes
                  position={[0, 0, 0]}
                  rotation={[0, (side * Math.PI) / 2, 0]}
                  width={0.76}
                  height={0.126}
                />
              </group>
              <Hose
                points={[
                  [side * 0.28, -0.07, 0.05],
                  [side * 0.293, 0.46, 0.09],
                  [side * 0.262, 1.3, 0.47],
                  [side * 0.254, 1.9, 0.84],
                  [side * 0.254, 2.29, 1.66],
                  [side * 0.225, 2.3, 1.95],
                ]}
                radius={0.026}
              />
              <group position={[side * 0.204, 1.27, 0.69]} rotation={[0, (side * Math.PI) / 2, 0]}>
                <Lettering at={[0, 0, 0]} turn={[0, 0, -side * 1.117]} size={[0.8, 0.165]} />
              </group>
            </group>
          ))}
          <group
            ref={ram}
            userData={{ dynamic: true }}
            position={[0, 1.72, 0.47]}
            rotation={[1.095, 0, 0]}
          >
            <Rod from={[0, 0, 0]} to={[0, 1.11, 0]} radius={0.103} color={steel} />
            <Rod from={[0, 1.055, 0]} to={[0, 1.18, 0]} radius={0.13} color={ink} />
            <group ref={shaft} userData={{ dynamic: true }} scale={[1, 1.9, 1]}>
              <Rod from={[0, 0.5, 0]} to={[0, 1, 0]} radius={0.064} color={chrome} />
            </group>
          </group>
        </>
      )}
      <group ref={elbow} userData={{ dynamic: true }} position={[0, 2.25, 1.95]}>
        <group position={[0, -2.25, -1.95]}>
          <ToolUpgrades kind={kind} upgrades={tiers} mount="dip" paint={c} />
        </group>
        <Plate width={0.307} color={c} outline={STICK} />
        <Flanges outline={STICK} width={0.307} rim={0.07} color={c} />
        {sides.map((side) => (
          <group key={side}>
            <Weld color={c} from={[side * 0.172, -0.62, 0.42]} to={[side * 0.172, -0.46, 0.72]} />
            <Nipples side={side} at={[[side * 0.185, -1.2, 1.24]]} />
          </group>
        ))}
        <Pin position={[0, 0, 0]} width={0.62} radius={0.219} />
        <Pin position={[0, 0.34, 0.21]} width={0.41} radius={0.095} />
        <Hydraulic x={0} start={[0.23, 0.41]} end={[-1.29, 1.435]} radius={0.09} />
        <Pin position={[0, 0.23, 0.41]} width={0.394} radius={0.079} />
        <Pin position={[0, -1.29, 1.435]} width={0.5} radius={0.085} />
        {sides.map((side) => (
          <group key={side}>
            <Hose
              points={[
                [side * 0.2, 0.069, 0.154],
                [side * 0.25, -0.134, 0.41],
                [side * 0.22, -0.62, 0.76],
                [side * 0.19, -1.12, 1.17],
                [side * 0.21, -1.29, 1.435],
              ]}
              radius={0.027}
            />
            <Rod
              from={[side * 0.222, -1.29, 1.435]}
              to={[side * 0.222, -1.47, 1.3]}
              radius={0.051}
              color={gold}
            />
          </group>
        ))}
        {/* Face the teeth and attachments toward the tracks. X curls the whole scoop about its pin. */}
        <group
          ref={bucket}
          userData={{ dynamic: true }}
          position={[0, -1.47, 1.3]}
          rotation={[0, Math.PI, 0]}
        >
          <Bucket />
          <group position={[0, -0.78, -3.25]}>
            <ToolUpgrades kind={kind} upgrades={tiers} mount="head" paint={c} />
          </group>
        </group>
      </group>
    </group>
  );
}

function Hook({ kind, tiers, c }: VehicleToolProps) {
  return (
    <>
      <group position={[0, -1.4, -3.58]}>
        <ToolUpgrades kind={kind} upgrades={tiers} mount="head" paint={c} />
      </group>
      <Paint position={[0, 0.625, 0]} size={[0.67, 0.43, 0.365]} color={gold} />
      {sides.map((side) => (
        <group key={side}>
          <Stripes
            position={[0, 0.625, side * 0.186]}
            rotation={[0, side > 0 ? 0 : Math.PI, 0]}
            width={0.58}
            height={0.206}
          />
          <Rod
            from={[side * 0.29, 0.63, 0]}
            to={[side * 0.383, 0.63, 0]}
            radius={0.119}
            color={steel}
            segments={8}
          />
        </group>
      ))}
      <Rod from={[0, 0.238, 0]} to={[0, 0.471, 0]} radius={0.109} color={steel} />
      <Rod from={[0, 0.311, 0]} to={[0, 0.371, 0]} radius={0.157} color={ink} />
      {tiers.unique < 3 && <ForgedHook />}
    </>
  );
}

/** Radians that the boom is let down on show, where its height would only push us away from it. */
export const PARKED_BOOM = 0.36;
/** Rope wound on the winch, turn beside turn. */
const COILS: [number, number][] = [
  [0.1, -0.41],
  ...Array.from({ length: 14 }, (_, i): [number, number][] => {
    const x = (i - 7) * 0.058;
    return [
      [0.264, x],
      [0.288, x + 0.013],
      [0.294, x + 0.029],
      [0.288, x + 0.045],
    ];
  }).flat(),
  [0.264, 0.406],
  [0.1, 0.41],
];
/** The wheel at the tip: two grooves for the ropes. */
const SHEAVE: [number, number][] = [
  [0.1, -0.24],
  [0.31, -0.24],
  [0.31, -0.222],
  [0.24, -0.198],
  [0.24, -0.172],
  [0.31, -0.148],
  [0.31, -0.1],
  [0.27, -0.07],
  [0.27, 0.07],
  [0.31, 0.1],
  [0.31, 0.148],
  [0.24, 0.172],
  [0.24, 0.198],
  [0.31, 0.222],
  [0.31, 0.24],
  [0.1, 0.24],
];

function Crane(props: VehicleToolProps) {
  const { kind, c, tiers, tool, appearance, sim, vehicle, working, cockpit } = props;
  const swing = useRef<Group>(null),
    second = useRef<Group>(null),
    ropes = useRef<Group>(null),
    head = useRef<Group>(null);
  const motion = useRef({ t: 0, x: 0, z: 0, vx: 0, vz: 0 });
  useFrame(({ clock }) => {
    if (!swing.current || !ropes.current || !head.current) return;
    const t = sim ? sim.effectTick / 60 : working ? clock.elapsedTime : 0;
    const age = sim && vehicle ? sim.effectTick - vehicle.firedTick : working ? (t * 60) % 60 : -1;
    const m = motion.current;
    // A stopped inspection still requests frames when the user orbits the camera.
    if (!sim && !working) m.x = m.z = m.vx = m.vz = 0;
    const dt = Math.max(0, Math.min(0.08, t - m.t));
    m.t = t;
    // The hoist lags acceleration and steering, then damps under gravity.
    // Time comes from the simulation so the load freezes while paused.
    const impulse = toolPulse(kind, age);
    m.vx += dt * (-0.236 * (vehicle?.acceleration ?? 0) + impulse * 28 - 16 * m.x - 3.1 * m.vx);
    m.vz += dt * (-0.97 * (vehicle?.yawRate ?? 0) - 16 * m.z - 3.1 * m.vz);
    m.x += dt * m.vx;
    m.z += dt * m.vz;
    swing.current.rotation.set(
      impulse * 0.17 + Math.tanh(m.x * 5) * 0.2 - (vehicle ? vehicle.pitch : PARKED_BOOM),
      0,
      Math.tanh(m.z * 6) * 0.18 - (vehicle?.roll ?? 0),
    );
    second.current?.rotation.copy(swing.current.rotation);
    const drop = (vehicle ? 3.44 : 1.9) - 0.44 * impulse;
    ropes.current.scale.y = drop;
    head.current.position.y = -drop - 0.6;
    // On show the hook turns its curve to whoever is looking.
    head.current.rotation.y = -m.z * 0.9 + Math.sin(t * 1.6) * 0.13 + (vehicle ? 0 : 1.25);
  });
  return (
    <>
      <group position={[0, 1.384, -1.378]}>
        <Paint position={[0, -0.112, 0.276]} size={[1.41, 0.4, 0.32]} color={steel} />
        {/* Three slabs of iron, stacked and pinned. */}
        {[-0.27, 0.0, 0.27].map((y, i) => (
          <Hull
            key={y}
            color={i === 1 ? c : ink}
            position={[0, y, 0]}
            end={0.05}
            cuts={[
              { z: -0.36, w: 1.3, h: 0.25, r: 0.07 },
              { z: -0.2, w: 1.76 - (i === 2 ? 0.14 : 0), h: 0.25, r: 0.07 },
              { z: 0.27, w: 1.86 - (i === 2 ? 0.14 : 0), h: 0.25, r: 0.07 },
            ]}
          />
        ))}
        {sides.map((side) => (
          <Pin key={side} position={[side * 0.86, 0, 0.02]} width={0.2} radius={0.075} />
        ))}
        {sides.map((side) => (
          <Stripes
            key={side}
            position={[side * 0.935, 0.0, 0.06]}
            rotation={[0, (side * Math.PI) / 2, 0]}
            width={0.3}
            height={0.13}
          />
        ))}
        <Stripes position={[0, 0, -0.363]} rotation={[0, Math.PI, 0]} width={1.1} height={0.15} />
      </group>
      <group
        ref={tool}
        userData={{ dynamic: true }}
        position={[0, 1.3, 0.5]}
        scale={[appearance.toolWidth, tiers.unique >= 5 ? 1.18 : 1, appearance.reach]}
      >
        {/* Hold the loaded cables in view while masking the boom at the seat. */}
        {!cockpit && (
          <>
            <ToolUpgrades kind={kind} upgrades={tiers} mount="boom" paint={c} />
            <Plate
              width={0.86}
              color={ink}
              outline={[
                [-0.313, 0.133],
                [0.395, 0.185],
                [0.562, 0.036],
                [0.509, -0.308],
                [-0.32, -0.308],
              ]}
            />
            <Pin position={[0, 0, 0]} radius={0.29} width={1} />
            <Pin position={[0, 0.132, 0.481]} radius={0.129} width={0.92} />
            <group rotation={[0.582, 0, 0]}>
              <Paint position={[0, 2.17, 0]} size={[0.568, 4.56, 0.54]} color={c} />
              <Paint position={[0, 5.1, 0]} size={[0.364, 2.711, 0.36]} color="#ffd45c" />
              {[0.36, 3.83, 4.38].map((y) => (
                <Paint key={y} position={[0, y, 0]} size={[0.644, 0.18, 0.624]} color={ink} />
              ))}
              <Paint position={[0, 4.225, 0]} size={[0.612, 0.125, 0.6]} color={chrome} />
              {sides.map((side) => (
                <group key={side}>
                  {/* Two chords, and stiffeners between them that lean toward each other. */}
                  {sides.map((edge) => (
                    <Paint
                      key={edge}
                      position={[side * 0.292, 2.081, edge * 0.215]}
                      size={[0.034, 3.32, 0.1]}
                      color={c}
                    />
                  ))}
                  {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                    <group key={i} position={[side * 0.29, 0.66 + i * 0.44, 0]}>
                      <Paint
                        size={[0.03, 0.54, 0.05]}
                        rotation={[i % 2 ? 0.68 : -0.68, 0, 0]}
                        color={c}
                      />
                      <Bolts
                        way={side > 0 ? 'x' : '-x'}
                        r={0.021}
                        at={[[side * 0.018, 0.22, (i % 2 ? 1 : -1) * 0.2]]}
                      />
                    </group>
                  ))}
                  {/* Notches on the inner arm show how far it is out. */}
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <Box
                      key={i}
                      position={[side * 0.183, 4.72 + i * 0.26, 0.06]}
                      size={[0.006, 0.022, i % 2 ? 0.1 : 0.17]}
                      color={ink}
                    />
                  ))}
                  <group position={[side * 0.312, 3.493, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <Stripes
                      position={[0, 0, 0]}
                      rotation={[0, (side * Math.PI) / 2, 0]}
                      width={0.509}
                      height={0.223}
                    />
                  </group>
                  <Rod
                    from={[side * 0.261, 0.752, 0.251]}
                    to={[side * 0.261, 3.755, 0.251]}
                    radius={0.046}
                  />
                  <Rod
                    from={[side * 0.164, 4.451, 0.17]}
                    to={[side * 0.164, 6.12, 0.17]}
                    radius={0.036}
                    color={chrome}
                  />
                </group>
              ))}
            </group>
            <Pin position={[0, 1.66, -0.35]} width={1.036} radius={0.25} color={c} />
            <Spun at={[0, 1.66, -0.35]} way="x" outline={COILS} color="#5d6c77" finish="metal" />
            {sides.map((side) => (
              <Spun
                key={side}
                at={[side * 0.436, 1.66, -0.35]}
                way={side > 0 ? 'x' : '-x'}
                outline={[
                  [0.1, -0.034],
                  [0.35, -0.034],
                  [0.372, -0.02],
                  [0.372, 0.02],
                  [0.35, 0.034],
                  [0.3, 0.034],
                  [0.28, 0.014],
                  [0.1, 0.014],
                ]}
                color={c}
              />
            ))}
            <Pin position={[0, 5.44, 3.58]} width={0.68} radius={0.2} />
            <Spun at={[0, 5.44, 3.58]} way="x" outline={SHEAVE} color="#8a98a2" finish="metal" />
            {sides.map((side) => (
              <group key={side}>
                <Plate
                  position={[side * 0.281, 0, 0]}
                  width={0.068}
                  color={c}
                  outline={[
                    [3.074, 5.021],
                    [3.415, 5.624],
                    [3.703, 5.644],
                    [3.805, 5.284],
                    [3.404, 4.923],
                  ]}
                />
                <Rod
                  from={[side * 0.186, 1.87, -0.516]}
                  to={[side * 0.186, 5.663, 3.376]}
                  radius={0.026}
                />
                <Hydraulic
                  x={side * 0.389}
                  start={[0.132, 0.481]}
                  end={[2.8, 1.871]}
                  radius={0.113}
                />
                <Rod
                  from={[side * 0.314, 1.575, -0.35]}
                  to={[side * 0.314, 0.9, 0.601]}
                  radius={0.087}
                  color={c}
                />
              </group>
            ))}
            <Pin position={[0, 2.8, 1.871]} width={0.866} radius={0.126} />
          </>
        )}
        {tiers.unique >= 5 && (
          <group ref={second} userData={{ dynamic: true }} position={[0, 5.25, 4.65]}>
            <Rod from={[0, 0, 0]} to={[0, -3.11, 0]} radius={0.036} />
            <Paint position={[0, -3.025, 0]} size={[0.482, 0.245, 0.313]} color={c} />
            <Paint position={[0, -2.885, 0]} size={[0.5, 0.05, 0.33]} color={unique} />
            <Stripes position={[0, -3.025, 0.16]} width={0.402} height={0.124} />
            <group position={[0, -3.377, 0]}>
              <ForgedHook />
            </group>
          </group>
        )}
        <group ref={swing} userData={{ dynamic: true }} position={[0, 5.44, 3.58]}>
          <group
            ref={ropes}
            userData={{ dynamic: true }}
            scale={[1, props.vehicle ? 3.44 : 1.9, 1]}
          >
            {sides.map((side) => (
              <Rod
                key={side}
                from={[side * 0.146, 0, 0]}
                to={[side * 0.146, -1, 0]}
                radius={0.026}
              />
            ))}
          </group>
          <group
            ref={head}
            userData={{ dynamic: true }}
            position={[0, props.vehicle ? -4.04 : -2.5, 0]}
          >
            <Hook {...props} />
          </group>
        </group>
      </group>
    </>
  );
}

// Roll the face from one sheet. Keeping planar UVs gives a vertical grain
// in the high-polish wear marks, even where the blade curves over at the lip.
function Moldboard() {
  const shape = useMemo(() => {
    const face = new PlaneGeometry(2.43, 0.93, 1, 16);
    const v = face.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const y = v.getY(i);
      v.setZ(i, 0.164 + 0.673 * y * y - 0.257 * y);
    }
    face.computeVertexNormals();
    return face;
  }, []);
  useEffect(() => () => shape.dispose(), [shape]);
  return (
    <mesh geometry={shape} castShadow receiveShadow>
      <Coat color="#7b8b96" finish="metal" />
    </mesh>
  );
}
function Bulldozer({
  kind,
  c,
  tool,
  tiers,
  appearance,
  sim,
  vehicle,
  working,
  interpolation,
  onShow,
}: VehicleToolProps) {
  const drop = useRest(tool, onShow, tiers);
  const high = tiers.unique >= 4;
  const h = high ? 1.08 : 0.78;
  useFrame(({ clock }) => {
    if (!tool.current) return;
    const demo = !sim && working;
    const age =
      sim && vehicle
        ? sim.effectTick - vehicle.firedTick
        : demo
          ? (clock.elapsedTime * 60) % 60
          : -1;
    const kick = toolPulse(kind, age);
    const lift = 0.119 * Math.min(1, Math.max(0, -(vehicle?.speed ?? 0)));
    const alpha = interpolation?.current ?? 1;
    const pitch = vehicle ? vehicle.ppitch + (vehicle.pitch - vehicle.ppitch) * alpha : 0;
    const roll = vehicle ? vehicle.proll + (vehicle.roll - vehicle.proll) * alpha : 0;
    const steer = vehicle
      ? vehicle.psteer + (vehicle.steer - vehicle.psteer) * alpha
      : demo
        ? Math.sin(clock.elapsedTime * Math.PI) * 0.52
        : 0;
    // Keep the outside teeth clear under chassis pitch and cornering roll.
    const tip = tiers.attack >= 3 ? 0.694 : tiers.unique >= 3 ? 0.626 : 0.572;
    const edge =
      2.2 * Math.max(0, pitch) +
      (tiers.unique >= 5 ? 2.04 : 1.45) * appearance.toolWidth * Math.abs(roll);
    tool.current.position.y = onShow
      ? h - drop.current + 0.091 * kick
      : Math.max(h + lift, tip + edge + 0.032) + 0.091 * kick;
    tool.current.rotation.y = steer * 0.143;
  });
  return (
    <>
      {/* A long nose with a broad brow over the radiator. */}
      <Hull
        color={c}
        end={0.09}
        cuts={[
          { z: 0.02, y: 1.09, w: 1.2, h: 0.58, r: 0.14, crown: 0.02 },
          { z: 0.7, y: 1.07, w: 1.1, h: 0.54, r: 0.15, crown: 0.02 },
          { z: 1.02, y: 1.06, w: 1.04, h: 0.52, r: 0.16, crown: 0.015 },
          { z: 1.16, y: 1.05, w: 0.98, h: 0.48, r: 0.16 },
        ]}
        seams={[0.3, 0.96]}
        stripes={[
          [0.88, 0.05, ink],
          [0.2, 0.05, ink],
        ]}
      />
      <Paint position={[0, 1.352, 0.62]} size={[0.8, 0.03, 0.44]} color={ink} />
      <mesh position={[0, 1.369, 0.623]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.76, 0.398]} />
        <meshStandardMaterial map={grilleTexture()} />
      </mesh>
      {[-0.145, -0.05, 0.05, 0.145].map((z) => (
        <Box key={z} position={[0, 1.376, 0.623 + z]} size={[0.76, 0.025, 0.039]} color={steel} />
      ))}
      <Paint position={[0, 1.05, 1.165]} size={[0.74, 0.31, 0.05]} color={ink} />
      {[-2, -1, 0, 1, 2].map((n) => (
        <Box key={n} position={[n * 0.135, 1.05, 1.195]} size={[0.05, 0.27, 0.03]} color={c} />
      ))}
      {sides.map((side) => (
        <Box key={side} position={[side * 0.56, 1.1, 0.5]} size={[0.036, 0.16, 0.5]} color={ink} />
      ))}
      <group
        ref={tool}
        userData={{ dynamic: true }}
        name="bulldozer-blade"
        position={[0, h, 1.42]}
        scale={[appearance.toolWidth, 1, 1]}
      >
        <ToolUpgrades kind={kind} upgrades={tiers} paint={c} />
        <Plate
          width={2.391}
          color={c}
          outline={[
            [-0.122, 0.45],
            [0.159, 0.45],
            [0.085, 0.129],
            [0.122, -0.16],
            [0.376, -0.485],
            [0.037, -0.478],
            [-0.122, -0.193],
          ]}
        />
        <Moldboard />
        <Paint position={[0, 0.468, 0.108]} size={[2.639, 0.147, 0.283]} color={c} />
        <Paint position={[0, 0.526, 0.034]} size={[1.891, 0.179, 0.116]} color={ink} />
        <Paint position={[0, -0.478, 0.404]} size={[2.741, 0.187, 0.219]} color={ink} />
        <Box position={[0, -0.518, 0.518]} size={[2.727, 0.084, 0.03]} color={steel} />
        {Array.from({ length: 11 }, (_, i) => (
          <Rod
            key={i}
            from={[(i - 5) * 0.242, -0.477, 0.5]}
            to={[(i - 5) * 0.242, -0.477, 0.546]}
            radius={0.036}
            color={chrome}
            segments={6}
          />
        ))}
        {sides.map((side) => (
          <group key={side}>
            <Plate
              position={[side * 1.231, 0, 0]}
              width={0.115}
              color={c}
              outline={[
                [-0.125, 0.445],
                [0.175, 0.464],
                [0.351, 0.272],
                [0.522, -0.411],
                [0.331, -0.515],
                [-0.075, -0.471],
                [-0.217, -0.082],
              ]}
            />
            <Plate
              position={[side * 1.324, 0, 0]}
              width={0.026}
              color={ink}
              bevel={0.01}
              outline={[
                [-0.099, 0.321],
                [0.128, 0.33],
                [0.234, 0.19],
                [0.367, -0.33],
                [-0.019, -0.346],
                [-0.137, -0.09],
              ]}
            />
            <Stripes
              position={[side * 1.352, -0.086, 0.096]}
              rotation={[0, (side * Math.PI) / 2, 0]}
              width={0.327}
              height={0.134}
            />
            <Stripes position={[side * 0.818, 0.47, 0.253]} width={0.771} height={0.095} />
            <Pin position={[side * 1.331, -0.273, 0.187]} width={0.071} radius={0.072} />
            <Paint
              position={[side * 0.856, -0.17, -0.437]}
              size={[0.206, 0.213, 1.049]}
              color={steel}
            />
            <Hydraulic
              x={side * 0.714}
              start={[0.077, -0.985]}
              end={[0.304, -0.14]}
              radius={0.118}
            />
            <Pin position={[side * 0.714, 0.077, -0.985]} width={0.309} radius={0.128} />
            <Pin position={[side * 0.714, 0.304, -0.14]} width={0.338} radius={0.127} />
            <Hose
              points={[
                [side * 0.688, 0.09, -0.91],
                [side * 0.98, 0.359, -0.765],
                [side * 0.93, 0.328, -0.414],
                [side * 0.738, 0.159, -0.646],
              ]}
              radius={0.036}
            />
          </group>
        ))}
      </group>
    </>
  );
}

const drumProfile = [
  [0.315, -1.03],
  [0.387, -0.995],
  [0.414, -0.85],
  [0.732, -0.472],
  [0.827, -0.23],
  [0.851, 0.028],
  [0.828, 0.331],
  [0.708, 0.649],
  [0.494, 0.848],
  [0.299, 0.901],
  [0, 0.91],
].map(([r, z]) => new Vector2(r, z));

function Mixer({ kind, c, tool, reel, upper, tiers }: VehicleToolProps) {
  const rim = tiers.unique >= 2 ? unique : ink;
  return (
    <group name="concrete-mixer">
      {/* A snub nose with round eyes and a grin. */}
      <Hull
        color={c}
        end={0.1}
        cuts={[
          { z: 0.5, y: 0.95, w: 1.36, h: 0.6, r: 0.1 },
          { z: 1.4, y: 0.96, w: 1.36, h: 0.6, r: 0.16 },
          { z: 1.68, y: 0.94, w: 1.24, h: 0.52, r: 0.18 },
        ]}
      />
      <Hull
        color={ink}
        end={0.05}
        cuts={[
          { z: 1.42, y: 0.66, w: 1.74, h: 0.2, r: 0.08 },
          { z: 1.7, y: 0.66, w: 1.7, h: 0.2, r: 0.08 },
          { z: 1.8, y: 0.66, w: 1.4, h: 0.17, r: 0.07 },
        ]}
      />
      <Hull
        color={ink}
        end={0.015}
        cuts={[
          { z: 1.6, y: 0.95, w: 0.68, h: 0.34, r: 0.13 },
          { z: 1.7, y: 0.95, w: 0.68, h: 0.34, r: 0.13 },
        ]}
      />
      {[0.864, 0.934, 1.004, 1.074].map((y) => (
        <Box key={y} position={[0, y - 0.02, 1.706]} size={[0.6, 0.026, 0.03]} color={chrome} />
      ))}
      {sides.map((side) => (
        <group key={side}>
          <group position={[side * 0.48, 0.99, 1.7]}>
            <HeadLamp kind="mixer" at={[0, 0, 0]} r={0.12} color={c} />
          </group>
          <Box position={[side * 0.49, 0.815, 1.685]} size={[0.16, 0.05, 0.05]} color={gold} />
          <Stripes position={[side * 0.46, 0.66, 1.803]} width={0.42} height={0.11} />
          {/* A flap in the flank, and rubber catches on the lid in front. */}
          <Panel
            at={[side * 0.682, 1.0, 1.42]}
            turn={[0, (side * Math.PI) / 2, 0]}
            w={0.2}
            h={0.3}
            color={c}
            hinge={-side}
          />
          <group position={[side * 0.3, 1.172, 1.703]}>
            <Box size={[0.07, 0.085, 0.024]} color={ink} />
            <Box position={[0, -0.016, 0.016]} size={[0.036, 0.034, 0.02]} color={chrome} />
          </group>
          {/* Shackles to be pulled out by. */}
          <mesh position={[side * 0.16, 0.655, 1.83]} rotation={[0.25, 0, 0]} castShadow>
            <torusGeometry args={[0.055, 0.019, 8, 18]} />
            <Coat color="#e8452c" />
          </mesh>
          {/* Lockers hang under the bed, with marker lamps along its edge. */}
          <Paint position={[side * 0.72, 1.16, -1.22]} size={[0.24, 0.2, 0.56]} color={ink} />
          <Panel
            at={[side * 0.842, 1.16, -1.22]}
            turn={[0, (side * Math.PI) / 2, 0]}
            w={0.46}
            h={0.13}
            color={c}
            hinge={-side}
          />
          {[-1.48, -1.12, -0.5, 0.1].map((z) => (
            <Box
              key={z}
              position={[side * 0.83, 1.352, z]}
              size={[0.024, 0.05, 0.09]}
              color="#ff9d1e"
            />
          ))}
          <Bolts
            way={side > 0 ? 'x' : '-x'}
            r={0.018}
            at={[-1.3, -0.94, -0.76, -0.3, -0.1].map(
              (z) => [side * 0.828, 1.35, z] as [number, number, number],
            )}
          />
        </group>
      ))}
      <Paint position={[0, 1.333, -0.56]} size={[1.653, 0.188, 2.079]} color={steel} />
      {/* The drum is what this machine is about: it leans back and bulges over the bed. */}
      <group position={[0, 2.35, -0.6]} rotation={[0.25, 0, 0]} scale={1.15}>
        <group ref={reel} userData={{ dynamic: true }}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <latheGeometry args={[drumProfile, 36]} />
            <meshStandardMaterial map={finish('drum')} metalness={0.19} roughness={0.334} />
          </mesh>
          <Rod from={[0, 0, -1.051]} to={[0, 0, -0.8]} radius={0.307} color={ink} segments={24} />
          {[
            [-1.016, 0.364],
            [-0.472, 0.748],
            [0.39, 0.816],
            [0.812, 0.547],
          ].map(([z, r]) => (
            <group key={z} position={[0, 0, z]}>
              <mesh castShadow receiveShadow>
                <torusGeometry args={[r, 0.051, 7, 32]} />
                <Alloy color={rim} />
              </mesh>
              <mesh position={[0, 0, 0.033]}>
                <torusGeometry args={[r + 0.012, 0.023, 6, 32]} />
                <Alloy color={chrome} />
              </mesh>
            </group>
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <group key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
              <Box position={[0, 0.818, 0.391]} size={[0.152, 0.129, 0.15]} color={rim} />
              <Rod
                from={[0, 0.867, 0.39]}
                to={[0, 0.905, 0.39]}
                radius={0.044}
                color={chrome}
                segments={6}
              />
            </group>
          ))}
          {tiers.unique >= 5 &&
            Array.from({ length: 6 }, (_, i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
                <Paint
                  position={[0, 0.79, -0.371]}
                  rotation={[-0.343, 0.297, 0]}
                  size={[0.12, 0.1, 0.52]}
                  color={steel}
                />
                <Paint
                  position={[0, 0.85, -0.371]}
                  rotation={[-0.343, 0.297, 0]}
                  size={[0.05, 0.05, 0.54]}
                  color={unique}
                />
              </group>
            ))}
        </group>
      </group>
      {sides.map((side) => (
        <group key={side}>
          <Hose
            points={[
              [side * 0.76, 1.34, 0.265],
              [side * 0.93, 2.16, 0.2],
              [side * 0.74, 2.86, 0.14],
              [side * 0.28, 3.04, 0],
            ]}
            radius={0.083}
            color={c}
          />
          <Paint position={[side * 0.76, 1.487, 0.258]} size={[0.24, 0.246, 0.252]} color={ink} />
          <Pin position={[side * 0.76, 1.516, 0.262]} width={0.264} radius={0.077} />
          <Rod
            from={[side * 0.696, 1.436, -1.285]}
            to={[side * 0.696, 1.44, 0.345]}
            radius={0.072}
            color={chrome}
          />
          <Rod
            from={[side * 0.697, 1.358, -1.169]}
            to={[side * 0.5, 2.66, -1.62]}
            radius={0.076}
            color={ink}
          />
        </group>
      ))}
      <Pin position={[0, 2.52, -1.6]} width={1.07} radius={0.136} />
      <Seam at={[0, 1.13, 1.7]} long={1.02} />
      {/* The way up to wash out the drum. */}
      <Ladder at={[0.5, 2.6, -1.72]} turn={[0.12, Math.PI, 0]} w={0.3} h={1.2} rungs={5} />
      <group ref={upper} userData={{ dynamic: true }} position={[0, SPOUT.height, 0]}>
        <Rod from={[0, -0.42, 0]} to={[0, -0.164, 0]} radius={0.32} color={steel} segments={24} />
        <Rod from={[0, -0.381, 0]} to={[0, -0.302, 0]} radius={0.371} color={gold} segments={24} />
        <group ref={tool} userData={{ dynamic: true }}>
          <ToolUpgrades kind={kind} upgrades={tiers} paint={c} />
          <Hull
            color={c}
            cuts={[
              { z: -0.26, w: 0.6, h: 0.5, r: 0.16 },
              { z: 0.2, w: 0.674, h: 0.56, r: 0.12 },
              { z: 0.68, w: 0.674, h: 0.56, r: 0.12 },
            ]}
            seams={[0.04]}
            stripes={[[0.5, 0.07, '#fff1d2']]}
          />
          <Paint position={[0, 0, 0.653]} size={[0.73, 0.69, 0.172]} color={ink} />
          {sides.map((side) => (
            <group key={side}>
              <mesh position={[side * 0.34, 0.132, 0.251]} rotation={[0, (side * Math.PI) / 2, 0]}>
                <planeGeometry args={[0.303, 0.151]} />
                <meshStandardMaterial map={fleetBadge(kind)} />
              </mesh>
              <Box
                position={[side * 0.339, -0.094, 0.25]}
                size={[0.033, 0.048, 0.436]}
                color={ink}
              />
            </group>
          ))}
          <Paint position={[0, 0, -0.189]} size={[0.727, 0.564, 0.174]} color={ink} />
          <Stripes
            position={[0, 0.276, 0.237]}
            rotation={[-Math.PI / 2, 0, 0]}
            width={0.49}
            height={0.147}
          />
          {/* The hopper on its back, that the drum fills, and what has set around its lip. */}
          <group position={[0, 0.27, 0.02]}>
            <mesh position={[0, 0.09, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.3, 0.21, 0.18, 24, 1, true]} />
              <Coat color={c} side={DoubleSide} />
            </mesh>
            <mesh position={[0, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[0.3, 0.042, 10, 28]} />
              <Coat color={ink} />
            </mesh>
            <mesh position={[0, 0.165, 0]} scale={[1, 0.22, 1]}>
              <sphereGeometry args={[0.285, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <Coat color="#c2beb2" finish="trim" />
            </mesh>
          </group>
          <mesh position={[0, 0, 0.83]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.3, 0.336, 0.181, 24, 1, true]} />
            <Alloy color={ink} />
          </mesh>
          {/* The clamp that holds the mouth on, with a lever to throw it open. */}
          <mesh position={[0, 0, 0.768]} castShadow receiveShadow>
            <torusGeometry args={[0.332, 0.03, 8, 30]} />
            <Alloy color={gold} />
          </mesh>
          <Paint position={[0, -0.36, 0.768]} size={[0.12, 0.075, 0.1]} color={ink} />
          <Rod from={[0, -0.36, 0.77]} to={[0.2, -0.41, 0.8]} radius={0.022} color={chrome} />
          <mesh position={[0, 0, 0.83]} rotation={[-Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.189, 0.246, 0.176, 24, 1, true]} />
            <Alloy color={steel} />
          </mesh>
          <mesh position={[0, 0, SPOUT.reach - 0.047]} castShadow receiveShadow>
            <torusGeometry args={[0.288, 0.057, 8, 24]} />
            <Alloy color={tiers.unique >= 1 ? unique : chrome} />
          </mesh>
          <Rod
            from={[0, 0, 0.728]}
            to={[0, 0, 0.752]}
            radius={0.206}
            color="#101922"
            segments={24}
          />
        </group>
      </group>
    </group>
  );
}
