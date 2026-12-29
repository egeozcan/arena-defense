import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { type DirectionalLight, Group, PerspectiveCamera, Vector3 } from 'three';
import type { ArenaKind, OwnedVehicle, Run, VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import {
  Balloons,
  Bunting,
  Confetti,
  Exhaust,
  Motes,
  PARTY,
  poleGeometry,
  Shafts,
  type Floater,
  type Line,
  type Volume,
} from './finale-air';
import { SetKit } from './finale-kit';
import {
  arriving,
  lensFor,
  measure,
  onScreen,
  outline,
  paradeOrder,
  paradeSpots,
  PODIUM,
  type Extent,
  type Frame,
  type Lens,
  type Spot,
} from './finale-layout';
import { EDGE, StageSet } from './finale-set';
import { VehicleModel } from './models';
import { useCalm, useQuality } from './motion';
import { Picture, STAGE, type Look } from './Picture';
import { SkyDome, type SkyMood } from './SkyDome';
import type { Vec } from './vehicle-parts';

export type Cinematic = 'title' | 'victory';

const AFTERNOON: SkyMood = {
  zenith: '#2583df',
  middle: '#6fc0f2',
  horizon: '#ffdc9c',
  glow: '#ffefc4',
  sun: [0.3, 0.27, -0.91],
  halo: 0.72,
  rays: 0,
  cloud: '#ffffff',
  shade: '#7ea5de',
  warmth: 0.2,
};
const GOLDEN: SkyMood = {
  zenith: '#5b7fd8',
  middle: '#ffb98a',
  horizon: '#ffd98a',
  glow: '#fff1a8',
  sun: [0.235, 0.17, -0.95],
  halo: 1,
  rays: 0.42,
  cloud: '#fff1d8',
  shade: '#f0a996',
  warmth: 0.3,
};

/** A slightly wide lens close to the ground makes a small toy look like a big machine. */
const FOV = 34;
const HERO_TURN = -0.62;

/** A parked vehicle with its engine running. Time comes from the stage, so calm can stop it. */
function idling(v: OwnedVehicle): SimVehicle {
  const zero = { px: 0, pz: 0, angle: 0, pangle: 0, toolAngle: 0, ptoolAngle: 0, travel: 0 };
  const more = { ptravel: 0, leftTravel: 0, pleftTravel: 0, rightTravel: 0, prightTravel: 0 };
  const body = { pitch: 0, ppitch: 0, roll: 0, proll: 0, yawRate: 0, acceleration: 0 };
  return {
    ...v,
    ...zero,
    ...more,
    ...body,
    // Turns a harvester's reel over slowly. The wheels follow `travel` and stand still.
    speed: 0.32,
    steer: 0.18,
    psteer: 0.18,
    firedTick: -1e6,
    pressRetraction: 0,
    // A working crane has its outriggers down.
    state: v.kind === 'crane' ? 'attacking' : 'idle',
  } as SimVehicle;
}

const TRACKED: VehicleKind[] = ['crane', 'excavator'];

function Parked({
  vehicle,
  clock,
  spot,
  smoke,
  onReady,
}: {
  vehicle: OwnedVehicle;
  clock: SimView;
  spot?: Spot;
  smoke: boolean;
  onReady: (group: Group) => void;
}) {
  const ref = useRef<Group>(null);
  const live = useMemo(() => idling(vehicle), [vehicle]);
  useLayoutEffect(() => {
    onReady(ref.current!);
  }, [vehicle]);
  useFrame(() => {
    const t = clock.effectTick / 60 + vehicle.id * 1.7;
    live.roll = live.proll = Math.sin(t * 43) * 0.0022;
    live.toolAngle = live.ptoolAngle = Math.sin(t * 0.4) * 0.05;
  });
  const crawler = TRACKED.includes(vehicle.kind);
  // From the second speed tier on the plain stack is gone, and a mixer never has one.
  const stack = smoke && vehicle.kind !== 'mixer' && vehicle.upgrades.speed < 2;
  return (
    <group ref={ref} position={spot && [spot.x, spot.y, spot.z]} rotation={[0, spot?.turn ?? 0, 0]}>
      <VehicleModel
        grounded
        onShow
        kind={vehicle.kind}
        upgrades={vehicle.upgrades}
        vehicle={live}
        sim={clock}
      />
      {stack && <Exhaust position={crawler ? [0.5, 2.16, -0.78] : [-0.68, 2.16, -1.03]} />}
    </group>
  );
}

/** Sun from behind for rims and long shadows, a warm key from the front for form. */
function StageLight({
  mood,
  reach,
  finale,
  cue,
}: {
  mood: SkyMood;
  reach: number;
  finale: boolean;
  cue: unknown;
}) {
  const rich = useQuality() === 'high';
  const sun = useRef<DirectionalLight>(null);
  const [x, y, z] = mood.sun;
  // Higher than the painted sun: shadows stay long without running out of the picture.
  const lift = finale ? 0.42 : 0.62;
  // The parade stands still, so its shadows are drawn once it is in place and then kept.
  const drawn = useRef(0);
  useLayoutEffect(() => {
    drawn.current = 0;
  }, [cue, reach, rich]);
  useFrame(() => {
    if (!rich) return;
    const { shadow } = sun.current!;
    shadow.autoUpdate = !finale;
    shadow.needsUpdate = finale && drawn.current++ < 4;
  });
  return (
    <>
      <hemisphereLight
        args={finale ? ['#ffd9b0', '#c07a4a', 1.15] : ['#cfe2ff', '#d99c58', 0.74]}
      />
      <directionalLight
        key={reach}
        ref={sun}
        position={[x * 40 + 14, lift * 40, z * 26]}
        color={finale ? '#ffb765' : '#ffdf9e'}
        intensity={finale ? 4.8 : 5.9}
        castShadow={rich}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-reach}
        // The bales and the duck stand further out on this side.
        shadow-camera-right={reach + 8}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={1}
        shadow-camera-far={110}
        shadow-normalBias={0.05}
        shadow-bias={-0.0003}
        shadow-radius={3}
      />
      <directionalLight
        position={[-9, 8, 14]}
        color={finale ? '#ffd3a0' : '#ffe6bd'}
        intensity={finale ? 2.7 : 1.2}
      />
      <directionalLight position={[-14, 5, -9]} color="#9fd4ff" intensity={finale ? 0.7 : 1.2} />
    </>
  );
}

