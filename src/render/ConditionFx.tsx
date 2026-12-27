import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Arena, Run } from '../sim/data';
import { crosswindStrength, roundPlan } from '../sim/strategy';
import type { SimView } from '../ui/sim-client';
import { clearOfVehicles } from './crowd';
import { useCalm, useQuality } from './motion';
import { LAY, SHAPE, SpriteBatch } from './sprites';

const WIND_HUE = '#c4f7ff';
const UPDRAFT_HUE = '#ffe08a';
const REGROWTH_HUE = '#7df08a';

/**
 * Stylized low-poly environmental cues for active field conditions:
 * - Crosswind: cyclic directional ribbons across the arena (static markers in calm mode)
 * - Updraft: rising warm thermal rings & motes
 * - Regrowth: gentle green pollen motes drifting above the floor
 */
export function ConditionFx({
  run,
  arena,
  sim,
  overview,
}: {
  run: Run;
  arena: Arena;
  sim: SimView | null;
  overview: boolean;
}) {
  const calm = useCalm();
  const thin = useQuality() === 'low' ? 0.5 : 1;
  const plan = useMemo(
    () => roundPlan(run),
    [run.mode, run.round, run.seed, run.contract],
  );
  const hasWind = plan.conditions.includes('crosswind');
  const hasUpdraft = plan.conditions.includes('updraft');
  const hasRegrowth = plan.conditions.includes('regrowth');
  const active = hasWind || hasUpdraft || hasRegrowth;

  const windPhase = useRef(0);
  const batches = useMemo(() => {
    const floor = new SpriteBatch(96, 1.4);
    const air = new SpriteBatch(240, 2.2);
    if (overview) clearOfVehicles(floor.mesh);
    return { floor, air };
  }, [overview]);

  useEffect(
    () => () => {
      batches.floor.dispose();
      batches.air.dispose();
    },
    [batches],
  );

  useFrame(({ clock }, delta) => {
    const { floor, air } = batches;
    floor.begin();
    air.begin();
    if (!active) {
      floor.commit();
      air.commit();
      return;
    }
    const time = calm ? 0 : clock.elapsedTime;
    const dt = calm ? 0 : Math.min(delta, 0.1);
    const { width, depth } = arena;

    if (hasWind) {
      const dir = plan.windDir;
      const turn = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      const gusting = sim
        ? crosswindStrength(run.mode, plan.conditions, sim.tick) > 0.05
        : true;
      windPhase.current = (windPhase.current + dt * (gusting ? 0.28 : 0.09) * dir) % 1;
      const strength = sim ? (gusting ? 0.72 : 0.22) : 0.48;
      const rows = Math.max(2, Math.round((depth / 7.5) * thin));
      const cols = Math.max(2, Math.round((width / 10) * thin));
      for (let r = 0; r < rows; r++) {
        const z = ((r + 0.5) / rows) * (depth - 4) + 2;
        for (let c = 0; c < cols; c++) {
          const phase = calm
            ? (c + 0.5) / cols
            : ((c / cols + windPhase.current) % 1 + 1) % 1;
          const x = 2 + phase * (width - 4);
          const edgeFade = Math.min(1, (x - 1.5) / 2.5, (width - 1.5 - x) / 2.5);
          floor.add(
            SHAPE.chevrons,
            LAY.floor,
            x,
            0.11,
            z,
            0.75,
            2.1,
            WIND_HUE,
            strength * edgeFade,
            calm ? 0.25 : (time * 1.1) % 1,
            0,
            turn,
          );
        }
      }
    }

    if (hasUpdraft) {
      const count = Math.max(4, Math.round((width * depth) / 48 * thin));
      for (let i = 0; i < count; i++) {
        const sx = (((i * 0.6180339) % 1) * (width - 6)) + 3;
        const sz = ((((i * 0.381966 + 0.23) % 1)) * (depth - 6)) + 3;
        const cycle = calm ? 0.35 + (i % 3) * 0.2 : (time * 0.32 + i * 0.27) % 1;
        const y = 0.35 + cycle * 4.4;
        const fade = Math.sin(cycle * Math.PI);
        const radius = 0.55 + cycle * 0.45;
        air.add(
          SHAPE.ring,
          LAY.floor,
          sx,
          y,
          sz,
          radius,
          radius,
          UPDRAFT_HUE,
          0.42 * fade,
          0.16,
        );
        if (!calm && i % 2 === 0) {
          air.add(
            SHAPE.dot,
            LAY.face,
            sx + Math.sin(time * 2 + i) * 0.35,
            y + 0.35,
            sz + Math.cos(time * 2 + i) * 0.35,
            0.14,
            0.14,
            '#fff5cc',
            0.55 * fade,
          );
        }
      }
    }

    if (hasRegrowth) {
      const count = Math.max(5, Math.round((width * depth) / 40 * thin));
      for (let i = 0; i < count; i++) {
        const sx = (((i * 0.754877) % 1) * (width - 5)) + 2.5;
        const sz = (((i * 0.56984 + 0.17) % 1) * (depth - 5)) + 2.5;
        const cycle = calm ? 0.5 : (time * 0.24 + i * 0.31) % 1;
        const y = 0.6 + cycle * 2.6 + Math.sin(time * 1.5 + i) * 0.15;
        const fade = calm ? 0.5 : Math.sin(cycle * Math.PI) * 0.7;
        air.add(
          SHAPE.plus,
          LAY.face,
          sx + Math.sin(time + i * 1.9) * 0.4,
          y,
          sz + Math.cos(time + i * 1.3) * 0.4,
          0.22,
          0.22,
          REGROWTH_HUE,
          fade,
        );
      }
    }

    floor.commit();
    air.commit();
  });

  if (!active) return null;
  return (
    <>
      <primitive object={batches.floor.mesh} />
      <primitive object={batches.air.mesh} />
    </>
  );
}
