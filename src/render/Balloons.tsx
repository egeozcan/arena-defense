import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type OrthographicCamera } from 'three';
import {
  BALLOONS,
  cabHeight,
  vehicleRadius,
  type Arena,
  type BalloonKind,
  type OwnedVehicle,
  type Run,
} from '../sim/data';
import type { Balloon } from '../sim/engine';
import { pitchforkRadius } from '../sim/strategy';
import type { SimView } from '../ui/sim-client';
import { BalloonBatch } from './balloon-batch';
import { balloonLift, balloonSize, type BalloonDrawer } from './balloon-look';
import { BALLOON_FRONT, BalloonSprites } from './balloon-sprites';
import { clearOfVehicles, Crowd } from './crowd';
import type { CabView } from './cab-view';
import { gatePlans } from './gates';
import { aimedAt, type Aim } from './AimFx';
import { FRAME, type FleetMap } from './fleet-map';
import { useCalm } from './motion';
import { reaches, reachOf } from './reach';
import { LAY, SHAPE, SpriteBatch } from './sprites';

const LIMIT = 360;
const AMBER = '#ffb01f';
// The land around the arena lies below its floor.
const OUTSIDE = -0.6;
const SHADE = '#1d1730';
const reachRing = (width: number, height: number, unreachable: number) =>
  Math.max(width, height) * 1.68 * (1.35 - 0.35 * unreachable);

/** Leave room for the whole picture, including the stroke, fins, crate and countdown. */
function reserveBalloon(
  map: FleetMap,
  zoom: number,
  b: { kind: BalloonKind; fleeing: boolean },
  u: number,
  v: number,
  width: number,
  height: number,
  unreachable: number,
  timer = 0,
) {
  const pad = 4 / zoom;
  const ring = Math.max(timer, unreachable > 0.02 ? reachRing(width, height, unreachable) : 0);
  const half = Math.max(ring, width * (b.fleeing ? 1.8 : b.kind === 'high' ? 1.55 : 1.25)) + pad;
  const top = Math.max(ring, height * (b.kind === 'carrier' ? 1.55 : 1.25)) + pad;
  const bottom = Math.max(ring, height * (b.kind === 'carrier' ? 2.4 : 1.35)) + pad;
  map.reserve(u - half, u + half, v - bottom, v + top);
}
/** Ticks a balloon stays down: after a blower or a crane, and after a gust. */
const SHORT_STAY = 300,
  LONG_STAY = 600;