const TITLE_FRAME: Frame = { left: 0.45, right: 0.965, top: 0.06, bottom: 0.87 };
const VICTORY_FRAME: Frame = { left: 0.4, right: 0.985, top: 0.07, bottom: 0.955 };
/** One or two would grow down to the buttons at the lower left. */
const FEW_FRAME: Frame = { ...VICTORY_FRAME, left: 0.47, bottom: 0.93 };
/** A tall window has no free side: the subject takes the lower half. */
const narrow = (frame: Frame, aspect: number): Frame =>
  aspect > 1.2 ? frame : { left: 0.04, right: 0.96, top: 0.42, bottom: 0.9 };

/**
 * Balloons placed by where they are seen: x, y, distance as a multiple of the distance to
 * the hero, size as a share of the height. All but the soft ones float behind the hero.
 */
type Placed = [number, number, number, number, string, number?];
const TITLE_BALLOONS: Placed[] = [
  [0.503, 0.17, 1.35, 0.2, '#22a8f5'],
  [0.622, 0.1, 1.7, 0.15, '#ffc629'],
  [0.565, 0.4, 2.4, 0.085, '#ff4b3e'],
  [0.8, 0.055, 2.5, 0.085, '#46c65a'],
  [0.7, 0.26, 3.6, 0.05, '#ff8a2a'],
  [0.455, 0.42, 3.9, 0.042, '#ffc629'],
  [0.984, 0.44, 2, 0.095, '#ffc629'],
  [0.965, 0.13, 0.55, 0.25, '#9a5cff', 0.35],
];

function titleBalloons(lens: Lens): Floater[] {
  return TITLE_BALLOONS.map(([sx, sy, times, size, hue, soft]) => {
    const distance = times * lens.z;
    const { x, y, z } = onScreen(lens, sx, sy, distance);
    return { at: [x, y, z], radius: (size * lens.tall * distance) / 2.4, hue, soft };
  });
}

