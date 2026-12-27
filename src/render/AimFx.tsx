import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Arena } from '../sim/data';
import type { Balloon } from '../sim/engine';
import { pitchforkRadius } from '../sim/strategy';
import type { SimView } from '../ui/sim-client';
import { clearOfVehicles } from './crowd';
import { useCalm } from './motion';
import { LAY, SHAPE, SpriteBatch } from './sprites';
import type { FleetOutline } from './VehicleOutlines';

/** Metres round the pointer in which a pitchfork hits, on the floor and at any height. */
export const FORK_RADIUS = 1.5;
/** Metres of drag from which on a gust has a direction. */
export const MIN_DRAG = 1.5;
const MINT = '#5fe3a1',
  CREAM = '#fff6dc',
  WIND = '#c4f7ff';

/** What the player points at with an ability in hand, in metres on the floor of the arena. */
export interface Aim {
  armed: string | null;
  on: boolean;
  x: number;
  z: number;
  /** Where the drag of a gust began. */
  from: { x: number; z: number } | null;
  /** The vehicle under the pointer. */
  vehicle: number | null;
}
export const noAim = (): Aim => ({
  armed: null,
  on: false,
  x: 0,
  z: 0,
  from: null,
  vehicle: null,
});

/** The way a gust would blow, or null while the drag is too short to tell. */
export function gustWay({ from, x, z }: Aim) {
  if (!from) return null;
  const [dx, dz] = [x - from.x, z - from.z],
    length = Math.hypot(dx, dz);
  return length < MIN_DRAG ? null : { dx, dz, length };
}

/** Whether the ability in hand would do something special to a balloon: hit it or pull it down. */
export function aimedAt(
  aim: Aim,
  b: Pick<Balloon, 'x' | 'z' | 'kind'>,
  forkRadius = FORK_RADIUS,
) {
  if (aim.armed === 'pitchfork')
    return aim.on && Math.hypot(b.x - aim.x, b.z - aim.z) < forkRadius;
  return aim.armed === 'gust' && b.kind === 'high' && gustWay(aim) !== null;
}

const LANES = 5.5,
  STEP = 9;

/** Shows on the floor and on the fleet what the ability in the player's hand would do. */
export function AimFx({
  aim,
  sim,
  arena,
  outline,
}: {
  aim: { current: Aim };
  sim: SimView;
  arena: Arena;
  outline: FleetOutline;
}) {
  const calm = useCalm();
  // The wind lies on the floor under the fight; what follows the pointer goes over everything.
  const { floor, over } = useMemo(() => {
    const made = { floor: new SpriteBatch(180, 1.5), over: new SpriteBatch(8, 6) };
    clearOfVehicles(made.floor.mesh);
    made.over.mesh.material.depthTest = false;
    return made;
  }, []);
  useEffect(
    () => () => {
      floor.dispose();
      over.dispose();
      outline.tints.clear();
    },
    [floor, over, outline],
  );

  useFrame(({ clock }) => {
    const now = aim.current,
      time = calm ? 0 : clock.elapsedTime;
    floor.begin();
    over.begin();
    outline.tints.clear();
    if (now.armed === 'boost') {
      // Those that are boosted already would gain nothing.
      const beat = calm ? 0.6 : 0.5 + 0.5 * Math.sin(time * 5.5);
      for (const v of sim.vehicles)
        if (v.boostUntil <= sim.tick)
          outline.tints.set(
            v.id,
            v.id === now.vehicle
              ? { hue: '#d9fffc', width: 8 }
              : { hue: '#4ff0ea', width: 4.4 + beat * 2.6 },
          );
    } else if (now.armed === 'pitchfork' && now.on) {
      const forkRadius = pitchforkRadius(sim.run);
      const hits = sim.balloons.some((b) => aimedAt(now, b, forkRadius));
      const hue = hits ? MINT : CREAM;
      const mark = (shape: number, size: number, color: string, alpha: number, param = 0) =>
        over.add(shape, LAY.floor, now.x, 0.1, now.z, size, size, color, alpha, param);
      mark(SHAPE.ring, forkRadius, hue, hits ? 0.3 : 0.16, 2);
      mark(SHAPE.ring, forkRadius + 0.07, '#141a33', 0.95, 0.19);
      mark(SHAPE.ring, forkRadius, hue, 1, 0.1);
      mark(SHAPE.dot, 0.2, hue, 1);
    } else if (now.armed === 'gust') {
      const way = gustWay(now);
      if (way) {
        const [ux, uz] = [way.dx / way.length, way.dz / way.length],
          turn = Math.atan2(ux, uz);
        // The wind takes in the whole arena, so it is shown all over the floor.
        const reach = Math.hypot(arena.width, arena.depth) / 2;
        const [cx, cz] = [arena.width / 2, arena.depth / 2];
        for (let lane = -Math.ceil(reach / LANES); lane <= reach / LANES; lane++)
          for (let at = -reach + (lane % 2 ? STEP / 2 : 0); at <= reach; at += STEP) {
            const [x, z] = [cx + ux * at - uz * lane * LANES, cz + uz * at + ux * lane * LANES];
            if (x < 2.5 || z < 2.5 || x > arena.width - 2.5 || z > arena.depth - 2.5) continue;
            // Clear of the arrow, which leads.
            const [ax, az] = [x - now.from!.x, z - now.from!.z];
            const along = Math.max(0, Math.min(way.length, ax * ux + az * uz));
            if (Math.hypot(ax - ux * along, az - uz * along) < 3) continue;
            floor.add(
              SHAPE.chevrons,
              LAY.floor,
              x,
              0.1,
              z,
              0.85,
              2.6,
              WIND,
              0.62,
              (time * 0.9) % 1,
              0,
              turn,
            );
          }
        const half = 1.15;
        over.add(
          SHAPE.arrow,
          LAY.floor,
          now.from!.x + way.dx / 2,
          0.12,
          now.from!.z + way.dz / 2,
          half,
          way.length / 2,
          WIND,
          1,
          way.length / 2 / half,
          0,
          turn,
        );
      } else if (now.on) {
        // Nothing dragged yet: a handle, and four ways to go.
        const { x, z } = now.from ?? now;
        const nudge = calm ? 0 : Math.sin(time * 4) * 0.12;
        over.add(SHAPE.ring, LAY.floor, x, 0.1, z, 0.95, 0.95, '#141a33', 0.95, 0.34);
        over.add(SHAPE.ring, LAY.floor, x, 0.1, z, 0.88, 0.88, WIND, 1, 0.18);
        for (let i = 0; i < 4; i++) {
          const turn = (i * Math.PI) / 2,
            far = 1.95 + nudge;
          over.add(
            SHAPE.arrow,
            LAY.floor,
            x + Math.sin(turn) * far,
            0.1,
            z + Math.cos(turn) * far,
            0.6,
            0.62,
            WIND,
            1,
            1.03,
            0,
            turn,
          );
        }
      }
    }
    floor.commit();
    over.commit();
  });
  return (
    <>
      <primitive object={floor.mesh} />
      <primitive object={over.mesh} />
    </>
  );
}
