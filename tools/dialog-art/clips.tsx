import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  Color,
  type DirectionalLight,
  type Group,
  type HemisphereLight,
  type InstancedMesh,
  Object3D,
  PerspectiveCamera as ThreePerspectiveCamera,
  Vector3,
} from 'three';
import { ArenaTerrain } from '../../src/render/ArenaTerrain';
import { BalloonInstances } from '../../src/render/Balloons';
import { CombatEffects } from '../../src/render/CombatEffects';
import { Cockpit } from '../../src/render/Cockpit';
import { CockpitEffects } from '../../src/render/CockpitEffects';
import { CockpitScenery } from '../../src/render/CockpitScenery';
import { Countryside, Hills } from '../../src/render/Countryside';
import { DriverRig } from '../../src/render/driver-rig';
import { RushDusk } from '../../src/render/Lighting';
import { VehicleModel } from '../../src/render/models';
import { SkyDome, type SkyMood } from '../../src/render/SkyDome';
import type { BalloonKind } from '../../src/sim/data';
import type { SimVehicle } from '../../src/sim/engine';
import { driverEye, neutralDriverInput } from '../../src/sim/vehicle-pilot';
import type { SimView } from '../../src/ui/sim-client';
import { clamp, mix, ramp, Take } from './take';

/** One clip of the How to play dialog: what happens, and where the camera stands. */
export interface Clip {
  take: Take;
  /** Seconds until it starts over. */
  length: number;
  /** Second shown while nothing moves. */
  still: number;
  /** Called once per tick, `t` in seconds. */
  act(t: number): void;
  camera(t: number): { at: Vec; to: Vec; fov: number };
  /** Moves joints of a vehicle further than its small in-game stroke. */
  pose?(v: SimVehicle, model: Object3D, t: number): void;
  /** Half the width of the ground that has sharp shadows. */
  reach?: number;
  /** Second at which segment `i` of the chain fills. The Rush follows the tenth. */
  chain?: (i: number) => number;
  /** Seen from the driver's seat. */
  seat?: boolean;
}
type Vec = [number, number, number];

const wave = (t: number, speed: number, phase = 0) => Math.sin(t * speed + phase);

/** Boom, hoist and hook of a crane, by where they stand in its model. */
function craneParts(model: Object3D) {
  let head: Object3D | undefined;
  model.traverse((o) => {
    if (!head && o.position.y < -3 && o.position.y > -4.8 && o.parent?.children.length === 2)
      head = o;
  });
  return head && { head, ropes: head.parent!.children.find((o) => o !== head)! };
}

/**
 * The pairs play on one line across the floor. `line(p)` is the place p metres along it, in the
 * direction the machines face: toward the camera's left, with the open country behind them.
 */
const AHEAD = -Math.PI / 2;
const line = (p: number, aside = 0): [number, number] => [27 - p, 17 + aside];
/** Camera p metres along the line, `far` metres beside it. */
const seat = (p: number, y: number, far: number): Vec => [27 - p, y, 17 + far];
/** Both halves of a pair last this long. The left one acts first, the right one answers. */
const PAIR = 4.8;

const HIGH = 4.2;
/** The harvester drives through under a high-flyer and never touches it. */
function reachMiss(): Clip {
  const take = new Take();
  const v = take.vehicle('harvester', ...line(-9), AHEAD, { unique: 1 });
  const b = take.balloon('high', [27, HIGH, 17]);
  return {
    take,
    length: PAIR,
    still: 1.42,
    act(t) {
      // It comes in fast, slows down to look for the balloon, and leaves.
      const p = -8.4 + t * 5.6;
      take.move(v, ...line(p), AHEAD);
      v.state = 'attacking';
      // The air it pushes makes the balloon bob, no more.
      const gust = Math.exp(-(((p + 0.6) / 1.5) ** 2));
      const [x, z] = line(gust * 0.22 + wave(t, 1.9) * 0.07);
      take.place(b, x, HIGH + wave(t, 2.6) * 0.09 + gust * 0.2, z);
    },
    camera: (t) => ({
      at: seat(4.6 - t * 0.12, 1.0, 7.4),
      to: seat(-0.35, 2.42, 0),
      fov: 36,
    }),
  };
}

