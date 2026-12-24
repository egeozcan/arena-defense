import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type OrthographicCamera } from 'three';
import { BALLOONS, type Arena, type OwnedVehicle, type Run } from '../sim/data';
import type { Balloon } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { BalloonBatch } from './balloon-batch';
import { balloonLift, balloonSize, type BalloonDrawer } from './balloon-look';
import { BalloonSprites } from './balloon-sprites';
import { clearOfVehicles, Crowd } from './crowd';
import type { CabView } from './cab-view';
import { gatePlans } from './gates';
import { aimedAt, type Aim } from './AimFx';
import type { FleetMap } from './fleet-map';
import { useCalm } from './motion';
import { reaches, reachOf } from './reach';
import { LAY, SHAPE, SpriteBatch } from './sprites';

const LIMIT = 360;
const AMBER = '#ffb01f';
// The land around the arena lies below its floor.
const OUTSIDE = -0.6;
const SHADE = '#1d1730';
const BOTH = [true, false];
/** Ticks a balloon stays down: after a blower or a crane, and after a gust. */
const SHORT_STAY = 300,
  LONG_STAY = 600;

function useBatches(limit: number, coarse: boolean) {
  const batches = useMemo(() => {
    const balloons: BalloonDrawer = coarse ? new BalloonSprites(limit) : new BalloonBatch(limit);
    const made = {
      balloons,
      floor: new SpriteBatch(limit * 2 + 60, 1),
      air: new SpriteBatch(limit * 3, 3),
    };
    if (coarse) {
      clearOfVehicles(made.air.mesh);
      clearOfVehicles(made.floor.mesh);
    }
    return made;
  }, [limit, coarse]);
  useEffect(
    () => () => {
      for (const batch of Object.values(batches)) batch.dispose();
    },
    [batches],
  );
  return batches;
}
type Batches = ReturnType<typeof useBatches>;

/**
 * Contact shadow, and for unreachable balloons the amber ring, drop line and floor dot.
 * `load` is how far a crate hangs below the balloon.
 */
function marks(
  { floor, air }: Batches,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  load: number,
  ground: number,
  unreachable: number,
  /** How clearly to show that it heals; in a crowd its green edge alone says so. */
  regen: number,
  time: number,
) {
  const bottom = Math.max(0, y - height - load - ground);
  const spread = width * (1.12 + Math.min(8, bottom) * 0.045);
  floor.add(
    SHAPE.shadow,
    LAY.floor,
    // Away from the sun, by as much as it floats: that is how the eye tells its height.
    x + (y - ground) * 0.34,
    ground + 0.085,
    z - (y - ground) * 0.27,
    spread,
    spread,
    SHADE,
    0.28 + 0.36 * Math.exp(-bottom * 0.42),
  );
  if (unreachable > 0.02) {
    const ring = Math.max(width, height) * 1.68 * (1.35 - 0.35 * unreachable);
    air.add(SHAPE.marker, LAY.face, x, y, z, ring, ring, AMBER, unreachable);
    const top = y - Math.max(ring * 0.98, load ? height + load : 0);
    if (top > ground + 0.3)
      air.add(
        SHAPE.dashes,
        LAY.drop,
        x,
        top,
        z,
        0.1,
        top - ground - 0.1,
        AMBER,
        unreachable * 0.95,
      );
    floor.add(SHAPE.dot, LAY.floor, x, ground + 0.09, z, 0.42, 0.42, AMBER, unreachable);
  }
  const plus = Math.min(0.36, width * 0.42);
  if (regen > 0.02)
    air.add(
      SHAPE.plus,
      LAY.face,
      x + width * 0.55,
      y + height * 0.95 + Math.sin(time * 3 + x) * 0.05,
      z - width * 0.55,
      plus,
      plus,
      '#7df08a',
      regen,
    );
}

