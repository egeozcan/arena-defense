import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Object3D,
  Vector3,
  SRGBColorSpace,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALLOONS } from '../sim/data';
import { vehicleStats, vehicleTool } from '../sim/capabilities';
import { sample } from '../sim/projectiles';
import type { ImpactEvent, PopEvent } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { LANDING, SCRAP_TICKS, STAIN_TICKS, TREAD_TICKS } from '../ui/traces';
import { drawStreams } from './streams';
import { clearOfVehicles, CRUMBS, LEAD, PopRanks, SUPPORT, underBalloons } from './crowd';
import { useCalm, useQuality } from './motion';
import { jet, LAY, rgb, SHAPE, smoke, SpriteBatch } from './sprites';
import { merge, paint, PropBatch } from './toon-props';
import { flashes } from './toy-kit';

const forward = new Vector3(0, 0, 1);
const DROPS = 900;
const debrisColor = {
  baler: '#ffcf4d',
  mixer: '#c3ccc4',
  sprayer: '#56f4dc',
  blower: '#baf6ff',
  harvester: '#ffe08a',
  excavator: '#c9975a',
  crane: '#a9dcec',
  bulldozer: '#dca15b',
};
const GOLD = '#ffc53d';
// What a pop shows by its rank: size of its star, strokes of light, scraps and their life.
// In the cab every pop leads; from above scraps are few, small and soon gone.
const SPEND = [
  { star: 1.75, sparks: 9, scraps: 9, life: 0.72 },
  { star: 0.78, sparks: 3, scraps: 4, life: 0.42 },
  { star: 0.46, sparks: 0, scraps: 1, life: 0.28 },
];
const CLOSE = { star: 1, sparks: 7, scraps: 12, life: 0.95 };
/** Scraps in the air round one gate, at most. */
const SCRAPS = 24;
const popKey = (e: PopEvent) => e.id * 1e6 + e.tick;
const readPop = (e: PopEvent) => ({
  x: e.x,
  z: e.z,
  grand: e.kind === 'carrier',
});
const hitKey = (hit: ImpactEvent) =>
  hit.tick * 4096 + ((Math.floor(hit.at[0] * 53) ^ Math.floor(hit.at[2] * 97)) & 4095);
const readHit = (hit: ImpactEvent) => ({
  x: hit.at[0],
  z: hit.at[2],
  grand: false,
});

/**
 * A torn scrap of rubber: rounded where the balloon was whole, ragged along the tear, and rolled up
 * to one side as rubber does when nothing holds it any more.
 */