/** The crane swings its hook into the same balloon. */
function reachHit(): Clip {
  const take = new Take();
  const v = take.vehicle('crane', ...line(-4.45), AHEAD);
  const b = take.balloon('high', [27, HIGH, 17]);
  const HIT = 2.9;
  let hit = false;
  return {
    take,
    length: PAIR,
    still: HIT + 0.17,
    act(t) {
      take.move(v, ...line(-4.45), AHEAD);
      v.state = 'attacking';
      // Back toward the camera, then round into the balloon and through.
      const wind = mix(-0.55, -0.74, ramp(t, HIT - 1.2, HIT - 0.55));
      const swing =
        t < HIT
          ? mix(wind, 0.03, ramp(t, HIT - 0.55, HIT + 0.08) ** 1.4)
          : mix(0.03 + ramp(t, HIT - 0.1, HIT + 0.5) * 0.34, -0.55, ramp(t, 3.7, 4.7));
      take.aim(v, AHEAD - swing);
      if (hit) return;
      const [x, z] = line(wave(t, 1.9) * 0.06);
      take.place(b, x, HIGH + wave(t, 2.6) * 0.08, z);
      if (t < HIT) return;
      hit = true;
      take.fire(v, [b.x, b.y, b.z], false);
      take.pop(b);
    },
    pose(_, model, t) {
      const parts = craneParts(model);
      if (!parts) return;
      const drop = 1.95 + Math.sin(t * 2) * 0.03;
      parts.ropes.scale.y = drop;
      parts.head.position.y = -drop - 0.6;
    },
    camera: (t) => ({
      at: seat(4.4 - t * 0.12, 1.0, 8.4),
      to: seat(-1.15, 2.6, 0),
      fov: 38,
    }),
  };
}

const ARMOR_Y = 1.12;
/** The harvester runs its header into an armored balloon: sparks, and it bounces off. */
function armorMiss(): Clip {
  const take = new Take();
  const v = take.vehicle('harvester', ...line(-7), AHEAD);
  const b = take.balloon('armored', [27, ARMOR_Y, 17]);
  const hits = [0.95, 1.6, 2.25];
  let next = 0;
  /** How far the machine is, at rest against the balloon. */
  const nose = -2.75;
  return {
    take,
    length: PAIR,
    still: 1.05,
    act(t) {
      let recoil = 0,
        kick = 0,
        up = 0;
      for (const at of hits) {
        const s = (t - at) / 0.65;
        if (s < 0 || s >= 1) continue;
        kick += Math.sin(s * Math.PI) * 0.7;
        up += Math.sin(s * Math.PI) * 0.2;
        recoil += Math.sin(Math.min(1, s * 1.5) * Math.PI) * 0.34;
      }
      const away = ramp(t, 3, 4.6) * 1.1;
      take.move(v, ...line(mix(-7.6, nose, clamp(t / hits[0]) ** 0.85) - recoil - away), AHEAD);
      v.state = 'attacking';
      const [x, z] = line(kick);
      take.place(b, x, ARMOR_Y + up + wave(t, 2.2) * 0.04, z);
      if (next < hits.length && t >= hits[next]) {
        next++;
        b.hitTick = v.firedTick = take.tick;
        const [ix, iz] = line(-0.62, 0.3);
        take.impact(v, [ix, ARMOR_Y - 0.2, iz], 'armor', [0.8, 0.7, 0.8]);
      }
    },
    camera: (t) => ({
      at: seat(3.5 - t * 0.08, 0.95, 5.6),
      to: seat(-0.75, 1.25, 0),
      fov: 38,
    }),
  };
}

