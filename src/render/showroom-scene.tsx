import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import { Fog, type Group, type SpotLight } from 'three';
import { type PathName, PATHS, type VehicleKind } from '../sim/data';
import { VehicleModel } from './models';
import { QualityContext, useQuality, type Quality } from './motion';
import { GARAGE, Picture, type Look } from './Picture';
import { DustPuff, LightShafts, Motes, Puffs, Vignette } from './showroom-air';
import { glowTexture } from './showroom-atlas';
import { CameraRig, measureHull, SWAY, type FreeArea, type Stage } from './showroom-camera';
import { type Deck, Grounding, newDeck } from './showroom-deck';
import { FLOOR, Plate, type Room } from './showroom-room';
import type { VehicleUpgrades } from './vehicle-appearance';

const PITCH = 0.19;
// The three-quarter view that shows each vehicle's tool best.
const HERO_ANGLE: Record<VehicleKind, number> = {
  harvester: 0.62,
  sprayer: 1.06,
  excavator: 0.95,
  crane: 0.56,
  // These two carry their cab behind the tool: from further round one sees who drives.
  baler: 1.22,
  blower: 0.98,
  bulldozer: 0.66,
  mixer: 0.7,
};

/** From where a path shows best, if not from the front: grip from the side, power from behind. */
function viewOf(kind: VehicleKind, path: PathName | null) {
  if (path === 'traction') {
    const side = Math.sign(HERO_ANGLE[kind]);
    return side * Math.max(Math.abs(HERO_ANGLE[kind]), TRACKED.has(kind) ? 1.16 : 0.92);
  }
  return path === 'speed' ? 2.35 : HERO_ANGLE[kind];
}
const TRACKED = new Set<VehicleKind>(['excavator', 'crane', 'bulldozer']);

/** The path that is a tier ahead of all the others, if there is one. */
function foremost(upgrades?: VehicleUpgrades) {
  if (!upgrades) return null;
  const order = [...PATHS].sort((a, b) => upgrades[b] - upgrades[a]);
  // Nobody wants to be greeted by the back of a vehicle.
  return upgrades[order[0]] > upgrades[order[1]] && order[0] !== 'speed' ? order[0] : null;
}

const FALL = 0.24;
const SETTLE = 0.55;

/** Height, squash and time since landing, `time` seconds into a drop. */
function dropPose(time: number) {
  if (time < FALL) {
    const t = time / FALL;
    return { height: 1.5 * (1 - t * t), stretch: 1 + 0.07 * t, landed: -1 };
  }
  const landed = time - FALL;
  const stretch = landed < SETTLE ? 1 - 0.15 * Math.exp(-8 * landed) * Math.cos(landed * 24) : 1;
  return { height: 0, stretch, landed };
}

function VehicleStand({
  kind,
  upgrades,
  working,
  still,
  drop,
  visit,
  stage,
  room,
  glow,
  deck,
}: Omit<SceneProps, 'free' | 'shift' | 'rehearsal'> & {
  stage: RefObject<Stage>;
  glow: ReturnType<typeof glowTexture>;
  deck: Deck;
}) {
  const turntable = useRef<Group>(null),
    body = useRef<Group>(null);
  const time = useRef({ sway: 0, angle: HERO_ANGLE[kind], drop: 0 });
  const landed = useRef(-1);
  const latest = useRef(upgrades);
  latest.current = upgrades;
  // A new vehicle starts from its best side.
  useLayoutEffect(() => {
    const angle = viewOf(kind, foremost(latest.current));
    stage.current.base = angle;
    stage.current.zoom = 1;
    time.current.angle = angle;
    time.current.sway = 0;
    time.current.drop = drop ? 0 : Infinity;
    if (turntable.current) turntable.current.rotation.y = angle;
  }, [kind, drop, visit, stage]);
  const invalidate = useThree((state) => state.invalidate);
  const { attack, speed, traction, unique } = upgrades ?? {};
  // The stand turns to show what has just been bolted on.
  const before = useRef({ kind, upgrades });
  useLayoutEffect(() => {
    const { kind: was, upgrades: had } = before.current;
    before.current = { kind, upgrades: latest.current };
    if (was !== kind || !had || !latest.current) return;
    const now = latest.current,
      grown = PATHS.find((path) => now[path] > had[path]);
    if (grown) stage.current.base = viewOf(kind, grown);
  }, [kind, attack, speed, traction, unique, stage]);
  // Measured as it stands there, which is a frame later: booms are parked and ropes hauled in by
  // the first tick of the clock.
  const unmeasured = useRef(2);
  useLayoutEffect(() => {
    unmeasured.current = 2;
    invalidate();
  }, [kind, attack, speed, traction, unique, stage, invalidate]);

  useFrame((_, delta) => {
    if (!turntable.current || !body.current) return;
    if (unmeasured.current) {
      if (--unmeasured.current) invalidate();
      else {
        // At rest, whatever the drop is doing to it.
        body.current.scale.setScalar(1);
        body.current.position.y = 0;
        body.current.visible = true;
        stage.current.hull = measureHull(body.current);
      }
    }
    // Nobody knows yet from where to look at it.
    body.current.visible = !!stage.current.hull;
    const now = time.current;
    const dt = Math.min(delta, 1 / 30);
    now.sway += dt;
    const target = stage.current.base + (still ? 0 : Math.sin(now.sway * 0.32) * SWAY);
    now.angle += (target - now.angle) * (still ? 1 : -Math.expm1(-9 * dt));
    turntable.current.rotation.y = now.angle;
    now.drop += dt;
    const pose = dropPose(still ? Infinity : now.drop);
    landed.current = pose.landed;
    body.current.position.y = pose.height;
    const wide = 1 / Math.sqrt(pose.stretch);
    body.current.scale.set(wide, pose.stretch, wide);
  }, -2);
  return (
    <>
      <group ref={turntable}>
        <Plate texture={room.plate} deck={deck} />
        <group ref={body}>
          <VehicleModel key={kind} kind={kind} upgrades={upgrades} working={working} />
        </group>
      </group>
      <Grounding deck={deck} vehicle={body} hull={() => stage.current.hull} />
      <DustPuff glow={glow} age={landed} />
    </>
  );
}

