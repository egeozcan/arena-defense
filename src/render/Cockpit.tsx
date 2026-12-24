import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Group, Mesh, MeshBasicMaterial, Vector3, type BufferGeometry } from 'three';
import type { SimVehicle } from '../sim/engine';
import { driverEye, type DriverInput } from '../sim/vehicle-pilot';
import type { SimView } from '../ui/sim-client';
import {
  buildDash,
  buildDuck,
  buildGlass,
  buildMirrors,
  buildNeedle,
  LEFT_DIAL,
  RIGHT_DIAL,
} from './cockpit-dash';
import { buildControls } from './cockpit-controls';
import { cabinSun, CockpitKit, REST_PITCH, seen } from './cockpit-kit';
import { DRIVEN } from './Lighting';
import { buildTool, type ToolFrame } from './cockpit-tools';
import { buildCharm, buildKeepsake, buildWindscreen, CHARM_HOOK } from './cockpit-trim';
import type { DriverRig } from './driver-rig';
import { useCalm } from './motion';
import { vehicleAppearance } from './vehicle-appearance';

const OVERHEAD: [number, number, number] = [0, 1, 0];

/** Casts the shadow of the vehicle's body without drawing it over the driver's view. */
const ghost = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });

function build(vehicle: SimVehicle) {
  const { kind, upgrades } = vehicle;
  let { paint } = vehicleAppearance(kind, upgrades);
  // Lemon in full sun, right before one's eyes, would pale: from the seat it is a warmer yellow.
  if (kind === 'excavator') paint = '#ffc400';
  // Red is what the low sun bleaches most, and here it lies right under the driver's eyes.
  if (kind === 'harvester')
    paint = `#${new Color(paint).lerp(new Color('#c80f08'), 0.55).getHexString()}`;
  const root = new Group(),
    chassis = new Group(),
    seat = new Group(),
    tool = buildTool(kind, paint, upgrades);
  root.add(chassis);
  chassis.add(seat);
  seat.rotation.order = tool.root.rotation.order = 'YXZ';
  const dash = buildDash(kind, paint, upgrades);
  seat.add(dash, ...buildMirrors(kind, paint));
  const needles = [LEFT_DIAL, RIGHT_DIAL].map((p) => {
    const needle = buildNeedle(kind),
      frame = new Group(),
      far = Math.hypot(...p);
    frame.position.set(...p);
    frame.rotation.order = 'YXZ';
    frame.rotation.set(-Math.asin(p[1] / far), Math.atan2(p[0], p[2]), 0);
    frame.add(needle);
    seat.add(frame);
    return needle;
  });
  const controls = buildControls(kind, paint);
  seat.add(controls.root, ...[LEFT_DIAL, RIGHT_DIAL].map(buildGlass));
  const duck = buildDuck(kind, paint);
  duck.position.set(...seen(0.336, 0.846, 0.8));
  duck.rotation.set(0.1, Math.PI + 0.35, 0);
  seat.add(duck);
  const charm = buildCharm(kind, paint),
    keepsake = buildKeepsake(kind);
  charm.position.set(...CHARM_HOOK);
  seat.add(charm, keepsake.root, buildWindscreen('#d9c39c'));
  const aim = new Group();
  aim.rotation.order = 'YXZ';
  if (tool.mount === 'chassis') chassis.add(tool.root);
  else {
    aim.add(tool.root);
    chassis.add(aim);
  }
  const shade = new CockpitKit(kind);
  shade.block([1.9, 0.7, 2.2], [0, 0.75, 0], '#ffffff');
  shade.block([1.2, 0.9, 1.1], [0, 1.45, -0.45], '#ffffff');
  const body = shade.build({ cast: true });
  body.material = ghost;
  root.add(body);
  return { root, chassis, seat, aim, tool, controls, needles, duck, charm, spin: keepsake.spin };
}