/** The bucket of an excavator comes down on the same balloon and breaks it. */
function armorHit(): Clip {
  const take = new Take();
  const v = take.vehicle('excavator', ...line(-3.55, 0.4), AHEAD);
  const b = take.balloon('armored', [27, ARMOR_Y, 17]);
  const HIT = 3;
  const raise = HIT - 0.95,
    fall = HIT - 0.17;
  let hit = false;
  return {
    take,
    length: PAIR,
    still: HIT + 0.17,
    act(t) {
      take.move(v, ...line(-3.55, 0.4), AHEAD);
      v.state = 'attacking';
      if (hit) return;
      take.place(b, 27, ARMOR_Y + wave(t, 2.2) * 0.05, 17);
      if (t < HIT) return;
      hit = true;
      take.impact(v, [b.x, b.y + 0.4, b.z + 0.4], 'armor', [0, 1, 0.3]);
      take.pop(b, 'basic');
    },
    pose(_, model, t) {
      const boom = armOf(model);
      if (!boom) return;
      const strike = clamp((t - fall) / (HIT - fall)) ** 2;
      const rest = ramp(t, HIT + 0.6, HIT + 1.6);
      // At rest the bucket hangs clear of the balloon.
      const up = mix(0.55, 1, ramp(t, raise, raise + 0.6)) * (1 - strike) + 0.55 * rest;
      const ring = t > HIT ? Math.exp(-(t - HIT) * 9) * Math.sin((t - HIT) * 34) * 0.05 : 0;
      const down = strike * (1 - rest);
      boom.arm.rotation.x = -0.34 * up + 0.2 * down + ring;
      boom.elbow.rotation.x = -0.6 * up + 0.12 * down;
      boom.bucket.rotation.x = 0.5 * up - 0.4 * down;
    },
    camera: (t) => ({
      at: seat(3.7 - t * 0.08, 0.95, 6.4),
      to: seat(-1.25, 1.75, 0),
      fov: 40,
    }),
  };
}
const FLEET = ['bulldozer', 'harvester', 'mixer', 'sprayer', 'baler'] as const;
const CROWD = ['basic', 'layered', 'basic', 'basic', 'layered'] as const;
/** Ten pops in a row fill the chain, and the whole fleet lights up. */
function rush(): Clip {
  const take = new Take();
  const FIRST = 0.45,
    STEP = 0.2,
    START = FIRST + 9 * STEP;
  // Side by side, the middle one ahead.
  const lanes = [-7, -3.6, 0, 3.6, 7.2];
  const lead = [2.9, 1.7, 1.1, -0.7, -2.4];
  const drove = (t: number) => t * 2.6 + Math.max(0, t - START) ** 1.35 * 2.2;
  const at = (i: number, t: number) => lead[i] - 9 + drove(t);
  const fleet = FLEET.map((kind, i) => take.vehicle(kind, ...line(at(i, 0), lanes[i]), AHEAD));
  // Each balloon hangs where the machine of its lane will be when its turn comes.
  const order = [2, 1, 3, 0, 4, 2, 3, 1, 4, 0, 2, 1, 3, 4, 0, 2, 3, 1];
  const crowd = order.map((lane, n) => {
    const due = n < 10 ? FIRST + n * STEP : START + 0.3 + (n - 10) * 0.17;
    const [x, z] = line(at(lane, due) + 2.5, lanes[lane] + wave(n, 2.3) * 0.7);
    const y = 0.95 + ((n * 7) % 5) * 0.16;
    const b = take.balloon(CROWD[n % 5], [x, y, z], 1 + (n % 3));
    return { b, due, x, y, z };
  });
  return {
    take,
    length: 5,
    still: START + 0.3,
    reach: 13,
    chain: (i) => FIRST + i * STEP,
    act(t) {
      fleet.forEach((v, i) => {
        take.move(v, ...line(at(i, t), lanes[i]), AHEAD);
        v.state = 'attacking';
      });
      for (const item of crowd) {
        if (!take.balloons.includes(item.b)) continue;
        take.place(item.b, item.x, item.y + wave(t, 2.2, item.z) * 0.07, item.z);
        if (t < item.due) continue;
        const v = fleet[order[crowd.indexOf(item)]];
        take.fire(v, [item.x, item.y, item.z], false);
        take.pop(item.b);
      }
    },
    camera: (t) => {
      const p = drove(t) - 9;
      return { at: seat(p + 11.5, 3.1, 7.5), to: seat(p + 0.6, 1.15, 0.6), fov: 33 };
    },
  };
}

