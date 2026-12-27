import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Object3D, Vector3 } from 'three';
import { BALLOONS } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import { vehicleStats, vehicleTool } from '../sim/capabilities';
import { driverSide, type DriverInput } from '../sim/vehicle-pilot';
import type { SimView } from '../ui/sim-client';
import { beadGeometry, coinGeometry, Jet, petalGeometry } from './cockpit-shapes';
import { asideFrom, type Aside } from './cab-view';
import type { DriverRig } from './driver-rig';
import { useCalm, useQuality } from './motion';
import { LAY, SHAPE, smoke, SpriteBatch } from './sprites';
import { PropBatch } from './toon-props';

// The driver's own tool at work, drawn for an eye a few metres away. Effects of the other
// vehicles and all sounds of battle further off stay with CombatEffects.

/**
 * The view that CombatEffects gets while driving: without the driver's own strokes and
 * without pops, which this file draws. The lists change once per tick, so they are cached.
 */
export function withoutDriver(sim: SimView, driverId: number): SimView {
  const cached = <T,>(read: () => T[], keep: (item: T) => boolean) => {
    let from: T[] | null = null,
      kept: T[] = [];
    return () => {
      const now = read();
      if (now !== from || now.length < kept.length) kept = (from = now).filter(keep);
      return kept;
    };
  };
  return Object.create(sim, {
    attacks: {
      get: cached(
        () => sim.attacks,
        (hit) => hit.vehicleId !== driverId || !!hit.ability,
      ),
    },
    impacts: {
      get: cached(
        () => sim.impacts,
        (hit) => hit.vehicleId !== driverId,
      ),
    },
    events: {
      get: cached(
        () => sim.events,
        () => false,
      ),
    },
  }) as SimView;
}

