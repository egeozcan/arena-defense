import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, InstancedMesh, Object3D, Vector3 } from 'three';
import { sample } from '../sim/projectiles';
import type { SimView } from '../ui/sim-client';
import { surfaceTexture } from './textures';

const LIMIT = 256;
const CLUMP_PARTS = 6;
export function Projectiles({ sim }: { sim: SimView }) {
  const bales = useRef<InstancedMesh>(null),
    bands = useRef<InstancedMesh>(null),
    concrete = useRef<InstancedMesh>(null);
  const obj = useMemo(() => new Object3D(), []),
    color = useMemo(() => new Color(), []),
    axis = useMemo(() => new Vector3(), []);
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
        const r = shot.radius * 1.36;
        obj.scale.set(r, r * 0.94, r * (1.45 - 0.4 * Math.sin(Math.PI * t)));
        obj.updateMatrix();
        concrete.current.setMatrixAt(mix++, obj.matrix);
        // Uneven leading mass with wet, progressively smaller pieces peeling away.
        for (let i = 0; i < CLUMP_PARTS - 1; i++) {
          const lag = (i + 1) * 0.024;
          const p = sample(shot, Math.max(0, t - lag));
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
        ref={bales}
        args={[undefined, undefined, LIMIT]}
        frustumCulled={false}
        castShadow
      >
        <boxGeometry />
        <meshStandardMaterial map={surfaceTexture('hay')} roughness={0.96} />
      </instancedMesh>
      <instancedMesh ref={bands} args={[undefined, undefined, LIMIT * 2]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial color="#654529" roughness={0.8} />
      </instancedMesh>
      <instancedMesh
        ref={concrete}
        args={[undefined, undefined, LIMIT * CLUMP_PARTS]}
        frustumCulled={false}
        castShadow
      >
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#c6ccc1" roughness={0.38} flatShading />
      </instancedMesh>
    </>
  );
}