/**
 * One shadow-casting key from high on the left, so that every form turns from light into shade, a
 * cool rim from the door and a warm kick opposite.
 */
function Lights({ stage }: { stage: RefObject<Stage> }) {
  const rich = useQuality() === 'high';
  const lights = useRef<Group>(null);
  const lit = useRef<Float32Array>(null);
  // The beams open just far enough for the vehicle: a crane needs far more than
  // a baler, and a tight pool is what makes the rest of the room fall away.
  useFrame(() => {
    const { hull } = stage.current;
    if (!hull || !lights.current || lit.current === hull) return;
    lit.current = hull;
    let top = 0,
      side = 0;
    for (let i = 0; i < hull.length; i += 3) {
      top = Math.max(top, hull[i + 1]);
      side = Math.max(side, Math.hypot(hull[i], hull[i + 2]));
    }
    const radius = Math.hypot(side, top / 2) * 1.42;
    for (const light of lights.current.children as SpotLight[]) {
      light.target.position.set(0, top / 2, 0);
      light.target.updateMatrixWorld();
      light.angle = Math.atan(radius / light.position.distanceTo(light.target.position));
    }
  }, -1);
  return (
    <>
      <hemisphereLight args={['#bccfff', '#c98a62', 0.62]} />
      <group ref={lights}>
        <spotLight
          position={[-13, 17, 12.5]}
          penumbra={1}
          decay={0}
          intensity={10.4}
          color="#ffe9c6"
          castShadow={rich}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0002}
          shadow-normalBias={0.02}
          shadow-radius={5}
          shadow-camera-near={14}
          shadow-camera-far={40}
        />
        <spotLight
          position={[-9.5, 10.5, -10.5]}
          penumbra={0.7}
          decay={0}
          intensity={33}
          color="#a5d2ff"
        />
        <spotLight
          position={[10.5, 7.5, -8.4]}
          penumbra={0.7}
          decay={0}
          intensity={27}
          color="#ffd39a"
        />
      </group>
    </>
  );
}

export interface SceneProps {
  room: Room;
  kind: VehicleKind;
  upgrades?: VehicleUpgrades;
  working: boolean;
  still: boolean;
  /** The vehicle falls onto the stand instead of standing there already. */
  drop: boolean;
  /** Counts how often the garage was opened. Every time starts from the same view. */
  visit: number;
  shift: number;
  free?: FreeArea;
  /** Low: drawn without the finishing pass. */
  quality?: Quality;
  /** Stands in for the vehicle while the garage is prepared. */
  rehearsal?: ReactNode;
}

/** Everything inside the canvas. It outlives the screen, see `showroom-studio`. */
export function ShowroomScene({
  shift,
  free,
  rehearsal,
  quality = 'high',
  ...vehicle
}: SceneProps) {
  const { kind, still, visit, room } = vehicle;
  const width = useThree((state) => state.size.width);
  const pad = 32;
  const area = free ?? {
    left: pad + Math.max(0, -shift) * 2 * width,
    right: pad + Math.max(0, shift) * 2 * width,
    top: pad,
    bottom: pad,
  };
  const stage = useRef<Stage>({ hull: null, base: HERO_ANGLE[kind], pitch: PITCH, zoom: 1 });
  useLayoutEffect(() => {
    stage.current.pitch = PITCH;
  }, [visit]);
  const deck = useMemo(newDeck, []);
  const glow = useMemo(glowTexture, []);
  useEffect(() => () => glow.dispose(), [glow]);
  // The vehicle and the stand are sharp, the far wall a little less.
  const camera = useThree((state) => state.camera);
  const scene = useThree((state) => state.scene);
  const develop = useMemo(() => {
    const look: Look = { ...GARAGE, focus: [0, 0.1, 1, 2] };
    return () => {
      const far = camera.position.length();
      look.focus![2] = far + 2.8;
      look.focus![3] = far + 8.6;
      if (scene.fog instanceof Fog) {
        // Air gathers behind the stand, never in front of it.
        scene.fog.near = far + 1.2;
        scene.fog.far = far + 17;
      }
      return look;
    };
  }, [camera, scene]);
  return (
    <QualityContext.Provider value={quality}>
      <PerspectiveCamera makeDefault fov={30} position={[0, 3, 12]} near={0.5} far={70} />
      <CameraRig stage={stage} free={area} still={still} />
      <color attach="background" args={['#2b3450']} />
      <fog attach="fog" args={['#33405f', 14, 48]} />
      <Lights stage={stage} />
      <group position={[0, FLOOR, 0]}>
        <primitive object={room.set} dispose={null} />
        <LightShafts glow={glow} />
        <Motes glow={glow} still={still} />
      </group>
      {rehearsal ? (
        <>
          <Plate texture={room.plate} deck={deck} />
          <Puffs glow={glow} />
          {rehearsal}
        </>
      ) : (
        <VehicleStand {...vehicle} stage={stage} glow={glow} deck={deck} />
      )}
      <Vignette free={area} />
      <Picture look={develop} />
    </QualityContext.Provider>
  );
}