const HISTORY = 96;
/** Where the nozzle and the wheels were during the last second and a half. */
class Trail {
  private readonly data = new Float32Array(HISTORY * 10);
  private head = -1;
  private last = -1;
  push(time: number, muzzle: Vector3, aim: Vector3, x: number, z: number, angle: number) {
    if (time < this.last) this.head = -1;
    // Paused, or drawing faster than the simulation moves.
    if (this.head >= 0 && time - this.last < 0.012) return;
    this.last = time;
    this.head++;
    this.data.set(
      [time, muzzle.x, muzzle.y, muzzle.z, aim.x, aim.y, aim.z, x, z, angle],
      (this.head % HISTORY) * 10,
    );
  }
  /** Offset of the newest sample that is not younger than `time`. */
  at(time: number) {
    for (let i = this.head; i > this.head - HISTORY && i >= 0; i--) {
      const at = (i % HISTORY) * 10;
      if (this.data[at] <= time) return at;
    }
    return -1;
  }
  read(at: number, field: number) {
    return this.data[at + field];
  }
}
// Repeatable scatter, so an effect looks the same on every frame it is drawn.
const scatter = (seed: number) => {
  const s = Math.sin(seed * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
};
const LOOK = {
  sprayer: ['#38e0d6', '#e9fffb', '#9cf7ea'],
  blower: ['#bfefff', '#ffffff', '#e4f8ff'],
  baler: ['#ffcf4d', '#fff0b8', '#f3a93a'],
  mixer: ['#b9c4c1', '#e4eae6', '#98a5a4'],
  harvester: ['#ffd75e', '#fff3c4', '#f0a53a'],
  excavator: ['#c98f52', '#f0d3a0', '#a26c3c'],
  crane: ['#ffd27a', '#fff6dc', '#9fd4e6'],
  bulldozer: ['#d9a35e', '#f6dcae', '#b17a42'],
} as const;
/** Pops drawn in full at a time near the driver, and further off; the rest are small puffs. */
const FULL = 3,
  FULL_FAR = 5;
const NEAR = 9;
/** How long a pop near the driver may stay in the picture, in seconds. */
const POP_TIME = 0.38;
const STAR = [
  { size: 0.95, hue: '#ffd34a' },
  { size: 0.68, hue: '#fffaf0' },
];
const LEAVES = ['#6cbf4b', '#f2a63b', '#a9d24e', '#e8643c'];
const forward = new Vector3(0, 0, 1);

export function CockpitEffects({
  sim,
  vehicle: v,
  input,
  rig,
  interpolation,
}: {
  sim: SimView;
  vehicle: SimVehicle;
  input: { current: DriverInput };
  rig: DriverRig;
  interpolation: { current: number };
}) {
  const calm = useCalm(),
    thin = useQuality() === 'low' ? 0.4 : 1;
  const { kind } = v;
  const batches = useMemo(
    () => ({
      floor: new SpriteBatch(120, 2),
      air: new SpriteBatch(260, 6),
      beads: new PropBatch(beadGeometry(), 900, { shine: 0.8 }),
      petals: new PropBatch(petalGeometry(), 360, { twoSided: true, shine: 0.9 }),
      puffs: new SpriteBatch(200, 5),
      coins: new PropBatch(coinGeometry(), 40, { shine: 0.8 }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const batch of Object.values(batches)) batch.dispose();
    },
    [batches],
  );
  const jet = useMemo(
    () =>
      kind === 'sprayer'
        ? new Jet(false, '#2fd6d2', '#f1fffd')
        : kind === 'blower'
          ? new Jet(true, '#a8e6ff', '#ffffff')
          : null,
    [kind],
  );
  useEffect(() => () => jet?.dispose(), [jet]);
  const state = useMemo(
    () => ({
      trail: new Trail(),
      firing: false,
      opened: -9,
      closed: -9,
      obj: new Object3D(),
      way: new Vector3(),
      eye: new Vector3(),
      aim: new Vector3(),
      from: new Vector3(),
      aside: { x: 0, y: 0, z: 0 } as Aside,
      /** Pops by their place in the picture, and the ticks of the latest full ones. */
      ranks: new Map<number, boolean>(),
      full: [] as number[],
      fullFar: [] as number[],
    }),
    [],
  );
  useFrame(() => {
    const { floor, air, beads, petals, puffs, coins } = batches;
    const { trail, obj, way, eye, aim, from, aside, ranks } = state;
    for (const batch of Object.values(batches)) batch.begin();
    const now = sim.effectTick,
      time = now / 60,
      alpha = interpolation.current;
    const [clear, light, dark] = LOOK[kind];
    const some = (count: number) => Math.max(1, Math.round(count * thin * (calm ? 0.5 : 1)));
    const ctx = { ...sim.run, tick: sim.tick };
    const { range } = vehicleStats(v, ctx);
    const x = v.px + (v.x - v.px) * alpha,
      z = v.pz + (v.z - v.pz) * alpha;
    eye.copy(rig.eye);
    eye.x += sim.arena.width / 2;
    eye.z += sim.arena.depth / 2;
    aim.copy(eye).addScaledVector(rig.look, range + 0.6);
    if (aim.y < 0.12) aim.copy(eye).addScaledVector(rig.look, (0.12 - eye.y) / rig.look.y);
    trail.push(time, rig.muzzle, aim, x, z, v.angle);

    /** 1 in the open, nothing within arm's reach of the driver. */
    const open = (px: number, py: number, pz: number, gap = 0.9) =>
      Math.min(1, Math.max(0, Math.hypot(px - eye.x, py - eye.y, pz - eye.z) - gap));
    const bead = (
      px: number,
      py: number,
      pz: number,
      size: number,
      hue: string,
      dx = 0,
      dy = 1,
      dz = 0,
      stretch = 1,
    ) => {
      size *= open(px, py, pz);
      if (size < 0.003) return;
      obj.position.set(px, Math.max(size * 0.5, py), pz);
      way.set(dx, dy, dz).normalize();
      obj.quaternion.setFromUnitVectors(forward, way);
      obj.scale.set(size, size, size * stretch);
      beads.add(obj, hue);
    };
    /** A cloud of dust or smoke; `old` runs from 0 to 1, `seed` tells it from the others. */
    const puff = (
      px: number,
      py: number,
      pz: number,
      size: number,
      hue: string,
      old: number,
      seed: number,
    ) => {
      size *= open(px, py, pz, 1.1) * 1.5;
      if (size < 0.015) return;
      py = Math.max(size * 0.45, py);
      puffs.add(SHAPE.smoke, LAY.face, px, py, pz, size, size * 0.92, hue, 1, smoke(seed, old));
    };
    const front = driverSide(v, input.current) === 'front';

    // The stream: held open by the trigger, running out when it is released.
    const last = now - v.firedTick;
    const on = front && !!jet && (input.current.fire || (last >= 0 && last < 14));
    if (on !== state.firing) {
      state.firing = on;
      if (on) state.opened = time;
      else state.closed = time;
    }
    if (time < Math.max(state.opened, state.closed) - 0.1) state.opened = state.closed = -9;
    if (jet) {
      const pace = kind === 'sprayer' ? 0.36 : 0.34; // seconds from the nozzle to full reach
      const half = vehicleTool(v, ctx).cone;
      const { mesh } = jet,
        u = mesh.material.uniforms;
      from.copy(rig.muzzle);
      way.copy(aim).sub(from);
      const length = way.length() * 1.02,
        spread = Math.min(
          1.5,
          Math.tan(Math.min(half, 0.6)) * length * (kind === 'sprayer' ? 0.42 : 0.4),
        );
      mesh.position.copy(from);
      mesh.quaternion.setFromUnitVectors(forward, way.normalize());
      mesh.scale.set(spread, spread * 0.86, length);
      u.uTime.value = calm ? time * 0.35 : time;
      u.uHead.value = (time - state.opened) / pace + 0.05;
      u.uTail.value = on ? -1 : (time - state.closed) / pace;
      u.uPower.value = calm ? 0.7 : 1;
      mesh.visible = front && state.opened > -9 && (on || u.uTail.value < 1.1);

      const flow = kind === 'sprayer' ? some(150) : some(54),
        life = kind === 'sprayer' ? 0.42 : 0.62;
      for (let i = 0; i < flow; i++) {
        const born = scatter(i * 1.7),
          round = time / life + born,
          t = round - Math.floor(round),
          emitted = time - t * life;
        if (emitted < state.opened || (!on && emitted > state.closed)) continue;
        const at = trail.at(emitted);
        if (at < 0) continue;
        const seed = Math.floor(round) * 13.7 + i;
        const angle = scatter(seed) * Math.PI * 2 + (kind === 'blower' ? t * 7 : 0),
          out =
            Math.sqrt(scatter(seed + 5)) * spread * (kind === 'blower' ? 0.9 : 1.08) * t ** 1.15;
        const [mx, my, mz] = [trail.read(at, 1), trail.read(at, 2), trail.read(at, 3)];
        const [ax, ay, az] = [
          trail.read(at, 4) - mx,
          trail.read(at, 5) - my,
          trail.read(at, 6) - mz,
        ];
        const flat = Math.hypot(ax, az) || 1;
        // Across the stream: level with the ground, and upward.
        const [sx, sz] = [az / flat, -ax / flat];
        const c = Math.cos(angle) * out,
          s = Math.sin(angle) * out * 0.86;
        const px = mx + ax * t + sx * c,
          py = my + ay * t + s - (kind === 'sprayer' ? t * t * 0.32 : 0),
          pz = mz + az * t + sz * c;
        const show = Math.min(1, t * 7, (1 - t) * 5);
        if (kind === 'sprayer') {
          if (py < 0.06) {
            // Drops that reach the ground leave a short crown of spray.
            const r = 0.12 + (1 - show) * 0.12;
            floor.add(SHAPE.ring, LAY.floor, px, 0.07, pz, r, r, light, 0.7 * show, 0.25);
            continue;
          }
          bead(
            px,
            py,
            pz,
            (0.022 + scatter(seed + 9) * 0.034) * (0.6 + t * 0.9) * show,
            i % 5 === 0 ? '#ffffff' : i % 3 ? clear : dark,
            ax + sx * c * 2,
            ay + s * 2 - t * 2.4,
            az + sz * c * 2,
            2.4 - t,
          );
        } else if (i % 3 === 0) {
          // Leaves and paper caught by the wind, tumbling.
          const near = open(px, py, pz) * show * (0.13 + scatter(seed + 2) * 0.08);
          obj.position.set(px, py, pz);
          obj.rotation.set(t * 11 + i, t * 8 + seed, i);
          obj.scale.set(near, near * 1.2, near);
          if (near > 0.004) petals.add(obj, LEAVES[i % LEAVES.length]);
        } else bead(px, py, pz, 0.02 * show, light, ax, ay, az, 7 + t * 5);
      }
      if (kind === 'blower')
        // Rings of pressed air run out along the stream and open as they go.
        for (let i = 0; i < 4; i++) {
          const t = (time * (calm ? 0.8 : 1.9) + i / 4) % 1,
            emitted = time - t * pace;
          if (emitted < state.opened || (!on && emitted > state.closed)) continue;
          const at = trail.at(emitted);
          if (at < 0) continue;
          const point = (field: number) =>
            trail.read(at, field) + (trail.read(at, field + 3) - trail.read(at, field)) * t;
          const r = spread * (0.16 + t * 0.8);
          air.add(
            SHAPE.ring,
            LAY.face,
            point(1),
            point(2),
            point(3),
            r,
            r,
            '#ffffff',
            0.45 * Math.min(1, t * 5) * (1 - t),
            0.14 - t * 0.07,
          );
        }
      if (!calm && on) {
        const beat = 0.8 + 0.2 * Math.sin(time * 40);
        air.add(SHAPE.glow, LAY.face, from.x, from.y, from.z, 0.2 * beat, 0.2 * beat, light, 0.75);
        for (let i = 0; i < some(4); i++) {
          const t = (time * 2.4 + i / 4) % 1;
          if (kind === 'sprayer' && aim.y < 2.4)
            puff(
              aim.x + Math.cos(i * 1.9 + time) * spread * 0.7,
              aim.y + t * 0.25,
              aim.z + Math.sin(i * 1.9 + time) * spread * 0.7,
              0.22 * Math.sin(t * Math.PI),
              '#dcfaf5',
              t,
              i * 5,
            );
        }
      }
    }

    for (let index = sim.attacks.length - 1; index >= 0; index--) {
      const hit = sim.attacks[index];
      if (hit.vehicleId !== v.id || hit.ability) continue;
      const age = (now - hit.tick) / 60;
      if (age < 0 || age > 0.45) continue;
      const at = trail.at(hit.tick / 60);
      const mouth = (axis: number) =>
        at < 0 ? rig.muzzle.getComponent(axis) : trail.read(at, 1 + axis);
      const [mx, my, mz] = [mouth(0), mouth(1), mouth(2)];
      const [ax, az] = [Math.sin(hit.angle), Math.cos(hit.angle)];
      if (kind === 'baler' || kind === 'mixer') {
        const hay = kind === 'baler';
        // Out of the mouth: a smoke ring that opens as it travels, and a burst of the load.
        const t = age / 0.45,
          far = 0.25 + (1 - (1 - t) ** 2) * 1.5;
        for (let i = 0; hay && i < some(11); i++) {
          const a = (i / 11) * Math.PI * 2,
            r = 0.32 + t * 0.75;
          puff(
            mx + ax * far + az * Math.cos(a) * r,
            my + Math.sin(a) * r * 0.75,
            mz + az * far - ax * Math.cos(a) * r,
            0.1 * Math.sin(Math.min(1, 0.22 + t) * Math.PI),
            '#f3dda6',
            t,
            hit.tick + i,
          );
        }
        for (let i = 0; i < some(hay ? 34 : 20); i++) {
          const a = scatter(i + hit.tick) * Math.PI * 2,
            push = 1.6 + scatter(i * 3 + hit.tick) * 3.6,
            r = scatter(i * 7 + hit.tick) * 2.1;
          const [dx, dy, dz] = [
            ax * push + az * Math.cos(a) * r,
            Math.sin(a) * r + 0.9,
            az * push - ax * Math.cos(a) * r,
          ];
          const drop = dy * age - 5 * age * age;
          bead(
            mx + dx * age,
            my + drop,
            mz + dz * age,
            (hay ? 0.014 : 0.03 + scatter(i) * 0.03) * Math.min(1, (1 - t) * 3),
            [clear, light, dark][i % 3],
            dx,
            hay ? Math.sin(age * 14 + i) * 2 : dy - 10 * age,
            dz,
            hay ? 7 : 1.5,
          );
        }
        if (!calm && age < 0.09)
          air.add(
            SHAPE.glow,
            LAY.face,
            mx + ax * 0.2,
            my,
            mz + az * 0.2,
            0.7,
            0.7,
            '#fff6d8',
            0.8 - age * 8,
            0,
            0.6,
          );
      } else if (kind === 'crane' || kind === 'excavator') {
        // A swoosh hangs in the air behind the hook or the bucket.
        const fade = 1 - age / 0.3;
        if (fade > 0 && !calm) {
          const [tx, ty, tz] = hit.to;
          const swing = Math.min(1, age / 0.16);
          for (let i = 0; i < 16; i++) {
            const t = swing * (1 - i / 16) - 0.02,
              across = (0.5 - t) * (kind === 'crane' ? 0.9 : 1.7);
            bead(
              kind === 'crane' ? mx + (tx - mx) * t : tx + az * across,
              kind === 'crane'
                ? my + (ty - my) * t - Math.sin(t * Math.PI) * 0.4
                : ty + 0.55 - t * 0.7,
              kind === 'crane' ? mz + (tz - mz) * t : tz - ax * across,
              0.045 * fade * (1 - i / 16),
              i % 2 ? light : '#ffffff',
              kind === 'crane' ? tx - mx : -az,
              kind === 'crane' ? ty - my : -0.5,
              kind === 'crane' ? tz - mz : ax,
              4,
            );
          }
        }
      }
    }

    let felt = 0;
    for (let index = sim.impacts.length - 1; index >= 0 && felt < 6; index--) {
      const hit = sim.impacts[index];
      if (hit.vehicleId !== v.id) continue;
      const age = (now - hit.tick) / 60;
      if (age < 0 || age >= 0.5) continue;
      const lead = felt++ < 2;
      const [hx, hy, hz] = hit.at,
        [dx, dy, dz] = hit.direction;
      const armor = hit.material === 'armor',
        rubber = hit.material === 'rubber',
        t = age / 0.5;
      const contact = kind === 'harvester' || kind === 'bulldozer';
      const count = armor
        ? 14
        : rubber
          ? hit.popped
            ? contact
              ? 9
              : 6
            : 7
          : hit.radius
            ? 20
            : 9;
      // Off to the sides and down, never across the aiming mark. What the header throws
      // travels along with it.
      asideFrom(eye, rig.look, hx, hy, hz, hit.tick, aside);
      const ride = contact ? age * v.speed : 0,
        [rx, rz] = [Math.sin(v.angle) * ride, Math.cos(v.angle) * ride];
      for (let i = 0; i < some(lead ? count : 3); i++) {
        const a = scatter(i * 1.3 + hit.tick) * Math.PI * 2,
          fast = 1.4 + scatter(i * 2.9 + hit.tick) * (armor ? 4.4 : 2.8),
          up = (scatter(i * 5.3 + hit.tick) - 0.45) * fast;
        const vx = Math.cos(a) * fast * 0.6 + dx * 1.4 + aside.x * 3,
          vz = Math.sin(a) * fast * 0.6 + dz * 1.4 + aside.z * 3,
          vy = up + dy;
        const drag = (1 - Math.exp(-age * 4)) / 4;
        const px = hx + rx + vx * drag,
          py = hy + vy * drag - age * age * (armor ? 5 : 3.4),
          pz = hz + rz + vz * drag;
        const size = Math.min(1, (1 - t) * 2.2);
        if (armor)
          bead(px, py, pz, 0.016 * size, i % 3 ? '#ffb02e' : '#fff6c9', vx, vy - age * 9, vz, 9);
        else if (kind === 'sprayer' || kind === 'mixer')
          bead(
            px,
            py,
            pz,
            (0.03 + scatter(i) * 0.05) * size,
            [clear, light, dark][i % 3],
            vx,
            vy - age * 8,
            vz,
            1.5,
          );
        else
          bead(
            px,
            py,
            pz,
            (0.012 + scatter(i) * 0.008) * size,
            [clear, light, dark][i % 3],
            vx,
            vy - age * 7,
            vz,
            3.4,
          );
      }
      if (armor && !calm && age < 0.16) {
        const r = 0.25 + age * 4;
        air.add(SHAPE.ring, LAY.face, hx, hy, hz, r, r, '#fff3cf', 0.95 - age * 6, 0.2);
        air.add(SHAPE.sparkle, LAY.face, hx, hy, hz, 0.5 - age * 2, 0.5 - age * 2, '#ffffff', 1);
      } else if (rubber && !hit.popped && age < 0.2 && !calm) {
        // The wave that runs over a balloon that holds.
        const r = 0.2 + age * 2.6;
        air.add(SHAPE.ring, LAY.face, hx, hy, hz, r, r, light, 0.75 - age * 3.7, 0.14);
      }
      if (hy < 1.6 && !rubber && !armor) {
        const r = Math.max(0.7, hit.radius);
        for (let i = 0; i < some(8); i++) {
          const a = (i / 8) * Math.PI * 2 + hit.tick,
            out = r * (0.3 + (1 - (1 - t) ** 2) * 0.8);
          puff(
            hx + Math.cos(a) * out,
            0.12 + t * 0.4,
            hz + Math.sin(a) * out,
            0.3 * r * Math.sin((0.2 + t * 0.8) * Math.PI),
            kind === 'mixer' ? '#d9dcd6' : '#e8cf9e',
            t,
            hit.tick + i,
          );
        }
      }
    }

    // A pop: the skin opens along its gores and the pieces whip off to the side and down, so
    // that the way ahead is free again at once. Only a few at a time are drawn in full.
    if (state.full.length && state.full[state.full.length - 1] > now + 2) {
      ranks.clear();
      state.full.length = state.fullFar.length = 0;
    }
    if (ranks.size > 160) ranks.clear();
    for (const e of sim.events) {
      const key = e.id * 1e6 + e.tick;
      if (ranks.has(key)) continue;
      const near = Math.hypot(e.x - eye.x, e.z - eye.z) < NEAR,
        list = near ? state.full : state.fullFar;
      while (list.length && e.tick - list[0] > POP_TIME * 60) list.shift();
      const full = now - e.tick < 24 && list.length < (near ? FULL : FULL_FAR);
      if (full) list.push(e.tick);
      ranks.set(key, full);
    }
    for (let index = sim.events.length - 1; index >= 0; index--) {
      const e = sim.events[index],
        age = (now - e.tick) / 60;
      if (age < 0 || age > 0.8) continue;
      const far = Math.hypot(e.x - eye.x, e.y - eye.y, e.z - eye.z),
        close = far < NEAR,
        life = close ? POP_TIME : 0.7;
      if (age > life) continue;
      const full = ranks.get(e.id * 1e6 + e.tick),
        t = age / life,
        wide = 1 - (1 - t) ** 3;
      // Never larger in the picture than a balloon some way off, whatever the distance.
      const size = Math.min(
        BALLOONS[e.kind].radius * Math.min(1.7, 0.92 + Math.max(0, far - 6) * 0.05),
        far * 0.11,
      );
      asideFrom(eye, rig.look, e.x, e.y, e.z, e.id, aside);
      // What bursts on the header is carried along by it instead of flying into the glass.
      const ride = Math.min(1, Math.max(0, 1.6 - far * 0.2)) * v.speed * age,
        x0 = e.x + Math.sin(v.angle) * ride,
        z0 = e.z + Math.cos(v.angle) * ride;
      const drag = (1 - Math.exp(-age * 6)) / 6,
        fall = age * age * 4.2;
      if (!full) {
        for (let i = 0; i < 2; i++)
          puff(
            x0 + aside.x * (0.15 + i * 0.35 + drag * 4),
            e.y + aside.y * drag * 3 - i * size * 0.3,
            z0 + aside.z * (0.15 + i * 0.35 + drag * 4),
            size * (0.42 - i * 0.12) * Math.sin(Math.min(1, 0.25 + t * 0.8) * Math.PI),
            i ? e.color : '#f6e6cc',
            t * 0.8,
            e.id + i,
          );
        continue;
      }
      const gores = far > 22 ? 5 : some(far < 4 ? 6 : 8);
      for (let i = 0; i < gores && !petals.full; i++) {
        const a = i * 2.399 + e.id,
          tip = 0.75 - ((i + 0.5) / gores) * 1.5,
          flat = Math.sqrt(Math.max(0, 1 - tip * tip));
        const [dx, dy, dz] = [Math.cos(a) * flat, tip, Math.sin(a) * flat];
        const fast = 2 + scatter(e.id + i * 3) * 2.4,
          push = close ? 5 + scatter(e.id + i * 7) * 5 : 1.6;
        const px = x0 + dx * (size * 0.7 + fast * drag) + aside.x * push * drag,
          py = e.y + dy * (size * 0.8 + fast * drag) + aside.y * push * 0.6 * drag - fall,
          pz = z0 + dz * (size * 0.7 + fast * drag) + aside.z * push * drag;
        if (py < 0.03) continue;
        const spin = 1 - Math.exp(-age * 5);
        // At first each piece still lies on the round of the balloon.
        way.set(dx, dy, dz);
        obj.quaternion.setFromUnitVectors(forward, way);
        obj.position.set(px, py, pz);
        obj.rotateZ(i * 1.7 + spin * (scatter(i + e.id) - 0.5) * 9);
        obj.rotateX(spin * (3 + scatter(i * 5 + e.id) * 6));
        const s =
          Math.min(
            size * (0.7 + scatter(i * 11 + e.id) * 0.45),
            Math.hypot(px - eye.x, py - eye.y, pz - eye.z) * 0.058,
          ) *
          open(px, py, pz) *
          Math.min(1, (1 - t) * 2.4);
        // The rubber snaps back: long at the moment of the pop, short right after.
        const snap = 1 + 0.55 * Math.exp(-age * 16);
        obj.scale.set(s * 0.92, s * snap, s);
        if (s > 0.01) petals.add(obj, i % 4 === 3 ? '#ffffff' : e.color);
      }
      // One small star at the instant of the pop, gone before the next balloon arrives. Down in
      // the tool it would cover the tool.
      if (!calm && age < 0.1 && far > 2.4) {
        const beat = Math.sin(Math.min(1, 0.35 + age * 7) * Math.PI),
          turn = e.id * 0.37;
        for (const pass of STAR) {
          const r = size * pass.size * beat;
          air.add(SHAPE.burst, LAY.face, e.x, e.y, e.z, r, r, pass.hue, 1, turn);
        }
      }
      for (let i = 0; i < some(3); i++) {
        const a = i * 2.1 + e.id,
          out = size * (0.3 + wide * 0.7) + (close ? drag * 4 : 0);
        puff(
          x0 + aside.x * out + Math.cos(a) * size * 0.4,
          e.y + aside.y * out + Math.sin(a) * size * 0.35,
          z0 + aside.z * out + Math.sin(a) * size * 0.4,
          size * 0.24 * Math.sin((0.3 + t * 0.7) * Math.PI),
          '#f6e6cc',
          t * 0.9,
          e.id + i * 3,
        );
      }
      if (!calm)
        for (let i = 0; i < some(8); i++) {
          const a = i * 2.399 + e.id * 2,
            up = scatter(e.id * 2 + i) * 1.5 - 1,
            fast = 2.4 + scatter(i + e.id) * 3;
          const [vx, vy, vz] = [
            Math.cos(a) * fast * 0.6 + aside.x * 5,
            up * fast,
            Math.sin(a) * fast * 0.6 + aside.z * 5,
          ];
          bead(
            x0 + vx * drag,
            e.y + vy * drag - fall,
            z0 + vz * drag,
            0.026 * Math.min(1, (1 - t) * 3),
            i % 3 ? '#ffe27a' : e.color,
            vx,
            vy - age * 9,
            vz,
            2.6,
          );
        }
      if (!calm && far < 26)
        for (let i = 0; i < (e.kind === 'carrier' ? 3 : 1); i++) {
          const out = 0.25 + drag * (6 + i * 2.5);
          const [px, py, pz] = [
            x0 + aside.x * out,
            Math.max(0.2, e.y + age * 2.6 - age * age * 9),
            z0 + aside.z * out,
          ];
          obj.position.set(px, py, pz);
          obj.rotation.set(0.3, age * 12 + i, 0.2);
          obj.scale.setScalar(
            Math.min(0.13, far * 0.03) * open(px, py, pz) * Math.min(1, age * 12, (1 - t) * 4),
          );
          coins.add(obj);
        }
    }

    // Ground rushing by: dust thrown clear of the wheels and grit that draws out with speed.
    const pace = Math.abs(v.speed);
    if (!calm && pace > 1.2) {
      const bold = Math.min(1, (pace - 1.2) / 5),
        turn = Math.min(1, Math.abs(v.yawRate) * 0.6);
      const beat = 13;
      for (let n = 0; n < some(14); n++) {
        const count = Math.floor(time * beat) - n,
          born = count / beat,
          age = time - born;
        const at = trail.at(born);
        if (at < 0 || age > 0.95) continue;
        const angle = trail.read(at, 9),
          side = count % 2 ? 1 : -1,
          t = age / 0.95;
        const lat = side * (1.75 + t * (1.1 + scatter(count) * 0.7)),
          lon = v.speed > 0 ? 2.5 : -2;
        puff(
          trail.read(at, 7) + Math.sin(angle) * lon + Math.cos(angle) * lat,
          0.1 + t * (0.35 + scatter(count + 3) * 0.3),
          trail.read(at, 8) + Math.cos(angle) * lon - Math.sin(angle) * lat,
          (0.16 + scatter(count + 7) * 0.14 + t * 0.16) *
            Math.sin(Math.min(1, 0.12 + t) * Math.PI) *
            (bold * 0.8 + turn * 0.5),
          sim.arena.kind === 'barn' ? '#e6c98f' : '#ddd4c2',
          t,
          count,
        );
      }
      const cell = 15,
        length = Math.min(0.34, pace * 0.03);
      for (let i = 0; i < some(70); i++) {
        const wrap = (home: number, centre: number) =>
          home + Math.round((centre - home) / cell) * cell;
        const px = wrap(scatter(i * 3.1) * cell, x + Math.sin(v.angle) * 4),
          pz = wrap(scatter(i * 7.7 + 1) * cell, z + Math.cos(v.angle) * 4);
        const away = Math.hypot(px - x - Math.sin(v.angle) * 4, pz - z - Math.cos(v.angle) * 4);
        const show = bold * Math.min(1, Math.max(0, (cell / 2 - away) * 0.7));
        if (px < 0.4 || pz < 0.4 || px > sim.arena.width - 0.4 || pz > sim.arena.depth - 0.4)
          continue;
        bead(
          px,
          0.035,
          pz,
          (0.011 + scatter(i) * 0.011) * show,
          i % 3 ? '#fff4d8' : '#a3937a',
          Math.sin(v.angle),
          0,
          Math.cos(v.angle),
          2 + length * 40,
        );
      }
    }
    for (const batch of Object.values(batches)) batch.commit();
  });
  return (
    <>
      <primitive object={batches.floor.mesh} />
      <primitive object={batches.air.mesh} />
      <primitive object={batches.beads.mesh} />
      <primitive object={batches.petals.mesh} />
      <primitive object={batches.puffs.mesh} />
      <primitive object={batches.coins.mesh} />
      {jet && <primitive object={jet.mesh} />}
    </>
  );
}