function shredGeometry() {
  const rim: [number, number][] = [
    [-1, -0.1],
    [-0.82, 0.42],
    [-0.36, 0.74],
    [0.22, 0.7],
    [0.72, 0.4],
    [1.22, 0.06],
    [0.62, -0.02],
    [0.44, -0.44],
    [0.12, -0.2],
    [-0.2, -0.62],
    [-0.46, -0.26],
  ];
  const at: number[] = [],
    edge: number[] = [];
  const behind = ([x, y, z]: number[]) => [x * 0.94, y * 0.94, z - 0.2];
  const point = ([x, y]: [number, number], scale: number) => [
    x * scale,
    y * scale,
    -(x * x * 0.42 + y * y * 0.8) * scale * scale,
  ];
  rim.forEach((from, i) => {
    const to = rim[(i + 1) % rim.length],
      [a, b] = [point(from, 0.5), point(to, 0.5)],
      [c, d] = [point(from, 1), point(to, 1)];
    // Turned the other way round than the clock, so that the face is the outside.
    at.push(0, 0, 0, ...b, ...a, ...a, ...d, ...c, ...a, ...b, ...d);
    // The rubber is thick, and paler where it has torn.
    edge.push(...c, ...d, ...behind(d), ...c, ...behind(d), ...behind(c));
  });
  const sheet = (corners: number[]) => {
    const part = new BufferGeometry();
    part.setAttribute('position', new Float32BufferAttribute(corners, 3));
    const smooth = mergeVertices(part);
    smooth.computeVertexNormals();
    return smooth;
  };
  const back = [];
  for (let i = 0; i < at.length; i += 9)
    for (const k of [0, 6, 3]) back.push(...behind(at.slice(i + k, i + k + 3)));
  return merge([
    paint(sheet(at), '#ffffff'),
    paint(sheet(back), '#c9c3d6'),
    paint(sheet(edge), '#fff6f0'),
  ]);
}
/** A coin on edge: face, milled rim and a raised star-sized boss. */
function coinGeometry() {
  return merge([
    paint(new CylinderGeometry(1, 1, 0.24, 12).rotateX(Math.PI / 2), '#ffc53d'),
    paint(new CylinderGeometry(0.68, 0.68, 0.3, 10).rotateX(Math.PI / 2), '#fff0a6'),
  ]);
}
/** The paint inside a balloon has its colour, only deeper: on a pale floor it has to have body. */
const powders = new Map<string, string>();
function powder(hue: string) {
  let deep = powders.get(hue);
  if (!deep) {
    const { h, s, l } = new Color(hue).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
    // Pale yellow is lemon in the light and mud in the shade; amber stays paint in both.
    // Red must never pass for anything but paint, so it leans to cherry.
    const red = h > 0.96 || h < 0.025,
      warm = red ? 0.945 : h > 0.11 && h < 0.18 ? h - 0.022 : h;
    deep = `#${new Color().setHSL(warm, Math.min(1, s * 1.05), red ? 0.6 : Math.min(l, 0.54), SRGBColorSpace).getHexString()}`;
    powders.set(hue, deep);
  }
  return deep;
}
// Repeatable scatter, so an effect looks the same on every frame it is drawn.
function scatter(seed: number) {
  const s = Math.sin(seed * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

export function CombatEffects({ sim, overview = true }: { sim: SimView; overview?: boolean }) {
  const drops = useRef<InstancedMesh>(null);
  const calm = useCalm();
  // Low quality keeps every kind of effect and draws about a third of each.
  const thin = useQuality() === 'low' ? 0.34 : 1;
  const batches = useMemo(
    () => ({
      treads: new SpriteBatch(900, 1),
      floor: new SpriteBatch(500, 2),
      air: new SpriteBatch(1400, 5),
      flecks: new PropBatch(paint(new BoxGeometry(), '#ffffff'), 1200),
      shreds: new PropBatch(shredGeometry(), 1000, { twoSided: true, shine: 0.8 }),
      settled: new PropBatch(shredGeometry(), 300, { twoSided: true, shine: 0.3 }),
      puffs: new SpriteBatch(720, 3),
      coins: new PropBatch(coinGeometry(), 90, { shine: 1 }),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const batch of Object.values(batches)) batch.dispose();
    },
    [batches],
  );
  // From above, what pops throw about stays off the vehicles and under what is still alive.
  useLayoutEffect(() => {
    if (!overview) return;
    const restore = [clearOfVehicles(batches.air.mesh), clearOfVehicles(drops.current!)];
    for (const { mesh } of [
      batches.shreds,
      batches.settled,
      batches.puffs,
      batches.coins,
      batches.flecks,
    ])
      restore.push(underBalloons(mesh));
    // These meshes live across seat changes. Put depth and stencil state back for the driver.
    return () => {
      for (const reset of restore) reset();
    };
  }, [batches, overview]);
  const ranks = useMemo(
    () => ({
      pops: new PopRanks(16, 2.8, 11, { cap: SCRAPS, spend: SPEND }),
      hits: new PopRanks(12, 2.2, 8),
    }),
    [sim],
  );
  const obj = useMemo(() => new Object3D(), []),
    color = useMemo(() => new Color(), []),
    offset = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    if (!drops.current) return;
    const { treads, settled, floor, air, flecks, shreds, puffs, coins } = batches;
    for (const batch of Object.values(batches)) batch.begin();
    let d = 0;
    const now = sim.effectTick;
    const rushing = sim.rhythm.active(sim.tick);
    if (overview) {
      ranks.pops.update(sim.events, now, popKey, readPop);
      ranks.hits.update(sim.impacts, now, hitKey, readHit);
    }
    // From above, effects are drawn bolder to match the enlarged balloons.
    const bold = overview ? 1.3 : 0.9;
    // In the cockpit the same scraps fly past the driver's face, so they are drawn
    // small; far away they keep enough size to be seen.
    const some = (count: number) => (count ? Math.max(1, Math.round(count * thin)) : 0);
    const eyeX = camera.position.x + sim.arena.width / 2,
      eyeY = camera.position.y,
      eyeZ = camera.position.z + sim.arena.depth / 2;
    const small = (x: number, y: number, z: number) =>
      overview
        ? 1
        : 0.26 +
          0.5 * Math.min(1, Math.max(0, Math.hypot(x - eyeX, y - eyeY, z - eyeZ) / 24 - 0.25));
    /** 1 in the open, fading to nothing for what comes within two metres of the driver. */
    const clear = (x: number, y: number, z: number) =>
      overview ? 1 : Math.min(1, Math.max(0, Math.hypot(x - eyeX, y - eyeY, z - eyeZ) * 0.8 - 0.9));
    const sprite = (
      batch: SpriteBatch,
      shape: number,
      lay: number,
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      hue: string,
      alpha: number,
      param = 0,
      additive = 0,
      angle = 0,
    ) =>
      batch.add(
        shape,
        lay,
        x,
        y,
        z,
        width,
        height,
        hue,
        alpha * clear(x, y, z),
        param,
        additive,
        angle,
      );

    /**
     * A cloud of dust or smoke; `old` runs from 0 to 1, `seed` tells it from the others. With
     * `fire` it starts as a ball of flame and burns out.
     */
    const puff = (
      x: number,
      y: number,
      z: number,
      size: number,
      hue: string,
      old: number,
      seed: number,
      fire = false,
    ) => {
      size *= clear(x, y, z) * (overview ? 1.35 : 0.75);
      if (size <= 0.03) return;
      y = Math.max(size * 0.5, y);
      const shape = fire ? SHAPE.blast : SHAPE.smoke;
      puffs.add(shape, LAY.face, x, y, z, size, size * 0.94, hue, 1, smoke(seed, old));
    };
    /** What flashes above the floor lights it up: `t` runs from 0 to 1 as it dies away. */
    const lightFloor = (x: number, z: number, r: number, hue: string, t: number, much = 1) => {
      sprite(floor, SHAPE.glow, LAY.floor, x, 0.11, z, r, r, hue, 0.66 * (1 - t) * much, 0, 0.6);
      r *= 0.55;
      sprite(
        floor,
        SHAPE.glow,
        LAY.floor,
        x,
        0.115,
        z,
        r,
        r,
        '#ffe9b8',
        0.28 * (1 - t) ** 2 * much,
        0,
        0.8,
      );
    };
    // The local Z axis is the long axis for both a water jet and a straw sliver.
    const particle = (
      x: number,
      y: number,
      z: number,
      dx: number,
      dy: number,
      dz: number,
      width: number,
      length: number,
      hue: string,
      solid = false,
    ) => {
      const near = clear(x, y, z) * (overview ? 1 : 0.3);
      if (width <= 0 || near <= 0.01 || (!solid && d >= DROPS)) return;
      width *= near;
      length *= near * (overview ? 1 : 1.5);
      obj.position.set(x, Math.max(0.055, y), z);
      offset.set(dx, dy, dz).normalize();
      obj.quaternion.setFromUnitVectors(forward, offset);
      obj.scale.set(width * bold, width * bold, length * bold);
      if (solid) flecks.add(obj, hue);
      else {
        obj.updateMatrix();
        drops.current!.setMatrixAt(d, obj.matrix);
        drops.current!.setColorAt(d++, color.set(hue));
      }
    };

    // A crowd popping at once shares one amount of light, or it would wash out to white.
    let fresh = 0;
    for (const e of sim.events) if (now - e.tick < 20) fresh++;
    const share = Math.min(1, 7 / Math.max(1, fresh));
    const crowded = overview && fresh > 5;

    let nth = 0;
    const sparse: typeof particle = (...drop) => {
      if (nth++ % 3 === 0) particle(...drop);
    };

    // What the round has left on the floor: tracks first, then the scraps on top of them.
    const mud = sim.arena.kind === 'barn' ? (overview ? '#5b3a20' : '#7a4a1e') : '#3f3a40';
    for (const t of sim.traces?.treads ?? []) {
      const alpha = 0.3 * Math.min(1, (TREAD_TICKS - (now - t.tick)) / 300);
      const [ox, oz] = [(Math.cos(t.heading) * t.gauge) / 2, (-Math.sin(t.heading) * t.gauge) / 2];
      for (const side of [-1, 1])
        treads.add(
          SHAPE.tread,
          LAY.floor,
          t.x + ox * side,
          0.082,
          t.z + oz * side,
          t.width / 2,
          t.half,
          mud,
          alpha,
          overview ? 1 : 4,
          0,
          t.heading,
        );
    }
    for (const s of sim.traces?.stains ?? []) {
      const age = now - s.tick;
      if (age < 4) continue;
      const wide = 0.9 * s.size * bold * (1 - 0.35 * Math.exp(-age / 6));
      treads.add(
        SHAPE.powder,
        LAY.floor,
        s.x,
        0.086,
        s.z,
        wide,
        wide,
        powder(s.color),
        0.96 * Math.min(1, age / 6, (STAIN_TICKS - age) / 160),
        smoke(s.x * 31 + s.z * 17, (age / STAIN_TICKS - 0.45) / 0.5),
      );
    }
    const scraps = sim.traces?.scraps ?? [];
    // Some fly to where nobody looks. What stays is large enough not to pass for straw.
    for (let i = 0; i < scraps.length; i += thin < 1 ? 4 : 3) {
      const s = scraps[i],
        age = now - s.tick - LANDING;
      if (age < 0) continue;
      const size =
        s.size * 1.35 * bold * Math.min(1, age / 6, Math.max(0, SCRAP_TICKS - LANDING - age) / 90);
      if (size <= 0.01) continue;
      obj.position.set(s.x, 0.1 + size * 0.2, s.z);
      obj.rotation.set(-Math.PI / 2 + 0.16 * Math.sin(s.turn * 5), 0.2 * Math.cos(s.turn), s.turn);
      obj.scale.set(size, size, size * 0.8);
      settled.add(obj, s.color, 0.12);
    }

    for (const shot of sim.shots) {
      if (shot.kind !== 'baler') continue;
      for (let i = 0; i < some(7); i++) {
        const t = (sim.flightTick - shot.tick - i * 0.68) / shot.ticks;
        if (t <= 0 || t > 1) continue;
        const [x, y, z] = sample(shot, t);
        const angle = shot.tick + i * 2.4 + t * 8;
        const dx = Math.sin(angle),
          dz = Math.cos(angle);
        particle(
          x + dx * shot.radius,
          y + dz * 0.27 - i * i * 0.012,
          z + dz * shot.radius,
          dx,
          0.5,
          dz,
          0.06 - i * 0.005,
          0.26,
          '#ffdb76',
          true,
        );
      }
    }

    for (let index = sim.attacks.length - 1; index >= 0; index--) {
      const hit = sim.attacks[index];
      const age = (now - hit.tick) / 60;
      if (age < 0 || age > 0.4) continue;
      const [x, y, z] = hit.from;
      const fade = 1 - age / 0.4;
      if (hit.kind === 'sprayer' || hit.kind === 'blower') {
        const vehicle = sim.vehicles.find((v) => v.id === hit.vehicleId);
        const ctx = { ...sim.run, tick: sim.tick };
        if (vehicle) drawStreams(hit, vehicle, sim.winds, age, thin < 1 ? sparse : particle, ctx);
        const cone = vehicle ? vehicleTool(vehicle, ctx).cone : Math.PI;
        if (vehicle && overview && !hit.ability && cone < 1.4) {
          // Over the floor and under the balloons it lies as one broad fan.
          const water = hit.kind === 'sprayer',
            range = vehicleStats(vehicle, ctx).range,
            [cx, cz] = hit.center;
          sprite(
            floor,
            water ? SHAPE.spray : SHAPE.gust,
            LAY.floor,
            cx + (Math.sin(hit.angle) * range) / 2,
            0.5,
            cz + (Math.cos(hit.angle) * range) / 2,
            Math.sin(cone) * range,
            range / 2,
            water ? (vehicleTool(vehicle, ctx).acid ? '#b6f04a' : '#4fd8f2') : '#e6fdff',
            Math.min(1, fade * 1.8),
            jet(cone, age / 0.4),
            0,
            hit.angle,
          );
        }
        if (!calm)
          sprite(
            air,
            SHAPE.glow,
            LAY.face,
            x,
            y,
            z,
            bold * 0.9,
            bold * 0.9,
            '#e8fffb',
            fade * 0.4,
            0,
            1,
          );
        continue;
      }
      if (hit.kind === 'mixer' && hit.ability) {
        for (let i = 0; i < some(14); i++) {
          const a = i * 2.4,
            r = (0.2 + age * 7) * (0.8 + (i % 3) * 0.1);
          particle(
            x + Math.cos(a) * r,
            hit.to[1] + (i % 4) * 0.62 - age * 2,
            z + Math.sin(a) * r,
            0,
            1,
            0,
            0.17 * fade,
            0.3 * fade,
            '#c7caba',
            true,
          );
        }
        continue;
      }
      if (hit.kind === 'baler' || hit.kind === 'mixer') {
        const hay = hit.kind === 'baler';
        // Muzzle: a flash, a puff and a spray of the load.
        if (!calm && age < 0.1)
          sprite(
            air,
            SHAPE.burst,
            LAY.face,
            x,
            y,
            z,
            bold * (0.6 + age * 6),
            bold * (0.6 + age * 6),
            '#ff9a30',
            1 - age * 6,
            hit.tick * 0.37,
          );
        for (let i = 0; i < some(3); i++)
          puff(
            x + Math.sin(hit.angle) * (0.3 + age * (2 + i)) + (i - 1) * 0.22,
            y + age * 0.8,
            z + Math.cos(hit.angle) * (0.3 + age * (2 + i)),
            bold * 0.34 * Math.sin(Math.min(1, age / 0.36) * Math.PI) * (1 - i * 0.18),
            hay ? '#f3dca0' : '#dfe2da',
            age / 0.4,
            hit.tick + i * 7,
          );
        for (let i = 0; i < some(10); i++) {
          const a = hit.angle + Math.sin(i * 2.4 + hit.tick) * 1.25;
          const speed = 1.3 + (i % 4);
          const dx = Math.sin(a) * speed,
            dz = Math.cos(a) * speed,
            dy = Math.cos(i * 3.4) * 1.9;
          particle(
            x + dx * age,
            y + dy * age - 6 * age * age,
            z + dz * age,
            dx,
            dy - 12 * age,
            dz,
            (hay ? 0.065 : 0.13) * fade,
            (hay ? 0.36 : 0.18) * fade,
            hay ? '#ffda75' : '#d6d6c9',
            true,
          );
        }
        continue;
      }
      // Blades, reels, buckets and hooks sweep a pale crescent over their reach.
      const vehicle = sim.vehicles.find((v) => v.id === hit.vehicleId);
      if (!vehicle || age > 0.26) continue;
      const sweep = Math.min(1, age / 0.15);
      const reach =
        hit.kind === 'crane' || hit.kind === 'excavator'
          ? 1.7
          : vehicleStats(vehicle, { ...sim.run, tick: sim.tick }).range + 0.5;
      const contact = hit.kind === 'crane' || hit.kind === 'excavator';
      sprite(
        // From above the sweep passes under the balloons it has not reached.
        overview ? floor : air,
        SHAPE.slash,
        LAY.floor,
        contact ? hit.to[0] - Math.sin(hit.angle) : hit.center[0],
        contact ? Math.max(0.4, hit.to[1]) : 0.75,
        contact ? hit.to[2] - Math.cos(hit.angle) : hit.center[1],
        reach,
        reach,
        rushing ? '#fff0b0' : '#ffffff',
        (calm || crowded ? 0.35 : 0.72) * (1 - age / 0.26),
        calm ? 1 : sweep,
        0.35,
        hit.angle,
      );
    }

    for (let index = sim.impacts.length - 1; index >= 0; index--) {
      const hit = sim.impacts[index];
      const age = (now - hit.tick) / 60;
      if (age < 0 || age >= 0.48) continue;
      const [x, y, z] = hit.at;
      const [dx, dy, dz] = hit.direction;
      const fade = 1 - age / 0.48;
      const rank = overview ? ranks.hits.level(hitKey(hit)) : LEAD;
      if (rank === CRUMBS && age > 0.2) continue;
      const armor = hit.material === 'armor';
      const endpoint = !armor && hit.material !== 'rubber';
      const wet = hit.kind === 'mixer' || hit.kind === 'sprayer';
      const heavy = hit.kind === 'bulldozer' || hit.kind === 'excavator';
      const hue = armor ? '#ffe9a6' : debrisColor[hit.kind];
      const crumble = hit.material === 'crumble';
      const full = crumble ? 7 : endpoint ? (hit.radius ? 22 : 12) : hit.popped ? 4 : 8;
      const count =
        rank === LEAD ? full / (crowded ? 2 : 1) : rank === SUPPORT ? full / 3 : crowded ? 0 : 1;
      const power = crumble ? 0.42 : endpoint ? Math.max(1, hit.radius) : heavy ? 1.25 : 0.95;
      const direction = endpoint && hit.material !== 'range' && !crumble ? -1 : 1;
      for (let i = 0; i < some(calm ? Math.ceil(count / 2) : count); i++) {
        const a = i * 2.4 + hit.tick * 0.35 + hit.vehicleId;
        const speed = (2.3 + (i % 4)) * power;
        const vx = (Math.sin(a) + dx * direction * 0.65) * speed;
        const vz = (Math.cos(a) + dz * direction * 0.65) * speed;
        const vy = (0.55 + 0.75 * Math.cos(i * 4.1) + dy * direction * 0.4) * speed;
        const t = age * (1 - age * 0.75);
        const width = (armor ? 0.07 : wet ? 0.13 : 0.075) * fade;
        particle(
          x + vx * t,
          y + vy * t - age * age * 7,
          z + vz * t,
          vx,
          vy - age * 14,
          vz,
          width,
          (wet ? 0.21 : armor ? 0.5 : 0.36) * fade,
          i % 4 === 0 ? (armor ? '#ff9a2e' : '#fff3cd') : hue,
          (armor || !wet || crumble) && !armor,
        );
      }
      if (!calm && !crumble && hit.material !== 'range' && hit.material !== 'spent') {
        if (rank !== CRUMBS && age < 0.2 && y < 3)
          lightFloor(x, z, 1.7 * power, '#ffd890', age / 0.2);
        // Contact star. A pop brings its own, larger one.
        if (!hit.popped && age < 0.13 && rank !== CRUMBS) {
          const size = bold * (armor ? 1 : 0.8) * power * (0.55 + age * 4.5);
          sprite(
            air,
            SHAPE.burst,
            LAY.face,
            x,
            y,
            z,
            size,
            size,
            armor ? '#ffb52e' : '#ff8f2a',
            1 - age * 5,
            hit.tick * 0.61,
          );
        }
        if (armor && age < 0.24 && rank === LEAD) {
          const size = bold * (0.5 + age * 5);
          sprite(air, SHAPE.ring, LAY.face, x, y, z, size, size, '#eaf4ff', 0.9 - age * 3.6, 0.13);
        }
      }
      if (rank === LEAD && (heavy || (endpoint && !crumble && hit.radius > 0)) && y < 2) {
        const spread = calm || thin < 1 ? 3 : 6;
        for (let i = 0; i < spread; i++) {
          const a = (i / spread) * Math.PI * 2 + hit.tick;
          const r = (0.35 + (1 - (1 - age / 0.48) ** 2) * 1.25) * power;
          puff(
            x + Math.sin(a) * r,
            0.16 + age * 0.9,
            z + Math.cos(a) * r,
            bold *
              (0.28 + scatter(i + hit.tick) * 0.2) *
              Math.sin((0.25 + (age / 0.48) * 0.75) * Math.PI) *
              power,
            hit.kind === 'mixer' ? '#d9dcd2' : '#e8cf9e',
            age / 0.48,
            hit.tick + i * 5,
          );
        }
        const wave = (0.6 + age * 6) * power;
        sprite(
          floor,
          SHAPE.wave,
          LAY.floor,
          x,
          0.1,
          z,
          wave,
          wave,
          '#f3cf8e',
          // From the ground its arcs lie so flat that they would look like slivers of glass.
          fade * (overview ? 0.85 : 0.2),
          1 - fade,
          0.25,
        );
      }
    }

    // The vehicles catch the light of the last few blasts.
    let lamps = 0;
    const { uFlashAt, uFlashHue } = flashes;
    for (const flash of uFlashAt.value) flash.w = 0;

    for (let index = sim.events.length - 1; index >= 0; index--) {
      const e = sim.events[index];
      const age = (now - e.tick) / 60;
      if (age < 0) continue;
      const power =
        (e.kind === 'carrier'
          ? 1.75
          : e.kind === 'armored'
            ? 1.45
            : e.kind === 'layered'
              ? 1.15
              : 1) * (e.tick >= sim.rhythm.rushStarted && e.tick < sim.rhythm.rushUntil ? 1.12 : 1);
      const rank = overview ? ranks.pops.level(popKey(e)) : LEAD,
        lead = rank === LEAD,
        spend = overview ? SPEND[rank] : CLOSE;
      const size = bold * (crowded ? 1.25 : power) * small(e.x, e.y, e.z) * spend.star;
      if (!calm && rank !== CRUMBS && age < 0.3 && e.y < 5)
        lightFloor(e.x, e.z, size * 2.1, e.color, age / 0.3, share * (crowded ? 0.5 : 0.8));
      if (!calm && lead && age < 0.34 && lamps < uFlashAt.value.length) {
        const far = 1 - age / 0.34;
        uFlashAt.value[lamps].set(
          e.x - sim.arena.width / 2,
          e.y,
          e.z - sim.arena.depth / 2,
          1.5 * far * (0.5 + 0.5 * share),
        );
        uFlashHue.value[lamps++]
          .setRGB(...rgb(e.color))
          .lerp(color.setRGB(1, 0.72, 0.3), far * 0.6);
      }
      // One bright beat: a star in the balloon's colour around a white heart.
      if (!calm && age < 0.1) {
        const t = age / 0.1,
          star = size * (0.7 + t * 0.6) * (0.72 + 0.28 * share),
          turn = e.id * 0.37;
        if (lead)
          sprite(
            air,
            SHAPE.glow,
            LAY.face,
            e.x,
            e.y,
            e.z,
            size * 1.6,
            size * 1.6,
            e.color,
            0.3 * (1 - t) * share,
            0,
            0.8,
          );
        sprite(air, SHAPE.burst, LAY.face, e.x, e.y, e.z, star, star, e.color, 1 - t ** 4, turn);
      }
      if (age < 0.36 && (crowded ? lead : rank !== CRUMBS)) {
        const t = age / 0.36,
          open = 1 - (1 - t) ** 3;
        const ring = size * (0.45 + open * 0.85);
        // The front of the blast runs ahead of the cloud. Without the cloud, or far from it, this
        // ring has to tell that something popped here.
        if (lead && !calm)
          sprite(
            air,
            SHAPE.wave,
            LAY.face,
            e.x,
            e.y,
            e.z,
            ring * 1.2,
            ring * 1.2,
            powder(e.color),
            0.62 * Math.min(1, (1 - t) * 1.4) * Math.sqrt(share),
            t,
            0.12,
          );
        else
          sprite(
            air,
            SHAPE.wave,
            LAY.face,
            e.x,
            e.y,
            e.z,
            ring,
            ring,
            e.color,
            0.55 * Math.min(1, (1 - t) * 2) * Math.sqrt(share),
            t,
            0.08,
          );
        if (e.y < 2.4 && !calm && lead)
          sprite(
            floor,
            SHAPE.wave,
            LAY.floor,
            e.x,
            0.1,
            e.z,
            ring * 1.15,
            ring * 1.15,
            '#fff0cf',
            (overview ? 0.5 : 0.16) * (1 - t) * share,
            t,
          );
      }
      if (!calm && age < 0.62 && lead)
        for (let i = 0; i < some(share < 0.6 || crowded ? 1 : 3); i++) {
          const angle = e.id * 1.7 + i * 2.2,
            r = size * (0.75 + scatter(e.id + i * 7) * 0.75);
          const t = (age - i * 0.05) / 0.5;
          if (t <= 0 || t >= 1) continue;
          const twinkle = size * (0.34 + scatter(e.id * 3 + i) * 0.26) * Math.sin(t * Math.PI);
          sprite(
            air,
            SHAPE.sparkle,
            LAY.face,
            e.x + Math.cos(angle) * r * (0.6 + t * 0.6),
            e.y + Math.sin(angle) * r + t * 0.7,
            e.z - Math.cos(angle) * r * (0.6 + t * 0.6),
            twinkle,
            twinkle,
            i ? '#fff2a8' : '#ffffff',
            1,
            0,
            0,
            t * 0.9,
          );
        }
      // Flash, then rubber, and last the powder from inside: a ball of fire that burns out into
      // one coloured cloud, with lumps of the same thrown off it all round.
      // The ball is one, and drawn last, so that the eye has a middle to rest on.
      if (!calm && age > 0.025 && age < 0.8 && rank !== CRUMBS)
        for (let i = lead ? some(5) : 0; i >= 0; i--) {
          const angle = e.id + i * 2.4,
            t = (age - 0.025 - (i ? 0.03 : 0)) / (0.6 + (i ? scatter(e.id + i * 3) * 0.17 : 0.1)),
            open = 1 - (1 - t) ** 4,
            r = i ? size * (0.42 + open * 0.72) : 0;
          if (t <= 0 || t >= 1) continue;
          puff(
            e.x + Math.cos(angle) * r,
            e.y + Math.sin(i * 2.1 + e.id) * r * 0.5 + t * 0.9,
            e.z + Math.sin(angle) * r,
            size * (i ? 0.17 + scatter(e.id + i) * 0.16 : 0.84) * (0.5 + open * 0.55),
            powder(e.color),
            t,
            e.id + i * 11,
            true,
          );
        }
      // The blast sweeps the floor, and dust rolls away from it in a ring.
      if (!calm && lead && e.y < 2.6 && age > 0.04 && age < 0.66) {
        const t = (age - 0.04) / 0.62,
          open = 1 - (1 - t) ** 3,
          billows = some(crowded ? 5 : 9);
        for (let i = 0; i < billows; i++) {
          const angle = (i / billows) * Math.PI * 2 + e.id,
            r = size * (0.55 + open * (0.95 + scatter(e.id + i * 5) * 0.35));
          puff(
            e.x + Math.cos(angle) * r,
            0.12 + t * 0.3,
            e.z + Math.sin(angle) * r,
            size * (0.17 + scatter(e.id * 2 + i) * 0.1) * Math.sin((0.2 + t * 0.8) * Math.PI),
            sim.arena.kind === 'barn' ? '#d3a866' : '#c2b094',
            t,
            e.id + i * 7,
          );
        }
      }
      if (!calm && age < 0.3 && spend.sparks) {
        // Sparks: short bright strokes thrown clear of the ring.
        const t = age / 0.3,
          strokes = some(share < 0.6 && !overview ? 3 : spend.sparks);
        for (let i = 0; i < strokes; i++) {
          const angle = i * 2.399 + e.id,
            climb = scatter(e.id * 2.3 + i) * 1.6 - 0.5,
            r = size * (0.7 + (1 - (1 - t) ** 2) * (1.1 + scatter(e.id + i) * 0.8));
          const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
          particle(
            e.x + dx * r,
            e.y + climb * r * 0.8,
            e.z + dz * r,
            dx,
            climb * 0.8,
            dz,
            0.05 * power * (1 - t),
            0.42 * power * Math.sin((0.2 + t * 0.8) * Math.PI),
            i % 3 ? '#fff0a6' : e.color,
            true,
          );
        }
      }
      if (!calm && age < 0.85 && lead) {
        // What the pop earns: coins that hop up, turn over and wink out.
        const wealth = e.kind === 'carrier' ? (crowded ? 3 : 5) : crowded ? 0 : e.id % 2 ? 1 : 2;
        for (let i = 0; i < some(wealth) && !coins.full; i++) {
          const angle = e.id * 1.9 + i * 1.7,
            out = (0.5 + scatter(e.id + i * 5) * 0.9) * (1 - Math.exp(-age * 5));
          const [x, y, z] = [
            e.x + Math.cos(angle) * out,
            Math.max(0.25, e.y + age * 6.2 - age * age * 9.5),
            e.z + Math.sin(angle) * out,
          ];
          obj.position.set(x, y, z);
          obj.rotation.set(0.35, age * 13 + i, 0.2);
          obj.scale.setScalar(
            0.27 * bold * small(x, y, z) * clear(x, y, z) * Math.min(1, age * 12, (0.85 - age) * 7),
          );
          coins.add(obj);
        }
      }
      // Rubber leaves fast, drags, flutters and drops.
      const life = spend.life,
        scraps = some(
          overview
            ? Math.min(calm ? 3 : SCRAPS, ranks.pops.scraps(popKey(e)))
            : calm
              ? 4
              : e.kind === 'carrier'
                ? 18
                : share < 0.5
                  ? 8
                  : spend.scraps,
        );
      if (age < life) {
        const reach = BALLOONS[e.kind].radius * bold,
          scale = reach * small(e.x, e.y, e.z);
        const drag = 1 - Math.exp(-age * 5.5);
        for (let i = 0; i < scraps && !shreds.full; i++) {
          const angle = i * 2.399 + e.id * 0.37,
            rise = scatter(e.id * 1.3 + i * 3.1),
            speed = (1.15 + scatter(e.id + i * 1.9) * 1.25) * power;
          obj.position.set(
            e.x + Math.cos(angle) * (reach * 0.5 + drag * speed),
            Math.max(0.1, e.y + (rise * 2.1 - 0.5) * drag * power + age * 0.7 - age * age * 4.4),
            e.z + Math.sin(angle) * (reach * 0.5 + drag * speed),
          );
          obj.rotation.set(age * (5 + rise * 6) + i, angle + age * 3, i * 1.3 + age * 4);
          obj.scale.setScalar(
            scale *
              clear(obj.position.x, obj.position.y, obj.position.z) *
              (0.52 + rise * 0.4) *
              (overview ? (lead ? 1.02 : 0.82) : share < 0.6 ? 0.8 : 1) *
              Math.min(1, (life - age) / 0.28) *
              (0.75 + drag * 0.25),
          );
          shreds.add(obj, e.kind === 'carrier' && i % 3 === 0 ? '#ffe08a' : e.color);
        }
      }
    }

    for (const v of sim.vehicles) {
      const alpha = sim.interpolation;
      const vx = v.px + (v.x - v.px) * alpha,
        vz = v.pz + (v.z - v.pz) * alpha;
      const own = sim.driverId === v.id && !overview;
      const boosted = v.boostUntil > sim.tick || v.activeUntil > sim.tick;
      if (boosted || rushing) {
        const hue = rushing ? GOLD : '#7ff5ef';
        const pulse = calm ? 0 : Math.sin(now / 7 + v.id) * 0.06;
        const spin = calm ? 0 : now / 26;
        const r = 2.35 * (1 + pulse);
        // On the dusky floor of a Rush every vehicle stands in a pool of light.
        const pool = r * (rushing && overview ? 2.3 : 1.7);
        sprite(
          floor,
          SHAPE.glow,
          LAY.floor,
          vx,
          0.1,
          vz,
          pool,
          pool,
          hue,
          overview ? 0.62 : 0.2,
          0,
          0.55,
        );
        // A Rush is on everywhere, so from above the light on the floor is enough.
        if (!own && !(rushing && overview))
          sprite(
            floor,
            SHAPE.halo,
            LAY.floor,
            vx,
            0.12,
            vz,
            r,
            r,
            rushing ? '#fff0ae' : '#d9fffc',
            // From the seat of another machine the shade under the wheels must stay to be seen.
            overview ? 0.95 : 0.5,
            spin,
          );
      }
      const ignition = (now - sim.rhythm.rushStarted) / 60;
      if (ignition >= 0 && ignition < 0.7 && !calm) {
        const t = ignition / 0.7,
          r = 1.5 + (1 - (1 - t) ** 3) * 4.2;
        sprite(
          floor,
          SHAPE.wave,
          LAY.floor,
          vx,
          0.11,
          vz,
          r,
          r,
          '#ffc94a',
          Math.min(1, (1 - t) * 1.6),
          t,
          0.4,
        );
        // Round the driver's own seat they would cover the whole view.
        for (let i = 0; i < 5 && !own; i++) {
          const angle = i * 1.257 + v.id,
            s = bold * 0.55 * Math.sin(t * Math.PI);
          sprite(
            air,
            SHAPE.sparkle,
            LAY.face,
            vx + Math.cos(angle) * (1 + t * 1.6),
            0.8 + t * 2.4,
            vz + Math.sin(angle) * (1 + t * 1.6),
            s,
            s,
            '#fff0a6',
            1,
          );
        }
      }
      const speed = Math.hypot(v.vx, v.vz);
      const forwardX = speed > 0.1 ? v.vx / speed : Math.sin(v.angle);
      const forwardZ = speed > 0.1 ? v.vz / speed : Math.cos(v.angle);
      if ((rushing || boosted) && speed > 0.8 && !calm) {
        // Two ribbons of light from the wheels and a hot centre.
        const length = Math.min(5.2, 1.2 + speed * 0.55);
        for (const lane of [-0.85, 0, 0.85]) {
          const run = length * (lane ? 1 : 0.7) * (1 + Math.sin(now / 5 + lane * 4) * 0.08);
          sprite(
            floor,
            SHAPE.streak,
            LAY.floor,
            vx - forwardX * (0.6 + run / 2) + forwardZ * lane,
            0.13,
            vz - forwardZ * (0.6 + run / 2) - forwardX * lane,
            lane ? 0.42 : 0.7,
            run / 2,
            rushing ? (lane ? '#ffd257' : '#fff2b8') : '#b8fffa',
            0.85,
            0,
            0.45,
            Math.atan2(forwardX, forwardZ),
          );
        }
      }
      const churning = Math.max(speed, Math.abs(v.yawRate) * 0.65);
      if (churning < 0.25) continue;
      const power = Math.min(1.35, 0.35 + churning / 7 + Math.abs(v.steer) * 0.2);
      const soil = sim.arena.kind === 'barn';
      // Dust hangs low and wide behind it, and what the treads tear loose jumps out of it.
      for (let i = 0; i < (calm || thin < 1 ? 2 : 5); i++) {
        const t = (now / 62 + i / 5 + scatter(v.id)) % 1,
          back = 0.9 + t * Math.min(4.6, churning * 0.85),
          r = bold * (0.65 + t * 1.15) * power;
        sprite(
          floor,
          SHAPE.glow,
          LAY.floor,
          vx - forwardX * back + forwardZ * (i % 2 ? 0.45 : -0.45),
          0.14 + i * 0.004,
          vz - forwardZ * back - forwardX * (i % 2 ? 0.45 : -0.45),
          r,
          r,
          soil ? '#f0d6a4' : '#e9e2d2',
          0.62 * Math.sin(Math.min(1, t * 1.2 + 0.05) * Math.PI) * Math.min(1, power),
        );
      }
      if (!calm && churning > 1.2)
        for (let i = 0; i < some(7); i++) {
          const t = (now / 26 + i * 0.37 + v.id * 0.21) % 1,
            seed = i * 3.7 + v.id,
            side = (i % 2 ? 0.85 : -0.85) + (scatter(seed) - 0.5) * 0.7,
            back = 0.8 + t * (0.8 + scatter(seed + 1) * 1.6) * power,
            up = 0.1 + t * (1 - t) * (1.6 + scatter(seed + 2) * 2.4) * power;
          particle(
            vx - forwardX * back + forwardZ * side,
            up,
            vz - forwardZ * back - forwardX * side,
            -forwardX,
            1 - 2 * t,
            -forwardZ,
            (0.05 + scatter(seed + 3) * 0.05) * (1 - t * 0.5),
            0.13,
            soil ? (i % 3 ? '#7d5530' : '#d9b56a') : i % 3 ? '#8d8a86' : '#cfc8ba',
            true,
          );
        }
      const trail = calm || thin < 1 ? 3 : 7;
      for (let i = 0; i < trail; i++) {
        const t = (now / 34 + i / trail) % 1,
          back = 1 + t * Math.min(2.6, churning * 0.45);
        const wobble = scatter(i + v.id * 5) * 0.4 - 0.2;
        const lane = i % 2 ? 0.8 : -0.8;
        puff(
          vx - forwardX * back + forwardZ * (lane + wobble),
          0.12 + t * 0.5,
          vz - forwardZ * back - forwardX * (lane + wobble),
          bold *
            (0.2 + scatter(i * 3 + v.id) * 0.13) *
            Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) *
            power,
          soil ? '#d9b374' : '#c9bca4',
          t,
          i * 3 + v.id,
        );
      }
    }
    if (sim.gust.until > sim.tick) {
      offset.set(sim.gust.dx, 0.08, sim.gust.dz).normalize();
      const { x: gx, z: gz } = offset;
      for (let i = 0; i < 60; i++) {
        const t = (sim.tick / 45 + i * 0.13) % 1;
        particle(
          sim.arena.width / 2 + gx * (t - 0.5) * sim.arena.width + ((i % 5) - 2) * 2,
          1 + (i % 4),
          sim.arena.depth / 2 + gz * (t - 0.5) * sim.arena.depth + ((i % 6) - 3) * 1.5,
          gx,
          0.08,
          gz,
          0.05,
          0.9 * Math.sin(t * Math.PI),
          '#e6fff8',
        );
      }
    }
    for (const cloud of sim.clouds)
      if (cloud.until > sim.tick) {
        const r = 4 + (calm ? 0 : Math.sin(sim.tick / 12) * 0.2);
        sprite(
          floor,
          SHAPE.glow,
          LAY.floor,
          cloud.x,
          0.09,
          cloud.z,
          r * 1.2,
          r * 1.2,
          '#86e86a',
          0.5,
        );
        sprite(floor, SHAPE.halo, LAY.floor, cloud.x, 0.1, cloud.z, r, r, '#c9ff9e', 0.8, now / 60);
      }
    for (const batch of Object.values(batches)) batch.commit();
    drops.current.count = d;
    drops.current.instanceMatrix.needsUpdate = true;
    if (drops.current.instanceColor) drops.current.instanceColor.needsUpdate = true;
  });
  return (
    <>
      {Object.entries(batches).map(([name, batch]) => (
        <primitive key={name} object={batch.mesh} />
      ))}
      <instancedMesh
        ref={drops}
        args={[undefined, undefined, DROPS]}
        frustumCulled={false}
        renderOrder={4}
      >
        <sphereGeometry args={overview ? [1, 6, 4] : [1, 12, 9]} />
        <meshBasicMaterial transparent opacity={0.92} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </>
  );
}