/** Bunches on the poles, a flock rising behind the parade, and two close to the lens. */
function victoryBalloons(lens: Lens, poles: Vec[], back: number): Floater[] {
  const list: Floater[] = [];
  poles.forEach(([x, h, z], pole) => {
    for (let i = 0; i < 5; i++) {
      const turn = i * 1.257 + pole;
      list.push({
        at: [x + Math.cos(turn) * 0.42, h + 0.75 + (i % 3) * 0.42, z + Math.sin(turn) * 0.42],
        radius: 0.38,
        hue: PARTY[(i + pole) % PARTY.length],
        tied: true,
      });
    }
  });
  const depth = lens.z - back;
  for (let i = 0; i < 15; i++) {
    const distance = depth + 1 + (i % 4) * 3.4;
    const low = onScreen(lens, 0.4 + ((i * 0.618) % 1) * 0.6, 0.62, distance);
    const top = onScreen(lens, 0.5, -0.12, distance).y;
    list.push({
      at: [low.x, 0.6, low.z],
      radius: 0.36 + (i % 3) * 0.07,
      hue: PARTY[i % PARTY.length],
      rise: 15 + (i % 5) * 2.4,
      climb: top - 0.6,
      burst: i % 3 === 0 ? 0.52 + (i % 4) * 0.09 : undefined,
    });
  }
  for (const [sx, sy, distance, size, hue, soft] of [
    [0.985, 0.03, 5, 0.17, '#9a5cff', 0.6],
    [0.372, 0.01, 4.6, 0.18, '#ff4b3e', 0.6],
  ] as Placed[]) {
    const { x, y, z } = onScreen(lens, sx, sy, distance);
    list.push({ at: [x, y, z], radius: (size * lens.tall * distance) / 2.4, hue, soft });
  }
  return list;
}

/** Round stage for the best vehicle, dressed in the colours of the interface. */
function podiumGeometry(radius: number) {
  const kit = new SetKit(0.02);
  kit.turned(
    [
      [radius + 0.36, 0],
      [radius + 0.36, 0.2],
      [radius + 0.3, 0.24],
      [radius + 0.04, 0.24],
    ],
    [0, 0, 0],
    '#fff4d8',
    64,
  );
  kit.turned(
    [
      [radius + 0.04, 0.2],
      [radius + 0.04, PODIUM - 0.04],
      [radius, PODIUM],
      [0.001, PODIUM],
    ],
    [0, 0, 0],
    '#2b4488',
    64,
  );
  kit.turned(
    [
      [radius - 0.02, PODIUM],
      [radius - 0.02, PODIUM + 0.03],
      [radius - 0.24, PODIUM + 0.03],
      [radius - 0.24, PODIUM],
    ],
    [0, 0, 0],
    '#ffc629',
    64,
  );
  const studs = Math.round(radius * 9);
  for (let i = 0; i < studs; i++) {
    const a = (i / studs) * Math.PI * 2;
    kit.ball(0.075, [Math.cos(a) * (radius + 0.2), 0.27, Math.sin(a) * (radius + 0.2)], '#ffc629');
  }
  return kit.build();
}

interface Plan {
  spots: Spot[];
  extents: Extent[];
  points: Vector3[];
}