/** From the seat of the harvester: a balloon grows in the windscreen, and the reel takes it. */
function drive(): Clip {
  const take = new Take('yard');
  const heading = 0.5;
  const v = take.vehicle('harvester', 20, 14, heading, { unique: 1 });
  take.driverId = v.id;
  const go = (t: number) => t * 4.6;
  const place = (d: number, aside: number): [number, number] => [
    20 + Math.sin(heading) * d + Math.cos(heading) * aside,
    14 + Math.cos(heading) * d - Math.sin(heading) * aside,
  ];
  // Three in the way, and a crowd behind them that the drive heads into.
  const list: { due: number; aside: number; y: number; kind: BalloonKind; layer: number }[] = [
    { due: 0.7, aside: -1.05, kind: 'layered', layer: 2, y: 1.5 },
    { due: 1.5, aside: 0.55, kind: 'basic', layer: 1, y: 1.6 },
    { due: 2.45, aside: -0.5, kind: 'layered', layer: 3, y: 1.55 },
    { due: 3.3, aside: 0.9, kind: 'basic', layer: 1, y: 1.5 },
    { due: 3.9, aside: -0.9, kind: 'layered', layer: 1, y: 1.5 },
  ];
  for (let i = 0; i < 34; i++) {
    const side = ((i * 0.618) % 1) * 2 - 1;
    list.push({
      due: 3.9 + ((i * 0.37) % 1) * 2.8,
      aside: side * 6 + 0.4,
      y: 1.3 + ((i * 0.73) % 1) * 1.7,
      kind: i % 9 === 4 ? 'high' : i % 2 ? 'layered' : 'basic',
      layer: 1 + (i % 3),
    });
  }
  const crowd = list.map((item) => {
    const [x, z] = place(go(item.due) + 2.7, item.aside);
    return { ...item, x, z, b: take.balloon(item.kind, [x, item.y, z], item.layer) };
  });
  return {
    take,
    length: 4.5,
    still: 3.38,
    reach: 16,
    seat: true,
    act(t) {
      take.move(v, ...place(go(t), Math.sin(t * 1.4) * 0.12), heading + Math.cos(t * 1.4) * 0.03);
      v.state = 'attacking';
      for (const item of crowd) {
        if (!take.balloons.includes(item.b)) continue;
        take.place(item.b, item.x, item.y + wave(t, 2.3, item.x) * 0.06, item.z);
        if (t < item.due || Math.abs(item.aside) > 1.6) continue;
        take.fire(v, [item.x, item.y, item.z], false);
        take.pop(item.b);
      }
    },
    camera: () => ({ at: [20, 2, 14], to: [28, 1.5, 26], fov: 56 }),
  };
}

/** The boom, stick and bucket of an excavator, by where they are pinned. */
function armOf(model: Object3D) {
  let arm: Object3D | undefined, elbow: Object3D | undefined, bucket: Object3D | undefined;
  model.traverse((o) => {
    const { x, y, z } = o.position;
    if (x === 0.4 && y === 1.35 && z === 0.3) arm = o;
    if (x === 0 && y === 2.25 && z === 1.95) elbow = o;
    if (x === 0 && y === -1.47 && z === 1.3) bucket = o;
  });
  return arm && elbow && bucket && { arm, elbow, bucket };
}

export const CLIPS: Record<string, () => Clip> = {
  'reach-a': reachMiss,
  'reach-b': reachHit,
  'armor-a': armorMiss,
  'armor-b': armorHit,
  rush,
  drive,
};

