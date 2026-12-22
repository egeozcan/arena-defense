import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, Color, IcosahedronGeometry, InstancedMesh, Object3D, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three-stdlib';
import { sample, type Point, type Shot } from '../sim/projectiles';
import type { SimView } from '../ui/sim-client';
import { roundBall } from './cockpit-shapes';
import { baleGeometry } from './cockpit-tools';
import type { DriverRig } from './driver-rig';
import { surfaceTexture } from './textures';

const LIMIT = 256;
const CLUMP_PARTS = 6;
/** Share of its flight in which the driver's own shot joins the path the simulation gave it. */
const JOIN = 0.4;
/** Height of the driver's own concrete: a low arc that ends where the simulation says. */
function lob(point: Point, shot: Shot, t: number) {
  const [low, end] = [Math.min(shot.from[1], 1.9), shot.to[1]];
  point[1] = low + (end - low) * t + 1.1 * t * (1 - t);
  // Undone by the pull toward the chute, which counts from the simulated spout.
  if (t < JOIN) {
    const u = 1 - t / JOIN;
    point[1] += (shot.from[1] - low) * u * u * (3 - 2 * u);
  }
}

export function Projectiles({
  sim,
  driverId = null,
  rig,
}: {
  sim: SimView;
  driverId?: number | null;
  rig?: DriverRig;
}) {
  const close = driverId !== null;
  const bales = useRef<InstancedMesh>(null),
    bands = useRef<InstancedMesh>(null),
    concrete = useRef<InstancedMesh>(null);
  const obj = useMemo(() => new Object3D(), []),
    color = useMemo(() => new Color(), []),
    axis = useMemo(() => new Vector3(), []);
  // From the cab a shot passes a metre away, so there it gets round shapes.
  const shapes = useMemo(
    () =>
      close
        ? {
            bale: baleGeometry(),
            band: new RoundedBoxGeometry(1, 1, 1, 3, 0.14),
            clump: roundBall(3, 0.045),
          }
        : {
            bale: new BoxGeometry(),
            band: new BoxGeometry(),
            clump: new IcosahedronGeometry(1, 1),
          },
    [close],
  );
  useEffect(
    () => () => {
      for (const shape of Object.values(shapes)) shape.dispose();
    },
    [shapes],
  );
  useFrame(() => {
    if (!bales.current || !bands.current || !concrete.current) return;
    let hay = 0,
      ties = 0,
      mix = 0;
    for (const shot of sim.shots) {
      const t = Math.max(0, (sim.flightTick - shot.tick) / shot.ticks);
      if (shot.kind === 'baler' ? hay >= LIMIT : mix >= LIMIT * CLUMP_PARTS) continue;
      const at = sample(shot, t);
      const next = sample(shot, t + 0.001);
      const own = rig && shot.vehicleId === driverId;
      if (own && shot.kind === 'mixer')
        // The spout is far above the seat. From there a lob would pass out of sight overhead.
        for (const [point, when] of [
          [at, t],
          [next, t + 0.001],
        ] as const)
          lob(point, shot, when);
      if (own && t < JOIN) {
        // It leaves the chute the driver looks at and swings onto its path from there.
        for (const [point, when] of [
          [at, t],
          [next, t + 0.001],
        ] as const) {
          const u = 1 - when / JOIN,
            pull = u * u * (3 - 2 * u);
          point[0] += (rig.muzzle.x - shot.from[0]) * pull;
          point[1] += (rig.muzzle.y - shot.from[1]) * pull;
          point[2] += (rig.muzzle.z - shot.from[2]) * pull;
        }
      }
      axis.set(next[0] - at[0], next[1] - at[1], next[2] - at[2]).normalize();
      obj.position.set(...at);
      obj.rotation.set(-Math.asin(axis.y), Math.atan2(axis.x, axis.z), 0, 'YXZ');
      if (shot.kind === 'baler') {
        const scale = shot.radius / 0.35;
        obj.rotateX(t * 3.8);
        obj.rotateZ(0.18 * Math.sin(t * 7 + shot.tick));
        obj.scale.set(0.66 * scale, 0.5 * scale, 0.82 * scale);
        obj.updateMatrix();
        bales.current.setMatrixAt(hay, obj.matrix);
        color.set(shot.splash ? '#ffe088' : '#f6c260');
        bales.current.setColorAt(hay++, color);
        for (const side of [-1, 1]) {
          obj.position.set(...at);
          obj.translateX(side * 0.2 * scale);
          obj.scale.set(0.045 * scale, 0.52 * scale, 0.84 * scale);
          obj.updateMatrix();
          bands.current.setMatrixAt(ties++, obj.matrix);
        }
      } else {
        // Smaller while it passes the windscreen, or it would fill the view.
        const full = shot.radius * 1.36,
          r = own
            ? Math.min(
                full,
                0.1 *
                  Math.hypot(
                    at[0] - rig.eye.x - sim.arena.width / 2,
                    at[1] - rig.eye.y,
                    at[2] - rig.eye.z - sim.arena.depth / 2,
                  ),
              )
            : full;
        obj.scale.set(r, r * 0.94, r * (1.45 - 0.4 * Math.sin(Math.PI * t)));
        obj.updateMatrix();
        concrete.current.setMatrixAt(mix++, obj.matrix);
        // Uneven leading mass with wet, progressively smaller pieces peeling away.
        for (let i = 0; i < CLUMP_PARTS - 1; i++) {
          const lag = (i + 1) * 0.024;
          const p = sample(shot, Math.max(0, t - lag));
          if (own) lob(p, shot, Math.max(0, t - lag));
          if (own && t < JOIN) {
            const u = 1 - Math.max(0, t - lag) / JOIN,
              pull = u * u * (3 - 2 * u);
            p[0] += (rig.muzzle.x - shot.from[0]) * pull;
            p[1] += (rig.muzzle.y - shot.from[1]) * pull;
            p[2] += (rig.muzzle.z - shot.from[2]) * pull;
          }
          const phi = i * 2.4 + shot.tick;
          obj.position.set(
            p[0] + Math.sin(phi) * 0.16,
            p[1] + Math.cos(phi) * 0.12 - lag * lag * 9,
            p[2] + Math.cos(phi) * 0.14,
          );
          obj.scale.setScalar(r * (0.68 - i * 0.12));
          obj.updateMatrix();
          concrete.current.setMatrixAt(mix++, obj.matrix);
        }
      }
    }
    for (const [mesh, count] of [
      [bales.current, hay],
      [bands.current, ties],
      [concrete.current, mix],
    ] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh
        key={`bales${close}`}
        ref={bales}
        args={[shapes.bale, undefined, LIMIT]}
        frustumCulled={false}
        castShadow
      >
        <meshStandardMaterial map={surfaceTexture('hay')} roughness={0.96} />
      </instancedMesh>
      <instancedMesh
        key={`bands${close}`}
        ref={bands}
        args={[shapes.band, undefined, LIMIT * 2]}
        frustumCulled={false}
      >
        <meshStandardMaterial color={close ? '#e5432f' : '#654529'} roughness={0.8} />
      </instancedMesh>
      <instancedMesh
        key={`concrete${close}`}
        ref={concrete}
        args={[shapes.clump, undefined, LIMIT * CLUMP_PARTS]}
        frustumCulled={false}
        castShadow
      >
        <meshStandardMaterial color="#c6ccc1" roughness={0.38} flatShading={!close} />
      </instancedMesh>
    </>
  );
}