/** The view from the seat: dash, posts and mirrors, and the tool at work in front of them. */
export function Cockpit({
  vehicle,
  sim,
  input,
  rig,
}: {
  vehicle: SimVehicle;
  sim: SimView;
  input: { current: DriverInput };
  rig: DriverRig;
}) {
  const calm = useCalm();
  const { kind } = vehicle;
  const { attack, speed, traction, unique } = vehicle.upgrades;
  const parts = useMemo(() => build(vehicle), [kind, attack, speed, traction, unique]);
  useEffect(
    () => () =>
      parts.root.traverse((o) => {
        if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose();
      }),
    [parts],
  );
  const state = useRef({ time: -1, wobble: 0, sway: 0, pressure: 0.9, steer: 0, throttle: 0 });
  const target = useMemo(() => new Vector3(), []);
  const frame = useMemo<ToolFrame>(
    () => ({ dt: 0, time: 0, age: -1, power: 0, speed: 0, calm: false, target: null }),
    [],
  );
  useFrame((_, delta) => {
    const { chassis, seat, aim, tool, controls, needles, duck, charm, spin, root } = parts;
    const v = vehicle,
      s = state.current,
      alpha = sim.interpolation;
    // Everything here runs on simulated time, so it stops with a paused round.
    const time = sim.effectTick / 60;
    const dt = s.time < 0 ? 0 : Math.min(0.05, Math.max(0, time - s.time));
    s.time = time;
    const [ex, ey, ez] = driverEye(kind);
    const wide = calm ? 0 : 1;
    chassis.rotation.x = (v.ppitch + (v.pitch - v.ppitch) * alpha) * wide;
    chassis.rotation.z = (v.proll + (v.roll - v.proll) * alpha) * wide;
    // The cab moves against the head: back when braking, with the bumps a little late.
    const turret = tool.mount === 'view';
    const yaw = turret ? input.current.yaw : 0,
      pitch = input.current.pitch;
    seat.position.set(ex, ey - rig.heave * 0.7, ez);
    seat.rotation.set(
      // The dash follows the eye part of the way, so that a look down does not end at the padding.
      -(REST_PITCH + (pitch - REST_PITCH) * (turret ? 0.62 : 0.3)),
      yaw - (turret ? rig.trail : 0),
      rig.lean.value * -0.6,
    );
    aim.position.copy(seat.position);
    aim.rotation.set(-pitch, yaw - rig.trail * 1.5, rig.lean.value * -0.8);
    root.updateWorldMatrix(true, true);
    cabinSun.uCab.value.copy(seat.matrixWorld).invert();
    cabinSun.uSunAt.value
      .set(...(DRIVEN[sim.arena.kind].sun ?? OVERHEAD))
      .transformDirection(cabinSun.uCab.value);

    const age = sim.effectTick - v.firedTick;
    frame.dt = dt;
    frame.time = time;
    frame.age = age > 600 ? -1 : age;
    frame.power = turret ? rig.trigger : age < 30 ? 1 : 0;
    frame.speed = v.speed;
    frame.calm = calm;
    frame.target = null;
    if (kind === 'crane' || kind === 'excavator')
      for (let i = sim.attacks.length - 1; i >= 0; i--) {
        const hit = sim.attacks[i];
        if (hit.vehicleId !== v.id) continue;
        target.set(hit.to[0] - sim.arena.width / 2, hit.to[1], hit.to[2] - sim.arena.depth / 2);
        frame.target = tool.root.worldToLocal(target);
        break;
      }
    tool.update(frame);
    tool.muzzle.updateWorldMatrix(true, false);
    tool.muzzle.getWorldPosition(rig.muzzle);
    rig.muzzle.x += sim.arena.width / 2;
    rig.muzzle.z += sim.arena.depth / 2;

    // The wings follow the wish, a moment late.
    const ease = 1 - Math.exp(-dt * 9);
    s.steer += (input.current.steer - s.steer) * ease;
    s.throttle += (input.current.throttle - s.throttle) * ease;
    controls.move(s);
    controls.arms.forEach((mark, i) => {
      mark.updateWorldMatrix(true, false);
      mark.getWorldPosition(cabinSun.uArms.value[i]).applyMatrix4(cabinSun.uCab.value);
    });

    const pace = Math.min(1, Math.abs(v.speed) / 12);
    // Dials sweep 270 degrees, from lower left to lower right.
    needles[0].rotation.z = (pace - 0.5) * Math.PI * 1.5;
    const goal = turret ? 0.88 - rig.trigger * 0.42 : 0.45 + frame.power * 0.35;
    s.pressure += (goal - s.pressure) * (1 - Math.exp(-dt * 7));
    const flutter = calm ? 0 : Math.sin(time * 37) * 0.012 * frame.power;
    needles[1].rotation.z = (s.pressure + flutter - 0.5) * Math.PI * 1.5;
    if (!calm) {
      const push =
        v.acceleration * 0.02 + Math.sin(time * 9) * Math.min(0.05, Math.abs(v.speed) * 0.012);
      s.wobble += (push - s.wobble) * (1 - Math.exp(-dt * 8));
      s.sway += (v.yawRate * 0.12 - s.sway) * (1 - Math.exp(-dt * 6));
      duck.rotation.x = 0.1 + s.wobble;
      duck.rotation.z = s.sway;
      // What hangs swings further and slower than what stands.
      charm.rotation.x = s.wobble * -2.2 + Math.sin(time * 1.9) * 0.03;
      charm.rotation.z = s.sway * 2.4 + Math.sin(time * 1.4) * 0.035;
      if (spin) spin.rotation.z -= dt * (1.5 + pace * 14 + frame.power * 10);
    }
  });
  return <primitive object={parts.root} />;
}