/** Hot steel thrown off armor, brighter and thicker than from the height of the overview. */
function Sparks({ take }: { take: Take }) {
  const ref = useRef<InstancedMesh>(null);
  const [dummy, color, dir, ahead] = useMemo(
    () => [new Object3D(), new Color(), new Vector3(), new Vector3(0, 0, 1)],
    [],
  );
  useFrame(() => {
    const mesh = ref.current!;
    let n = 0;
    for (const hit of take.impacts) {
      if (hit.material !== 'armor') continue;
      const age = (take.tick - hit.tick) / 60;
      if (age < 0 || age > 0.62) continue;
      for (let i = 0; i < 34; i++) {
        const [a, b, c] = [1, 2, 3].map((k) => (Math.sin((i + 1) * 91.7 * k) * 4375.85) % 1);
        const life = 0.34 + Math.abs(c) * 0.28;
        if (age > life) continue;
        const speed = 2.4 + Math.abs(b) * 4.6;
        dir
          .set(hit.direction[0] + a * 1.7, hit.direction[1] + b * 1.5, hit.direction[2] + c * 1.5)
          .normalize()
          .multiplyScalar(speed);
        const drag = (1 - Math.exp(-age * 3)) / 3;
        dummy.position.set(
          hit.at[0] + dir.x * drag,
          Math.max(0.05, hit.at[1] + dir.y * drag - age * age * 4.6),
          hit.at[2] + dir.z * drag,
        );
        dir.y -= age * 9.2;
        dummy.quaternion.setFromUnitVectors(ahead, dir.normalize());
        const left = 1 - age / life;
        const width = 0.034 * (0.5 + left * 0.8);
        dummy.scale.set(width, width, 0.09 + 0.3 * left * (speed / 6));
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
        // Above one, so that the tone mapping leaves them glowing.
        color.set(left > 0.55 ? '#fff3c2' : i % 3 ? '#ffb52e' : '#ff7a1c').multiplyScalar(1.5);
        mesh.setColorAt(n++, color);
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 160]} frustumCulled={false}>
      <sphereGeometry args={[1, 6, 5]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/** Late afternoon, so that the short clips glow next to the navy of the dialog. */
const WARM: SkyMood = {
  zenith: '#3f97e4',
  middle: '#a5d8f2',
  horizon: '#ffdf9e',
  glow: '#fff4cc',
  sun: [-0.55, 0.42, 0.3],
  halo: 0.6,
  rays: 0,
  cloud: '#fffaf0',
  shade: '#c9c4dc',
  warmth: 0.34,
};

function Actor({ clip, vehicle, time }: { clip: Clip; vehicle: SimVehicle; time: { t: number } }) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current!;
    g.position.set(vehicle.x, 0, vehicle.z);
    g.rotation.y = vehicle.angle;
  });
  return (
    <group ref={ref}>
      <VehicleModel
        grounded
        kind={vehicle.kind}
        upgrades={vehicle.upgrades}
        vehicle={vehicle}
        sim={clip.take.view}
      />
      {/* Runs after the model has posed itself. */}
      {clip.pose && <Pose clip={clip} vehicle={vehicle} time={time} model={ref} />}
    </group>
  );
}
function Pose({
  clip,
  vehicle,
  time,
  model,
}: {
  clip: Clip;
  vehicle: SimVehicle;
  time: { t: number };
  model: { current: Group | null };
}) {
  useFrame(() => clip.pose!(vehicle, model.current!, time.t));
  return null;
}

/** The view from the cab, as in the game but through a longer lens. */
function Seat({ clip, vehicle }: { clip: Clip; vehicle: SimVehicle }) {
  const { take } = clip;
  const rig = useMemo(() => new DriverRig(), []);
  const input = useRef(neutralDriverInput());
  const interpolation = useRef(1);
  const ref = useRef<Group>(null);
  const look = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }, delta) => {
    const c = camera as ThreePerspectiveCamera;
    input.current.pitch = -0.2;
    rig.step(vehicle, input.current, 1, delta, false);
    ref.current!.position.set(vehicle.x, 0, vehicle.z);
    ref.current!.rotation.y = vehicle.angle;
    const [, y, z] = driverEye(vehicle.kind);
    const [s, k] = [Math.sin(vehicle.angle), Math.cos(vehicle.angle)];
    const ahead = z + rig.surge.value - 0.1;
    c.position.set(
      vehicle.x + s * ahead - take.arena.width / 2,
      y + rig.heave + 0.05,
      vehicle.z + k * ahead - take.arena.depth / 2,
    );
    c.near = 0.05;
    c.fov = clip.camera(0).fov;
    c.aspect = size.width / size.height;
    c.lookAt(look.set(s, -0.24, k).add(c.position));
    c.updateProjectionMatrix();
    rig.eye.copy(c.position);
    rig.look.set(s, -0.24, k);
  });
  return (
    <>
      <group ref={ref}>
        <Cockpit vehicle={vehicle} sim={take.view} input={input} rig={rig} />
      </group>
      <CockpitEffects
        sim={take.view}
        vehicle={vehicle}
        input={input}
        rig={rig}
        interpolation={interpolation}
      />
    </>
  );
}