interface Mark {
  reach: number;
  dim: number;
  outline: number;
  /** How crowded it is here, and how far it has merged with the mass behind the front row. */
  tight: number;
  shade: number;
  front: boolean;
  lift: number;
  /** When its current stay near the floor ends, and how long that is, in ticks. */
  lowered: number;
  stay: number;
  seen: number;
}
const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function BalloonInstances({
  sim,
  interpolation,
  overview,
  highlight,
  cab,
  fleetMap,
  aim,
}: {
  aim: { current: Aim };
  /** Where the vehicles are on the screen. */
  fleetMap: FleetMap;
  sim: SimView;
  interpolation: { current: number };
  overview: boolean;
  /** While driving: how balloons near the seat give way. */
  cab: CabView | null;
  highlight: number | null;
}) {
  const batches = useBatches(LIMIT, overview);
  const calm = useCalm();
  const eased = useRef(new Map<number, Mark>());
  const frame = useRef(0);
  const view = useMemo(
    () => ({
      crowd: new Crowd(LIMIT),
      right: new Vector3(),
      up: new Vector3(),
      toward: new Vector3(),
    }),
    [],
  );
  useFrame(({ size, clock, camera }, delta) => {
    const { balloons, floor, air } = batches;
    balloons.begin();
    floor.begin();
    air.begin();
    frame.current++;
    const ease = 1 - Math.exp(-Math.min(delta, 0.1) * 11);
    const fleet = sim.vehicles.map(reachOf);
    const chosen = sim.vehicles.findIndex((v) => v.id === highlight);
    const alpha = interpolation.current;
    const time = calm ? 0 : clock.elapsedTime;
    const { crowd, right, up, toward } = view;
    // The large arena is seen from further away, so its balloons are drawn larger still.
    const fit = overview ? Math.min(1.4, Math.max(1, 18 / (camera as OrthographicCamera).zoom)) : 1;
    const crowdEase = 1 - Math.exp(-Math.min(delta, 0.1) * 5);
    if (overview) {
      camera.matrixWorld.extractBasis(right, up, toward);
      crowd.begin();
      for (const b of sim.balloons) {
        const [u, v] = [
          b.x * right.x + b.y * right.y + b.z * right.z,
          b.x * up.x + b.y * up.y + b.z * up.z,
        ];
        crowd.add(
          b.x,
          b.y,
          b.z,
          BALLOONS[b.kind].radius * 1.4 * fit,
          b.kind === 'high',
          right,
          up,
          toward,
          // The crescent left of a balloon round a vehicle is no place for its marks. One
          // that is down for a while goes first: its ring has to be seen.
          fleetMap.at(u, v) >= 0
            ? -1
            : b.lowerUntil > sim.tick
              ? 3
              : eased.current.get(b.id)?.front
                ? 1
                : 0,
        );
      }
      crowd.measure();
      crowd.line();
    }
    cab?.update(sim, alpha, delta, calm);
    const draw = (b: Balloon, i: number) => {
      const seat = cab?.of(b.id);
      const armored = b.armor;
      const reachable = fleet.some((reach) => reaches(reach, b.y, armored));
      const mine = chosen < 0 || reaches(fleet[chosen], b.y, armored);
      const goal = {
        reach: reachable || !overview ? 0 : 1,
        dim: mine ? 0 : 1,
        outline: chosen >= 0 && mine ? 1 : 0,
        tight: overview ? smooth(0.7, 3.4, crowd.near[i]) : 0,
        // Two that happen to meet stay whole; it takes a crowd to make a mass.
        shade: overview && !crowd.front[i] ? smooth(0.7, 1.5, crowd.near[i]) * 0.7 : 0,
        lift: overview ? crowd.lift[i] : 0,
      };
      let mark = eased.current.get(b.id);
      if (!mark)
        eased.current.set(b.id, (mark = { ...goal, front: false, lowered: 0, stay: 0, seen: 0 }));
      // Balloons bob across a height limit; easing keeps their marks from blinking.
      mark.reach += (goal.reach - mark.reach) * ease;
      mark.dim += (goal.dim - mark.dim) * ease;
      mark.outline += (goal.outline - mark.outline) * ease;
      mark.tight += (goal.tight - mark.tight) * crowdEase;
      mark.shade += (goal.shade - mark.shade) * crowdEase;
      mark.front = overview && crowd.front[i] > 0;
      mark.lift = overview ? mark.lift + (goal.lift - mark.lift) * crowdEase : 0;
      mark.seen = frame.current;
      const flying = b.kind === 'high';
      // Alone or in the first row a balloon is drawn large to be seen; those behind it shrink
      // to their true size.
      const back = mark.tight * mark.shade;
      const boost = overview ? 1 - back * 0.7 : 0;
      const grown = 1 + (fit - 1) * (1 - back);

      const age = sim.effectTick - b.hitTick;
      const hit = b.hitTick === b.spawned && b.hp === b.maxHp ? 0 : Math.max(0, 1 - age / 14);
      const squeeze = hit * Math.cos(age * 0.46) * (b.armor ? 0.45 : 1.25);
      const born = Math.min(1, Math.max(0.12, (sim.tick - b.spawned + alpha) / 14));
      const appear = calm ? 1 : born + Math.sin(born * Math.PI) * 0.22;
      const [w, h] = balloonSize(b.kind, boost);
      const drawn = appear * (seat?.size ?? 1);
      if (drawn < 0.02) return;
      const width = w * grown * (1 + squeeze * 0.2) * drawn,
        height = h * grown * (1 - squeeze * 0.24) * drawn;
      const x = b.px + (b.x - b.px) * alpha,
        z = b.pz + (b.z - b.pz) * alpha,
        y = balloonLift(b.kind, b.py + (b.y - b.py) * alpha, boost) + h * (grown - 1) * 0.7;
      balloons.add(
        { ...b, heading: Math.atan2(b.dx, b.dz) },
        x + toward.x * mark.lift,
        y + toward.y * mark.lift,
        z + toward.z * mark.lift,
        width,
        height,
        calm ? 0 : Math.sin(sim.tick / 90 + b.id) * 0.09,
        // Under a hail of hits a whole crowd would turn white.
        hit * hit * 0.75 * (1 - mark.tight * 0.6),
        mark.dim,
        seat ? seat.mark : aimedAt(aim.current, b) ? 2 : mark.outline * (1 - mark.tight * 0.55),
        b.regen ? 1 : 0,
        b.id,
        flying ? Math.max(0.55, mark.tight) : mark.tight,
        mark.shade,
        seat ? seat.glass : 0,
        seat ? 1 - seat.glass : 1,
      );
      marks(
        batches,
        x,
        y,
        z,
        width,
        height,
        b.kind === 'carrier' ? width * 1.15 : 0,
        0,
        mark.reach * (1 - mark.shade),
        b.regen
          ? (1 - smooth(0.05, 0.4, mark.tight)) * (1 - mark.shade) * (1 - (seat?.glass ?? 0))
          : 0,
        time,
      );
      if (overview && b.kind === 'carrier') {
        // The one that brings the hay comes with its own light and a slow crown of rays.
        const halo = Math.max(width, height) * 1.75;
        floor.add(SHAPE.glow, LAY.face, x, y, z, halo * 1.25, halo * 1.25, '#ffcf3d', 0.9, 0, 0.4);
        for (let i = 0; i < 2; i++)
          floor.add(
            SHAPE.burst,
            LAY.face,
            x,
            y,
            z,
            halo * (0.9 - i * 0.12),
            halo * (0.9 - i * 0.12),
            i ? '#fff3b0' : '#ffb01f',
            i ? 0.5 : 0.55,
            time * (i ? -0.12 : 0.1),
            0.3,
          );
      }
      const left = b.lowerUntil - sim.tick - alpha;
      if (!overview || left <= 0) return;
      if (mark.lowered !== b.lowerUntil) {
        mark.lowered = b.lowerUntil;
        mark.stay = left > SHORT_STAY ? LONG_STAY : SHORT_STAY;
      }
      const round = Math.max(width, height) * 1.5;
      air.add(
        SHAPE.timer,
        LAY.face,
        x,
        y,
        z,
        round,
        round,
        left < 120 ? AMBER : '#8feaff',
        1 - mark.shade,
        left / mark.stay,
      );
    };
    // In the driver's view the outlined and the glass ones go first: they are drawn twice.
    for (const first of BOTH)
      for (let i = 0; i < sim.balloons.length && i < LIMIT; i++)
        if (!!cab?.special(sim.balloons[i].id) === first) draw(sim.balloons[i], i);
    if (eased.current.size > sim.balloons.length + 40)
      for (const [id, mark] of eased.current)
        if (mark.seen !== frame.current) eased.current.delete(id);
    balloons.commit(time, size.width, size.height, camera as OrthographicCamera);
    floor.commit();
    air.commit();
  });
  return (
    <>
      <primitive object={batches.balloons.group} />
      <primitive object={batches.floor.mesh} />
      <primitive object={batches.air.mesh} />
    </>
  );
}