/** The title and victory pictures: their own set, light and camera, filmed by themselves. */
export function CinematicStage({
  run,
  mode,
  heroId,
  shopKind,
}: {
  run: Run;
  mode: Cinematic;
  heroId?: number;
  shopKind: VehicleKind;
}) {
  const calm = useCalm();
  const finale = mode === 'victory';
  const kind: ArenaKind = run.arena;
  const mood = finale ? GOLDEN : AFTERNOON;
  const cast = useMemo(() => {
    const placed = run.fleet.filter((v) => v.placed);
    const model = { attack: 0, speed: 0, traction: 0, unique: 0 };
    if (!placed.length)
      placed.push({ id: -1, kind: shopKind, upgrades: model, spent: 0 } as OwnedVehicle);
    return finale ? paradeOrder(placed, heroId).slice(0, 12) : placed.slice(0, 1);
  }, [run.fleet, finale, heroId, shopKind]);

  // One clock for every engine, beacon and reel. Standing still in calm mode.
  const engine = useMemo(() => ({ effectTick: 0, tick: 0, driverId: null }), []);
  useFrame(({ clock }) => {
    const tick = calm ? 0 : clock.elapsedTime * 60;
    engine.effectTick = engine.tick = tick;
  });

  // The models say how much room they need, whatever the upgrades have bolted on.
  const models = useRef<(Group | null)[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  useLayoutEffect(() => {
    const extents = cast.map((_, i) => measure(models.current[i]!));
    const spots = finale ? paradeSpots(extents) : [{ x: 0, y: 0, z: 0, turn: HERO_TURN }];
    const points = extents.flatMap((e, i) => outline(e, spots[i], finale ? 2.3 : 2.4));
    // The podium belongs in the picture, and one vehicle must leave room for the party.
    if (finale)
      for (const side of [-1, 1])
        points.push(
          new Vector3(side * 2.6, 3.6, -1),
          new Vector3(side * 1.4, 0, spots[0].z + 2.7),
          new Vector3(side * 2.8, 0, spots[0].z + 0.6),
        );
    setPlan({ spots, extents, points });
  }, [cast, finale]);

  const size = useThree((state) => state.size);
  const aspect = size.width / Math.max(1, size.height);
  const lens = useMemo(() => {
    if (!plan) return null;
    const crowd = Math.max(0, cast.length - 1);
    return finale
      ? lensFor(
          plan.points,
          narrow(crowd > 1 ? VICTORY_FRAME : FEW_FRAME, aspect),
          FOV,
          aspect,
          1.45 + Math.min(6, crowd) * 0.48,
        )
      : lensFor(plan.points, narrow(TITLE_FRAME, aspect), FOV, aspect, 0.85);
  }, [plan, aspect, finale]);

  return (
    <>
      <SkyDome mood={mood} />
      <fog attach="fog" args={finale ? ['#ffcf8e', 24, 230] : ['#e9eccb', 34, 300]} />
      <StageLight
        mood={mood}
        finale={finale}
        cue={plan}
        reach={finale ? 13 + Math.min(9, cast.length) : 13}
      />
      <StageSet kind={kind} finale={finale} />
      {cast.map((vehicle, i) => (
        <Parked
          key={vehicle.id}
          vehicle={vehicle}
          clock={engine as unknown as SimView}
          spot={plan?.spots[i]}
          smoke={i === 0}
          onReady={(group) => void (models.current[i] = group)}
        />
      ))}
      {plan && lens && (
        <>
          <StageCamera lens={lens} finale={finale} points={plan.points} />
          {finale ? (
            <Festivities plan={plan} lens={lens} sun={mood.sun} />
          ) : (
            <TitleAir lens={lens} sun={mood.sun} />
          )}
        </>
      )}
    </>
  );
}

function TitleAir({ lens, sun }: { lens: Lens; sun: Vec }) {
  const rich = useQuality() === 'high';
  const floaters = useMemo(() => titleBalloons(lens), [lens]);
  const dust = useMemo<Volume>(
    () => ({ min: [lens.x - 3.5, 0.3, -5], size: [8.5, 2.3, lens.z] }),
    [lens],
  );
  return (
    <>
      {/* Their shades would lie about on the ground far from anything that could cast them. */}
      <Balloons floaters={floaters} sun={sun} shadows={false} />
      <Motes volume={dust} count={rich ? 46 : 16} hue="#ffd98c" />
    </>
  );
}

function Festivities({ plan, lens, sun }: { plan: Plan; lens: Lens; sun: Vec }) {
  const rich = useQuality() === 'high';
  const props = useMemo(() => {
    const xs = plan.points.map((p) => p.x),
      zs = plan.points.map((p) => p.z),
      top = Math.max(...plan.points.map((p) => p.y));
    const left = Math.min(-6, ...xs) - 1.2,
      right = Math.max(6, ...xs) + 1.2,
      back = Math.max(EDGE + 0.6, Math.min(-3, ...zs) - 1.2);
    const height = Math.max(5.2, Math.min(9, top + 1.2));
    const poles: Vec[] = [
      [left, height, back],
      [(left + right) / 2 + 0.6, height + 1.1, Math.max(EDGE + 0.6, back - 1.4)],
      [right, height, back],
    ];
    const tip = ([x, h, z]: Vec): Vec => [x, h - 0.15, z];
    const lines: Line[] = [
      { from: tip(poles[0]), to: tip(poles[1]), sag: 0.9 },
      { from: tip(poles[1]), to: tip(poles[2]), sag: 0.9 },
      { from: tip(poles[2]), to: [right + 9, height + 2, back + 7], sag: 1 },
    ];
    const hero = plan.extents[0].box;
    const radius = Math.hypot(
      Math.max(-hero.min.x, hero.max.x),
      Math.min(2, Math.max(-hero.min.z, hero.max.z)),
    );
    const paper: Volume = {
      min: [left - 5, 0, back - 3],
      size: [right - left + 12, height + 2.5, lens.z - back + 1],
    };
    const beams: [Vec, Vec, number][] = [0, 1, 2, 3].map((i) => [
      [right + 5 - i * 2.4, height + 5, back - 6],
      [left + 1 + (right - left) * (0.92 - i * 0.27), 0, back + 5 + (i % 2) * 3],
      1.6 + (i % 2) * 0.9,
    ]);
    return {
      poles: poleGeometry(poles),
      podium: podiumGeometry(Math.min(2.5, Math.max(2.1, radius))),
      floaters: victoryBalloons(lens, poles, back),
      lines,
      paper,
      beams,
    };
  }, [plan, lens]);
  useEffect(
    () => () => {
      props.poles.dispose();
      props.podium.dispose();
    },
    [props],
  );
  return (
    <>
      <mesh geometry={props.podium} position={[0, 0, plan.spots[0].z]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.45} />
      </mesh>
      <mesh geometry={props.poles} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.5} />
      </mesh>
      <Bunting lines={props.lines} sun={sun} />
      <Balloons floaters={props.floaters} sun={sun} shadows={false} />
      <Confetti count={rich ? 900 : 220} volume={props.paper} sun={sun} />
      <Shafts beams={props.beams} hue="#ffcf80" strength={0.12} />
      <Motes volume={props.paper} count={rich ? 70 : 20} hue="#ffd58a" />
    </>
  );
}