export function ClipScene({ clip, time }: { clip: Clip; time: { t: number } }) {
  const { take } = clip;
  const { arena } = take;
  const target = useMemo(() => new Vector3(), []);
  const interpolation = useRef(1);
  const { width, depth } = arena;
  useFrame(({ camera, size }) => {
    if (clip.seat) return;
    const { at, to, fov } = clip.camera(time.t);
    const c = camera as ThreePerspectiveCamera;
    c.position.set(at[0] - width / 2, at[1], at[2] - depth / 2);
    c.lookAt(target.set(to[0] - width / 2, to[1], to[2] - depth / 2));
    c.fov = fov;
    c.aspect = size.width / size.height;
    c.updateProjectionMatrix();
  });
  const views = useMemo(() => {
    const without = (gone: object) =>
      Object.create(
        take.view,
        Object.fromEntries(Object.entries(gone).map(([key, value]) => [key, { value }])),
      ) as SimView;
    return {
      pops: without({ impacts: [] }),
      hits: without({ events: [], attacks: [], vehicles: [] }),
    };
  }, []);
  const { to } = clip.camera(0);
  const focus = useMemo(() => {
    const o = new Vector3(to[0] - width / 2, 0, to[2] - depth / 2);
    return o;
  }, []);
  const r = clip.reach ?? 9;
  // A Rush dims the day a little, so that its own light shows.
  const key = useRef<DirectionalLight>(null),
    fill = useRef<HemisphereLight>(null);
  const day = useMemo(() => [new Color('#ffd9a0'), new Color('#ff9f4a')], []);
  useFrame(() => {
    const since = (take.tick - take.rhythm.rushStarted) / 60;
    const glow = Number.isFinite(since) ? ramp(since, 0, 0.35) : 0;
    key.current!.intensity = 4.1 - glow * 1.5;
    key.current!.color.lerpColors(day[0], day[1], glow);
    fill.current!.intensity = 1 - glow * 0.35;
  });
  return (
    <>
      <SkyDome mood={WARM} />
      <fog attach="fog" args={['#f3dba6', 16, 120]} />
      <ambientLight intensity={0.4} color="#d6d2ff" />
      <hemisphereLight ref={fill} args={['#cfe4ff', '#a5854f', 1.0]} />
      <directionalLight
        ref={(light) => {
          key.current = light;
          if (!light) return;
          light.target.position.copy(focus);
          light.target.updateMatrixWorld();
        }}
        position={[focus.x - 11, 12.5, focus.z + 9]}
        intensity={4.1}
        color="#ffd9a0"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-r}
        shadow-camera-right={r}
        shadow-camera-top={r}
        shadow-camera-bottom={-r}
        shadow-camera-near={-30}
        shadow-camera-far={60}
        shadow-normalBias={0.03}
        shadow-bias={-0.0003}
        shadow-radius={3}
      />
      <directionalLight position={[14, 8, -16]} intensity={1.1} color="#ffc98a" />
      <group position={[-width / 2, 0, -depth / 2]}>
        <Countryside arena={arena} close />
        <Hills width={width} depth={depth} />
        <CockpitScenery arena={arena} />
        <ArenaTerrain arena={arena} grid={false} />
        <BalloonInstances
          sim={take.view}
          interpolation={interpolation}
          overview={false}
          highlight={null}
          cab={null}
        />
        {/* Pops as bold as from above, sparks as fine as from the cab. */}
        {!clip.seat && (
          <>
            <CombatEffects sim={views.pops} overview />
            <CombatEffects sim={views.hits} overview={false} />
            <Sparks take={take} />
          </>
        )}
        <RushDusk sim={take.view} width={width} depth={depth} />
        {take.vehicles.map((v) =>
          clip.seat ? (
            <Seat key={v.id} clip={clip} vehicle={v} />
          ) : (
            <Actor key={v.id} clip={clip} vehicle={v} time={time} />
          ),
        )}
      </group>
    </>
  );
}
