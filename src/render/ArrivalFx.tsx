import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import type { OwnedVehicle } from '../sim/data';
import { arrivalPose, Arrivals, FALL, type Pose } from './arrival';
import { useCalm } from './motion';
import { LAY, SHAPE, SpriteBatch } from './sprites';

/** Carries a parked vehicle through its landing. */
export function Dropped({
  arrivals,
  id,
  children,
}: {
  arrivals: Arrivals;
  id: number;
  children: ReactNode;
}) {
  const ref = useRef<Group>(null);
  const pose = useMemo<Pose>(() => ({ height: 0, tall: 1, rock: 0 }), []);
  const moving = useRef(false);
  useFrame(() => {
    const now = arrivals.live.get(id);
    if (!ref.current || (!now && !moving.current)) return;
    moving.current = !!now;
    arrivalPose(now?.time ?? Infinity, pose);
    ref.current.position.y = pose.height;
    const wide = 1 / Math.sqrt(pose.tall);
    ref.current.scale.set(wide, pose.tall, wide);
    ref.current.rotation.z = pose.rock;
  });
  return <group ref={ref}>{children}</group>;
}

const PUFFS = 18;
const CLODS = 10;

/** Dust, a ring and a few clods where a vehicle lands. One draw call, and only while it lasts. */
export function ArrivalFx({
  arrivals,
  fleet,
  placing,
}: {
  arrivals: Arrivals;
  fleet: readonly OwnedVehicle[];
  /** True while the player can put vehicles down. */
  placing: boolean;
}) {
  const calm = useCalm();
  const batch = useMemo(() => new SpriteBatch(96, 3), []);
  useEffect(() => () => batch.dispose(), [batch]);
  useLayoutEffect(() => {
    arrivals.note(fleet, placing);
    if (calm) arrivals.live.clear();
  }, [arrivals, fleet, placing, calm]);
  useFrame((_, delta) => {
    if (!arrivals.live.size && !batch.mesh.visible) return;
    arrivals.step(Math.min(delta, 0.05));
    batch.begin();
    for (const a of arrivals.live.values()) {
      const t = (a.time - FALL) / 0.8;
      const [sin, cos] = [Math.sin(a.angle), Math.cos(a.angle)];
      if (t < 0) {
        // A tightening ring shows where it comes down.
        const near = a.time / FALL;
        const size = 3.4 - near * 1.2;
        batch.add(SHAPE.ring, LAY.floor, a.x, 0.09, a.z, size, size, '#fff6e2', near * 0.9, 0.14);
        continue;
      }
      if (t > 1) continue;
      const out = 1 - (1 - t) ** 3;
      if (t < 0.5) {
        const size = 1.9 + out * 3.1;
        const thin = 0.13 * (1 - t * 2);
        batch.add(SHAPE.ring, LAY.floor, a.x, 0.09, a.z, size, size, '#fff6e2', 0.8, thin, 0.2);
      }
      for (let i = 0; i < PUFFS; i++) {
        const around = ((i + (i % 2) * 0.35) / PUFFS) * Math.PI * 2;
        const [c, s] = [Math.cos(around), Math.sin(around)];
        // Puffs start at the edge of the footprint, not at its middle.
        const edge = 0.5 / Math.max(Math.abs(c) / a.width, Math.abs(s) / a.depth);
        const far = edge * 1.15 + out * (1.15 + ((i * 5) % 7) * 0.2);
        const [lx, lz] = [c * far, s * far];
        const x = a.x + lx * cos + lz * sin,
          z = a.z - lx * sin + lz * cos;
        const size = (0.52 + ((i * 7) % 5) * 0.17) * (0.6 + out * 0.8) * (1 - t * t * 0.6);
        const y = 0.1 + size * 0.5 + out * (0.1 + (i % 3) * 0.14);
        const fade = 1 - t * t;
        batch.add(
          SHAPE.shadow,
          LAY.face,
          x,
          y - 0.05,
          z,
          size * 1.12,
          size * 1.12,
          '#8a5f34',
          fade,
        );
        batch.add(
          SHAPE.shadow,
          LAY.face,
          x,
          y + size * 0.2,
          z,
          size * 0.86,
          size * 0.86,
          '#fff1d0',
          fade,
        );
      }
      if (t < 0.75)
        for (let i = 0; i < CLODS; i++) {
          const around = (i / CLODS) * Math.PI * 2 + 0.3;
          const far = 0.9 + out * (1.7 + (i % 3) * 0.5);
          const time = t * 0.7;
          const y = 0.1 + Math.max(0, time * (3.4 + (i % 4) * 0.5) - 9 * time * time);
          const size = 0.13 * (1 - t * 0.6);
          batch.add(
            SHAPE.slab,
            LAY.face,
            a.x + Math.cos(around) * far,
            y,
            a.z + Math.sin(around) * far,
            size,
            size * 0.8,
            i % 3 ? '#8a5a2c' : '#f0cd5c',
            1,
            0.3,
            0,
            t * 9 + i,
          );
        }
    }
    batch.commit();
  });
  return <primitive object={batch.mesh} />;
}
