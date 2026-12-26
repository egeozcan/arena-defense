import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import { PerspectiveCamera as ThreePerspectiveCamera, Vector3 } from 'three';
import { toolPulse } from './tool-motion';
import type { SimView } from '../ui/sim-client';
import { angleDifference } from '../sim/vehicle-motion';
import { driverEye, driverSide, driverViewAngle, type DriverInput } from '../sim/vehicle-pilot';
import { useCalm } from './motion';
import { RETICLE } from './cockpit-kit';
import { DRIVER_NEAR } from './cab-depth';
import type { DriverRig } from './driver-rig';

export function DriverCamera({
  sim,
  vehicleId,
  input,
  focus,
  interpolation,
  rig,
}: {
  sim: SimView;
  vehicleId: number;
  input: { current: DriverInput };
  focus: { current: boolean };
  interpolation: { current: number };
  rig: DriverRig;
}) {
  const camera = useRef<ThreePerspectiveCamera>(null);
  const target = useMemo(() => new Vector3(), []);
  const reducedMotion = useCalm();
  useFrame(({ size }, delta) => {
    const c = camera.current;
    const v = sim.vehicles.find((v) => v.id === vehicleId);
    if (!c || !v) return;
    const alpha = interpolation.current;
    rig.step(v, input.current, alpha, delta, reducedMotion);
    const heading = v.pangle + angleDifference(v.angle, v.pangle) * alpha;
    const t = (sim.tick - 1 + alpha) / 60;
    const recoil = reducedMotion ? 0 : toolPulse(v.kind, sim.effectTick - v.firedTick) * 0.016;
    const [cabX, cabY, cabZ] = driverEye(v.kind, driverSide(v, input.current));
    const ahead = cabZ + rig.surge.value,
      aside = cabX;
    c.position.set(
      v.px +
        (v.x - v.px) * alpha -
        sim.arena.width / 2 +
        Math.sin(heading) * ahead +
        Math.cos(heading) * aside,
      cabY + rig.heave,
      v.pz +
        (v.z - v.pz) * alpha -
        sim.arena.depth / 2 +
        Math.cos(heading) * ahead -
        Math.sin(heading) * aside,
    );
    const yaw = driverViewAngle(v, input.current) + angleDifference(heading, v.angle);
    const pitch =
      input.current.pitch +
      recoil +
      (reducedMotion ? 0 : rig.nod.value * Math.cos(input.current.yaw) + v.pitch * 0.2);
    rig.look.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    rig.eye.copy(c.position);
    target.copy(rig.look).add(c.position);
    c.up.set(0, 1, 0);
    c.lookAt(target);
    if (!reducedMotion)
      c.rotateZ(
        rig.lean.value +
          v.roll * 0.15 +
          (sim.rhythm.active(sim.tick) ? Math.sin(t * 22) * 0.001 : 0),
      );
    const fov = focus.current
      ? 56
      : 76 + (reducedMotion ? 0 : Math.min(5, Math.abs(v.speed) * 0.35));
    c.fov += (fov - c.fov) * (1 - Math.exp(-delta * 10));
    // The aiming mark sits a little above the middle of the screen, clear of the dashboard.
    // Shifting the picture keeps it exactly on the line the simulation aims along.
    c.setViewOffset(
      size.width,
      size.height,
      0,
      size.height * (0.5 - RETICLE),
      size.width,
      size.height,
    );
    // The glass pass sorts along this frame's view before Three walks the scene.
    c.updateMatrixWorld();
  });
  return <PerspectiveCamera ref={camera} makeDefault fov={76} near={DRIVER_NEAR} far={320} />;
}