function useBatches(limit: number, coarse: boolean) {
  const batches = useMemo(() => {
    const balloons: BalloonDrawer = coarse ? new BalloonSprites(limit) : new BalloonBatch(limit);
    const made = {
      balloons,
      floor: new SpriteBatch(limit * 2 + 60, 1),
      air: new SpriteBatch(limit * 3, coarse ? 2.4 : 3),
      coarse,
    };
    if (coarse) clearOfVehicles(made.floor.mesh);
    return made;
  }, [limit, coarse]);
  useEffect(
    () => () => {
      for (const batch of [batches.balloons, batches.air, batches.floor]) batch.dispose();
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
  { floor, air, coarse }: Batches,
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
    0.38 + 0.4 * Math.exp(-bottom * 0.42),
  );
  if (unreachable > 0.02) {
    const ring = reachRing(width, height, unreachable);
    air.add(SHAPE.marker, LAY.behind, x, y, z, ring, ring, AMBER, unreachable);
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
  if (!coarse && regen > 0.02)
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
  veil: number;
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
      room: new Float32Array(LIMIT),
      special: [] as number[],
      right: new Vector3(),
      up: new Vector3(),
      toward: new Vector3(),
      fleetCache: {
        sim: null as SimView | null,
        tick: -1,
        count: -1,
        reach: [] as ReturnType<typeof reachOf>[],
      },
      look: {
        kind: 'basic' as BalloonKind,
        layer: 1,
        armor: false,
        fleeing: false,
        regen: false,
        heading: 0,
        sortLift: 0,
      },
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
    const cache = view.fleetCache;
    if (cache.sim !== sim || cache.tick !== sim.tick || cache.count !== sim.vehicles.length) {
      cache.sim = sim;
      cache.tick = sim.tick;
      cache.count = sim.vehicles.length;
      cache.reach = sim.vehicles.map((v) => reachOf(v, sim.run));
    }
    const fleet = cache.reach;
    const forkRadius = pitchforkRadius(sim.run);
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
      for (const [i, b] of sim.balloons.entries()) {
        const x = b.px + (b.x - b.px) * alpha,
          z = b.pz + (b.z - b.pz) * alpha;
        const y = b.py + (b.y - b.py) * alpha;
        const radius = BALLOONS[b.kind].radius;
        // Give back the overview enlargement where a balloon brushes a chassis.
        let room = 1;
        for (const v of sim.vehicles) {
          if (y - radius >= cabHeight(v)) continue;
          const vx = v.px + (v.x - v.px) * alpha,
            vz = v.pz + (v.z - v.pz) * alpha;
          const gap = Math.hypot(x - vx, z - vz) - vehicleRadius(v) - radius;
          room = Math.min(room, smooth(0, 1.25, gap));
        }
        view.room[i] = room;
        const [width, height] = balloonSize(b.kind, room);
        const grow = (fit - 1) * room;
        crowd.add(
          x,
          balloonLift(b.kind, y, room) + height * grow * 0.7,
          z,
          width * (1 + grow),
          b.kind === 'high',
          right,
          up,
          toward,
          b.lowerUntil > sim.tick ? 3 : eased.current.get(b.id)?.front ? 1 : 0,
        );
      }
      crowd.measure();
      crowd.line();
    }
    cab?.update(sim, alpha, delta, calm);
    const draw = (b: Balloon, i: number) => {
      const seat = cab?.of(b.id);
      const armored = b.armor;
      let reachable = false;
      for (let k = 0; k < fleet.length; k++) {
        if (reaches(fleet[k], b.y, armored)) {
          reachable = true;
          break;
        }
      }
      const mine = chosen < 0 || reaches(fleet[chosen], b.y, armored);
      const gReach = reachable || !overview ? 0 : 1;
      const gDim = mine ? 0 : 1;
      const gOutline = chosen >= 0 && mine ? 1 : 0;
      const gTight = overview ? smooth(0.7, 3.4, crowd.near[i]) : 0;
      // Two that happen to meet stay whole; it takes a crowd to make a mass.
      const gShade = overview && !crowd.front[i] ? smooth(0.7, 1.5, crowd.near[i]) * 0.7 : 0;
      const gLift = overview ? crowd.lift[i] : 0;
      let mark = eased.current.get(b.id);
      if (!mark)
        eased.current.set(
          b.id,
          (mark = {
            reach: gReach,
            dim: gDim,
            outline: gOutline,
            tight: gTight,
            shade: gShade,
            lift: gLift,
            veil: 0,
            front: false,
            lowered: 0,
            stay: 0,
            seen: 0,
          }),
        );
      // Balloons bob across a height limit; easing keeps their marks from blinking.
      mark.reach += (gReach - mark.reach) * ease;
      mark.dim += (gDim - mark.dim) * ease;
      mark.outline += (gOutline - mark.outline) * ease;
      mark.tight += (gTight - mark.tight) * crowdEase;
      mark.shade += (gShade - mark.shade) * crowdEase;
      mark.front = overview && crowd.front[i] > 0;
      mark.lift = overview ? mark.lift + (gLift - mark.lift) * crowdEase : 0;
      mark.seen = frame.current;
      // Alone or in the first row a balloon is drawn large to be seen; those behind it shrink
      // to their true size.
      const back = mark.tight * mark.shade;
      const room = overview ? view.room[i] : 0;
      const boost = room * (1 - back * 0.7);
      const grown = 1 + (fit - 1) * room * (1 - back);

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
      const left = b.lowerUntil - sim.tick - alpha;
      const round = Math.max(width, height) * 1.5;
      const unreachable = mark.reach * (1 - mark.shade);
      if (overview) {
        const u = x * right.x + y * right.y + z * right.z;
        const v = x * up.x + y * up.y + z * up.z;
        const depth = x * toward.x + y * toward.y + z * toward.z + BALLOON_FRONT * width;
        const coverage = fleetMap.inFront(u, v, depth, width, height);
        // Keep both silhouettes visible, even when a whole row passes in front of a cab.
        const veil = smooth(0.28, 0.85, coverage);
        mark.veil += (veil - mark.veil) * (calm ? 1 : ease);
        reserveBalloon(
          fleetMap,
          camera.zoom,
          b,
          u,
          v,
          width,
          height,
          unreachable,
          left > 0 ? round : 0,
        );
      }
      const look = view.look;
      look.kind = b.kind;
      look.layer = b.layer;
      look.armor = b.armor;
      look.fleeing = b.fleeing;
      look.regen = b.regen;
      look.heading = Math.atan2(b.dx, b.dz);
      look.sortLift = mark.lift;
      balloons.add(
        look,
        x,
        y,
        z,
        width,
        height,
        calm ? 0 : Math.sin(sim.tick / 90 + b.id) * 0.09,
        // Under a hail of hits a whole crowd would turn white.
        hit * hit * 0.75 * (1 - mark.tight * 0.6),
        mark.dim,
        seat
          ? seat.mark
          : aimedAt(aim.current, b, forkRadius)
            ? 2
            : mark.outline * (1 - mark.tight * 0.55),
        b.regen ? 1 : 0,
        b.id,
        mark.tight,
        mark.shade,
        seat ? seat.glass : overview ? mark.veil : 0,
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
        unreachable,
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
      if (!overview || left <= 0) return;
      if (mark.lowered !== b.lowerUntil) {
        mark.lowered = b.lowerUntil;
        mark.stay = left > SHORT_STAY ? LONG_STAY : SHORT_STAY;
      }
      air.add(
        SHAPE.timer,
        LAY.behind,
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
    // The cab's glass and outlined passes use the leading instances. Glass
    // blends back to front, independent of the order the balloons spawned in.
    const count = Math.min(sim.balloons.length, LIMIT);
    if (cab) {
      const { special } = view;
      special.length = 0;
      toward.setFromMatrixColumn(camera.matrixWorld, 2);
      const depth = (b: Balloon) =>
        (b.px + (b.x - b.px) * alpha) * toward.x +
        (b.py + (b.y - b.py) * alpha) * toward.y +
        (b.pz + (b.z - b.pz) * alpha) * toward.z;
      for (let i = 0; i < count; i++) if (cab.special(sim.balloons[i].id)) special.push(i);
      special.sort((a, b) => depth(sim.balloons[a]) - depth(sim.balloons[b]));
      for (const i of special) draw(sim.balloons[i], i);
    }
    for (let i = 0; i < count; i++) if (!cab?.special(sim.balloons[i].id)) draw(sim.balloons[i], i);
    if (eased.current.size > sim.balloons.length + 40)
      for (const [id, mark] of eased.current)
        if (mark.seen !== frame.current) eased.current.delete(id);
    balloons.commit(time, size.width, size.height, camera as OrthographicCamera);
    floor.commit();
    air.commit();
  }, FRAME.balloons);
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
  fleetMap,
}: {
  run: Run;
  arena: Arena;
  chevrons: boolean;
  overview: boolean;
  highlight: number | null;
  fleetMap: FleetMap;
}) {
  const batches = useBatches(16, overview);
  const calm = useCalm();
  const plans = useMemo(
    () => gatePlans(run, arena),
    [run.round, run.seed, run.mode, run.contract, arena],
  );
  const fleet = useMemo(
    () => run.fleet.filter((v: OwnedVehicle) => v.placed).map((v) => reachOf(v, run)),
    [run.fleet, run.mode, run.directives],
  );
  const chosen = useMemo(() => {
    const v = run.fleet.find((v) => v.id === highlight);
    return v ? reachOf(v, run) : null;
  }, [run.fleet, run.mode, run.directives, highlight]);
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
        if (overview) {
          const axes = camera.matrixWorld.elements;
          const u = x * axes[0] + y * axes[1] + (z + along) * axes[2];
          const v = x * axes[4] + y * axes[5] + (z + along) * axes[6];
          reserveBalloon(fleetMap, camera.zoom, spawn, u, v, w, h, lost ? 1 : 0);
        }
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
  }, FRAME.balloons);
  return (
    <>
      <primitive object={batches.balloons.group} />
      <primitive object={batches.floor.mesh} />
      <primitive object={batches.air.mesh} />
    </>
  );
}
