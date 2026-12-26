import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import { angleDifference, wheelSteering } from '../sim/vehicle-motion';
import type { SimView } from '../ui/sim-client';
import { arrivalPose, type Arrivals } from './arrival';
import { toyRig } from './toy-rig';
import type { VehicleScales } from './vehicle-scale';
import { stepRotor, toolPulse } from './tool-motion';
import { toyParts } from './toy-fleet';
import { toyMaterial } from './toy-kit';
import { STOCK_UPGRADES, type VehicleUpgrades } from './vehicle-appearance';

const turning = (kind: VehicleKind) =>
  kind === 'excavator' ||
  kind === 'crane' ||
  kind === 'baler' ||
  kind === 'blower' ||
  kind === 'mixer';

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
  arrivals,
  scales,
  id = vehicle?.id,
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
  arrivals?: Arrivals;
  scales?: VehicleScales;
  id?: number;
}) {
  const { attack, speed, traction, unique } = upgrades ?? vehicle?.upgrades ?? STOCK_UPGRADES;
  const parts = useMemo(
    () => toyParts(kind, { attack, speed, traction, unique }),
    [kind, attack, speed, traction, unique],
  );
  const motion = useRef({ rotor: { speed: 0, angle: 0 }, last: -1, x: 0, z: 0, vx: 0, vz: 0 });
  const landing = useMemo(() => arrivalPose(Infinity), []);
  const material = useMemo(() => toyMaterial(mark), [mark]);
  const rig = useMemo(() => toyRig(kind, parts, material, held), [kind, parts, material, held]);
  const { chassis, upper, tool, reel, load, wheels } = rig;
  useLayoutEffect(() => {
    if (id !== undefined && scales) return scales.register(id, rig);
  }, [id, scales, rig]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    const alpha = interpolation?.current ?? 1;
    const v = vehicle;
    const now = sim?.effectTick ?? 0;
    const kick = v ? toolPulse(kind, now - v.firedTick) : 0;
    const m = motion.current;
    const dt = m.last < 0 ? 0 : Math.max(0, Math.min(6, now - m.last)) / 60;
    m.last = now;
    if (arrivals && id !== undefined) {
      // Land before the clearance pass so the sideways rock and squash are
      // measured along with the moving parts, even beside a stack or teammate.
      arrivalPose(arrivals.live.get(id)?.time ?? Infinity, landing);
      const wide = 1 / Math.sqrt(landing.tall);
      chassis.scale.set(wide, landing.tall, wide);
      chassis.position.y = landing.height;
      chassis.rotation.z = landing.rock;
    }
    if (v) {
      // The links of the tracks are painted on, and pass by as the vehicle travels.
      material.uniforms.uTravel.value.set(
        v.pleftTravel + (v.leftTravel - v.pleftTravel) * alpha,
        v.prightTravel + (v.rightTravel - v.prightTravel) * alpha,
      );
      const steer = v.psteer + (v.steer - v.psteer) * alpha;
      wheels.forEach((wheel, i) => {
        wheel.rotation.y = wheelSteering(steer, i ? 1 : -1, parts.axle.z < 0);
      });
      chassis.rotation.x = v.ppitch + (v.pitch - v.ppitch) * alpha - kick * 0.024;
      chassis.rotation.z = v.proll + (v.roll - v.proll) * alpha;
      chassis.position.y = -kick * 0.036;

      const heading = v.pangle + angleDifference(v.angle, v.pangle) * alpha;
      const aim = v.ptoolAngle + angleDifference(v.toolAngle, v.ptoolAngle) * alpha;
      upper.rotation.y = turning(kind) ? angleDifference(aim, heading) : 0;
    }
    if (parts.reel && v) {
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
      reel.rotation[kind === 'blower' || kind === 'mixer' ? 'z' : 'x'] = m.rotor.angle;
    }
    if (parts.tool) {
      const back = kind === 'baler' || kind === 'mixer' ? kick * 0.2 : 0;
      const [x, y, z] = parts.toolAt;
      tool.position.set(x, y, z - back);
      tool.rotation.x = kick * KICK[kind];
      if (kind === 'bulldozer' && v) tool.rotation.y = v.steer * 0.143;
    }
    if (parts.load && v) {
      // The load lags behind the crane and settles under its own weight.
      m.vx += dt * (-0.236 * v.acceleration + kick * 28 - 16 * m.x - 3.1 * m.vx);
      m.vz += dt * (-0.97 * v.yawRate - 16 * m.z - 3.1 * m.vz);
      m.x += dt * m.vx;
      m.z += dt * m.vz;
      load.rotation.set(
        kick * 0.17 + Math.tanh(m.x * 5) * 0.2 - v.pitch,
        0,
        Math.tanh(m.z * 6) * 0.18 - v.roll,
      );
    }
  });
  return <primitive object={chassis} dispose={null} />;
});