const ARRIVAL = 9;
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/**
 * Films the stage with a camera of its own. The game's camera stays the default one, so
 * the overview finds its controls untouched when the picture ends.
 */
function StageCamera({ lens, finale, points }: { lens: Lens; finale: boolean; points: Vector3[] }) {
  const calm = useCalm();
  const camera = useMemo(() => new PerspectiveCamera(FOV, 1, 0.1, 420), []);
  const look = useMemo<Look>(() => ({ ...STAGE, focus: [0, 0.1, 30, 90] }), []);
  // The first frames compile and upload everything, so the move begins after them.
  const start = useRef({ frames: 0, time: 0 });
  useFrame(({ clock, size }) => {
    const t = calm ? 0 : clock.elapsedTime;
    if (start.current.frames < 4) {
      start.current.frames++;
      start.current.time = t;
    }
    // From close and low at the hero back to the whole team.
    const along = finale && !calm ? 1 - smooth(Math.min(1, (t - start.current.time) / ARRIVAL)) : 0;
    const now = along ? arriving(lens, points, along) : lens;
    // Swing a little around the hero, always aiming at the same point.
    const swing = Math.sin(t * 0.17) * (finale ? 0.018 : 0.035);
    camera.position.set(
      now.x + Math.sin(swing) * now.z,
      now.y + Math.sin(t * 0.13) * 0.05,
      Math.cos(swing) * now.z,
    );
    camera.rotation.set(0, swing, 0);
    camera.aspect = size.width / size.height;
    camera.setViewOffset(
      size.width,
      size.height,
      -now.shiftX * size.width,
      -now.shiftY * size.height,
      size.width,
      size.height,
    );
    look.focus![2] = now.z + 11;
    look.focus![3] = now.z + 95;
  });
  return <Picture look={() => look} camera={camera} />;
}