// Offsets from the gate, outward and along the wall, in metres.
const CLUSTER = [
  [2.6, 0.2],
  [3.9, -1.7],
  [4.1, 1.9],
  [5.4, 0.1],
  [2.4, -2.9],
  [2.7, 3],
  [5.6, -2.7],
];

/** Setup view of each gate in use: chevrons pointing in and the balloons that wait outside. */
export function GatePreview({
  run,
  arena,
  chevrons,
  overview,
  highlight,
}: {
  run: Run;
  arena: Arena;
  chevrons: boolean;
  overview: boolean;
  highlight: number | null;
}) {
  const batches = useBatches(16, overview);
  const calm = useCalm();
  const plans = useMemo(() => gatePlans(run, arena), [run.round, run.seed, run.mode, arena]);
  const fleet = useMemo(
    () => run.fleet.filter((v: OwnedVehicle) => v.placed).map(reachOf),
    [run.fleet],
  );
  const chosen = useMemo(() => {
    const v = run.fleet.find((v) => v.id === highlight);
    return v ? reachOf(v) : null;
  }, [run.fleet, highlight]);
  useFrame(({ size, clock, camera }) => {
    const { balloons, floor, air } = batches;
    balloons.begin();
    floor.begin();
    air.begin();
    const time = calm ? 0 : clock.elapsedTime;
    const boost = overview ? 1 : 0;
    for (const { gate, z, preview } of plans) {
      const inward = gate === 0 ? 1 : -1;
      const edge = gate === 0 ? 0 : arena.width;
      if (chevrons)
        floor.add(
          SHAPE.chevrons,
          LAY.floor,
          edge + inward * 5,
          0.1,
          z,
          2.1,
          4.4,
          '#fff3d6',
          1,
          (time * 0.55) % 1,
          0,
          (inward * Math.PI) / 2,
        );
      preview.forEach(({ spawn, height }, i) => {
        const [out, along] = CLUSTER[i];
        const armor = spawn.armor || spawn.kind === 'armored';
        const x = edge - inward * out,
          y = balloonLift(spawn.kind, height, boost) + Math.sin(time * 1.5 + i * 1.7) * 0.14;
        const [w, h] = balloonSize(spawn.kind, boost);
        const mine = !chosen || reaches(chosen, height, armor);
        balloons.add(
          { ...spawn, armor, heading: (inward * Math.PI) / 2 },
          x,
          y,
          z + along,
          w,
          h,
          Math.sin(time + i) * 0.07,
          0,
          mine ? 0 : 1,
          chosen && mine ? 1 : 0,
          spawn.regen ? 1 : 0,
          i,
        );
        const lost =
          overview && fleet.length > 0 && !fleet.some((reach) => reaches(reach, height, armor));
        marks(
          batches,
          x,
          y,
          z + along,
          w,
          h,
          spawn.kind === 'carrier' ? w * 1.15 : 0,
          OUTSIDE,
          lost ? 1 : 0,
          spawn.regen ? 1 : 0,
          time,
        );
      });
    }
    balloons.commit(time, size.width, size.height, camera as OrthographicCamera);
    floor.commit();
    air.commit();
  });
  return (
    <>
      <primitive object={batches.balloons.group} />
      <primitive object={batches.floor.mesh} />
      <primitive object={batches.air.mesh} />
    </>
  );
}
