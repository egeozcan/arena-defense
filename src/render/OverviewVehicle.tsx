import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import { angleDifference, wheelSteering } from '../sim/vehicle-motion';
import type { SimView } from '../ui/sim-client';
import { FLEET_ORDER } from './crowd';
import { stepRotor, toolPulse } from './tool-motion';
import { toyParts } from './toy-fleet';
import { toyMaterial } from './toy-kit';
import { STOCK_UPGRADES, type VehicleUpgrades } from './vehicle-appearance';

const SIDES = [-1, 1];

/** Angle a tool turns through for a full kick, about x. */
const KICK: Record<VehicleKind, number> = {
  harvester: -0.12,
  sprayer: -0.12,
  baler: 0,
  mixer: 0,
  blower: -0.1,
  excavator: 0.26,
  crane: -0.17,
  bulldozer: 0.16,
};

/**
 * A vehicle as seen from above: broad solid shapes that stay calm at a few dozen pixels, in
 * three to six draw calls. Every closer view uses `VehicleModel`.
 */
export const OverviewVehicle = memo(function OverviewVehicle({
  kind,
  upgrades,
  vehicle,
  sim,
  interpolation,
  mark = 0,
  held = false,
}: {
  kind: VehicleKind;
  upgrades?: VehicleUpgrades;
  vehicle?: SimVehicle;
  sim?: SimView;
  interpolation?: { current: number };
  /** Stencil value of its pixels, see `markOf`. */
  mark?: number;
  /** In the player's hand, above its place on the floor. It throws no shadow of its own. */
  held?: boolean;
}) {
  const { attack, speed, traction, unique } = upgrades ?? vehicle?.upgrades ?? STOCK_UPGRADES;
  const parts = useMemo(
    () => toyParts(kind, { attack, speed, traction, unique }),
    [kind, attack, speed, traction, unique],
  );
  const chassis = useRef<Group>(null),
    wheels = useRef<(Mesh | null)[]>([]),
    upper = useRef<Group>(null),
    tool = useRef<Group>(null),
    reel = useRef<Group>(null),
    load = useRef<Group>(null);
  const motion = useRef({ rotor: { speed: 0, angle: 0 }, last: -1, x: 0, z: 0, vx: 0, vz: 0 });
  const material = useMemo(() => toyMaterial(mark), [mark]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const alpha = interpolation?.current ?? 1;
    const v = vehicle;
    const now = sim?.effectTick ?? 0;
    const kick = v ? toolPulse(kind, now - v.firedTick) : 0;
    const m = motion.current;
    const dt = m.last < 0 ? 0 : Math.max(0, Math.min(6, now - m.last)) / 60;
    m.last = now;
    if (v) {
      // The links of the tracks are painted on, and pass by as the vehicle travels.
      material.uniforms.uTravel.value.set(
        v.pleftTravel + (v.leftTravel - v.pleftTravel) * alpha,
        v.prightTravel + (v.rightTravel - v.prightTravel) * alpha,
      );
      const steer = v.psteer + (v.steer - v.psteer) * alpha;
      SIDES.forEach((side, i) => {
        const wheel = wheels.current[i];
        if (wheel) wheel.rotation.y = wheelSteering(steer, side, parts.axle.z < 0);
      });
    }
    if (chassis.current && v) {
      chassis.current.rotation.x = v.ppitch + (v.pitch - v.ppitch) * alpha - kick * 0.024;
      chassis.current.rotation.z = v.proll + (v.roll - v.proll) * alpha;
      chassis.current.position.y = -kick * 0.036;
    }
    if (upper.current && v) {
      const heading = v.pangle + angleDifference(v.angle, v.pangle) * alpha;
      const aim = v.ptoolAngle + angleDifference(v.toolAngle, v.ptoolAngle) * alpha;
      upper.current.rotation.y = turning(kind) ? angleDifference(aim, heading) : 0;
    }
    if (reel.current && v) {
      const busy = v.state === 'attacking';
      const pace =
        kind === 'blower'
          ? busy
            ? 22
            : 4
          : kind === 'mixer'
            ? busy
              ? 2.8
              : 0.6
            : busy
              ? 14
              : v.speed * 3;
      stepRotor(m.rotor, pace, dt);
      reel.current.rotation[kind === 'blower' || kind === 'mixer' ? 'z' : 'x'] = m.rotor.angle;
    }
    if (tool.current) {
      const back = kind === 'baler' || kind === 'mixer' ? kick * 0.2 : 0;
      const [x, y, z] = parts.toolAt;
      tool.current.position.set(x, y, z - back);
      tool.current.rotation.x = kick * KICK[kind];
      if (kind === 'bulldozer' && v) tool.current.rotation.y = v.steer * 0.143;
    }
    if (load.current && v) {
      // The load lags behind the crane and settles under its own weight.
      m.vx += dt * (-0.236 * v.acceleration + kick * 28 - 16 * m.x - 3.1 * m.vx);
      m.vz += dt * (-0.97 * v.yawRate - 16 * m.z - 3.1 * m.vz);
      m.x += dt * m.vx;
      m.z += dt * m.vz;
      load.current.rotation.set(
        kick * 0.17 + Math.tanh(m.x * 5) * 0.2 - v.pitch,
        0,
        Math.tanh(m.z * 6) * 0.18 - v.roll,
      );
    }
  });
  const solid = {
    material,
    castShadow: !held,
    receiveShadow: true,
    dispose: null,
    renderOrder: FLEET_ORDER,
  };
  const spinning = parts.reel && (
    <group ref={reel} position={parts.reelAt}>
      <mesh geometry={parts.reel} {...solid} />
    </group>
  );
  const inTool = kind === 'harvester' || kind === 'blower';
  return (
    <group ref={chassis}>
      <mesh geometry={parts.base} {...solid} />
      {parts.wheel &&
        SIDES.map((side, i) => (
          <mesh
            key={side}
            ref={(wheel) => void (wheels.current[i] = wheel)}
            geometry={parts.wheel}
            position={[side * parts.axle.x, parts.axle.y, parts.axle.z]}
            {...solid}
          />
        ))}
      <group ref={upper} position={parts.upperAt}>
        {parts.upper && <mesh geometry={parts.upper} {...solid} />}
        <group ref={tool} position={parts.toolAt} scale={parts.toolScale}>
          {parts.tool && <mesh geometry={parts.tool} {...solid} />}
          {inTool && spinning}
          {parts.load && (
            <group ref={load} position={parts.loadAt}>
              <mesh geometry={parts.load} {...solid} />
            </group>
          )}
        </group>
      </group>
      {!inTool && spinning}
    </group>
  );
});

const turning = (kind: VehicleKind) =>
  kind === 'excavator' ||
  kind === 'crane' ||
  kind === 'baler' ||
  kind === 'blower' ||
  kind === 'mixer';
