import { memo, Suspense, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Group, Object3D, OrthographicCamera, Plane, Vector2, Vector3 } from 'three';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import { arenaFor, footprint, type Run, type VehicleKind } from '../sim/data';
import { angleDifference } from '../sim/vehicle-motion';
import type { Bale } from '../sim/engine';
import { vehicleStats } from '../sim/capabilities';
import type { SimView } from '../ui/sim-client';
import { Box, Hay, VehicleModel } from './models';
import { OverviewVehicle } from './OverviewVehicle';
import { markOf } from './crowd';
import { Countryside, Hills } from './Countryside';
import { Debris } from './Debris';
import { DAY, LATE, SkyDome } from './SkyDome';
import { cornerAt } from './corner';
import { HeldVehicle } from './HeldVehicle';
import { CinematicStage, type Cinematic } from './finale-stage';
import { ArenaTerrain } from './ArenaTerrain';
import { SurfacePatches } from './SurfacePatches';
import { Surroundings } from './Surroundings';
import { CombatEffects } from './CombatEffects';
import { Projectiles } from './Projectiles';
import { ImpactWords } from './ImpactWords';
import { DriverCamera } from './DriverCamera';
import { Cockpit } from './Cockpit';
import { CockpitEffects, withoutDriver } from './CockpitEffects';
import { CockpitScenery } from './CockpitScenery';
import { DriverRig } from './driver-rig';
import { CabView } from './cab-view';
import { BalloonInstances, GatePreview } from './Balloons';
import { Lighting, RushDusk } from './Lighting';
import { CalmContext, QualityContext, useCalm, useQuality, type Quality } from './motion';
import { ContactShadows } from './ContactShadows';
import { DRIVING, OVERVIEW, Picture, type Look } from './Picture';
import { ArrivalFx } from './ArrivalFx';
import { Arrivals } from './arrival';
import { ScreenPoints } from './screen-point';
import {
  Action,
  AHEAD,
  ELEVATION,
  findAction,
  FollowCamera,
  type ClearZone,
  type Stage,
} from './follow-camera';
import { VehicleScales, type Held } from './vehicle-scale';
import { FRAME } from './fleet-map';
import { FleetOutline, VehicleOutlines } from './VehicleOutlines';
import './shadow-edges';
import { FleetTags } from './FleetTags';
import { AimFx, gustWay, noAim } from './AimFx';
import { ConditionFx } from './ConditionFx';
import { canSwitchDriverSide, driverSide, type DriverInput } from '../sim/vehicle-pilot';
/** Screen edges covered by interface, in CSS pixels. The arena is framed in what is left. */
export interface SafeArea {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** The panels themselves, for a camera that lets the arena run on between them. */
  zones?: ClearZone[];
}
interface Props {
  safeArea?: SafeArea;
  /** Films the title or the victory on a set of its own. `true` means the title. */
  cinematic?: boolean | Cinematic;
  /** The vehicle in front in the victory picture. */
  heroId?: number;
  run: Run;
  sim: SimView | null;
  phase: string;
  selected: number | null;
  placementId: number | null;
  shopKind: VehicleKind;
  grid: boolean;
  rotation: number;
  zoom: number;
  onPlace: (x: number, z: number) => void;
  onVehicle: (id: number) => void;
  onVehicleHover: (id: number | null) => void;
  onPoint: (x: number, z: number) => void;
  onGust: (dx: number, dz: number) => void;
  armed: string | null;
  interpolation: { current: number };
  driverId: number | null;
  driverInput: { current: DriverInput };
  driverFocus: { current: boolean };
  /** Vehicle whose targets stand out while the others dim. Defaults to `selected` in a round. */
  highlightVehicle?: number | null;
  /** Fewer, steadier effects, as with the system's reduced motion setting. */
  calm?: boolean;
  /** Camera shake on pops. On unless told otherwise; calm turns it off too. */
  shake?: boolean;
  /** Lets the overview lean toward the fight in a round, until the player pans or zooms. */
  follow?: boolean;
  /** Low: no real-time shadows, fewer particles and props, one pixel per CSS pixel. */
  quality?: Quality;
  /** Stops rendering while something else covers the whole arena. */
  frozen?: boolean;
}
/** Metres above the floor that always stay in the free part of the screen. */
const AIR = 3.5;
function CameraRig({
  rotation,
  zoom,
  width,
  depth,
  sim,
  driving,
  safeArea,
  shaking,
  follow,
  round,
}: {
  safeArea?: SafeArea;
  shaking: boolean;
  follow: boolean;
  round: boolean;
  rotation: number;
  zoom: number;
  width: number;
  depth: number;
  sim: SimView | null;
  driving: boolean;
}) {
  const controls = useRef<OrbitControlsType>(null);
  const activeCamera = useThree((state) => state.camera);
  // Keep the overview controls attached to their camera so a seat change retains pan.
  const overviewCamera = useRef(activeCamera);
  const seenPops = useRef(0),
    shake = useRef(0),
    previousSim = useRef(sim),
    time = useRef(0);
  const offset = useRef({ x: 0, y: 0 });
  const settled = useRef(false);
  const turn = useRef(rotation),
    framed = useRef(0);
  const focus = useMemo(() => new Vector3(), []);
  const reduceMotion = useCalm();
  const lean = useMemo(() => new FollowCamera(), []);
  const watch = useRef({ since: 0, zoom, x: 0, z: 0 });
  const action = useMemo(() => new Action(), []),
    soon = useMemo(() => new Action(), []);
  const following = follow && round && !reduceMotion && sim !== null;
  useFrame(({ camera, size }, delta) => {
    if (driving) return;
    time.current += delta;
    // Glide between framings at any frame rate, but open on the final one.
    const glide = settled.current ? 1 - Math.exp(-Math.min(delta, 0.1) * 6) : 1;
    if (sim !== previousSim.current) {
      previousSim.current = sim;
      seenPops.current = sim?.pops ?? 0;
      shake.current = 0;
    }
    if (sim && sim.pops > seenPops.current) {
      shake.current =
        reduceMotion || !shaking ? 0 : Math.min(0.38, 0.1 + (sim.pops - seenPops.current) * 0.035);
      seenPops.current = sim.pops;
    }
    shake.current = Math.max(0, shake.current - delta * 1.5);
    if (controls.current) {
      const angle = Math.PI / 4 + (rotation * Math.PI) / 2;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      // Only a turn of the view glides here, the short way round. The camera itself keeps up
      // with its focus: being late behind it would make the picture sway.
      const quarters = rotation - turn.current;
      turn.current += (quarters - 4 * Math.round(quarters / 4)) * glide;
      const facing = Math.PI / 4 + (turn.current * Math.PI) / 2;
      const [s, k] = [Math.sin(facing), Math.cos(facing)];
      // The lean toward the fight is added to the player's own pan.
      const [aside, up] = [lean.right.value, lean.up.value];
      const lie = Math.sin(ELEVATION) * up;
      focus
        .set(k * aside - s * lie, Math.cos(ELEVATION) * up, -s * aside - k * lie)
        .add(controls.current.target);
      camera.position.set(s * 35, 30, k * 35).add(focus);
      camera.position.x += Math.sin(time.current * 83) * shake.current;
      camera.position.z += Math.cos(time.current * 71) * shake.current;
      camera.lookAt(focus);
      const c = camera as OrthographicCamera;
      const across = Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * depth;
      const along = Math.abs(Math.sin(angle)) * width + Math.abs(Math.cos(angle)) * depth;
      const { left, right, top, bottom } = safeArea ?? { left: 60, right: 60, top: 72, bottom: 72 };
      // The floor from tip to tip, plus the air above it that walls and balloons take up.
      const air = AIR * Math.cos(ELEVATION);
      const tall = along * Math.sin(ELEVATION) + air;
      const base = Math.min(
        Math.max(250, size.width - left - right) / across,
        Math.max(240, size.height - top - bottom) / tall,
      );
      const rushZoom = !reduceMotion && sim?.rhythm.active(sim.tick) ? 1.035 : 1;
      const seen = watch.current,
        pan = controls.current.target;
      const moved = Math.hypot(pan.x - seen.x, pan.z - seen.z) > 0.01 || zoom !== seen.zoom;
      seen.x = pan.x;
      seen.z = pan.z;
      seen.zoom = zoom;
      if (!following) lean.release();
      else if (moved) lean.hold();
      else if ((seen.since += delta) > 0.2) {
        const stage: Stage = {
          width: size.width,
          height: size.height,
          x: (size.width + left - right) / 2,
          y: (size.height + top - bottom) / 2,
          scale: zoom * base * rushZoom,
          sink: air / 2,
          right: pan.x * cos - pan.z * sin,
          up: -(pan.x * sin + pan.z * cos) * Math.sin(ELEVATION),
          arenaWidth: across / 2,
          arenaHeight: tall / 2,
          zones: safeArea?.zones ?? [
            { edge: 'top', align: 'left', width: left, depth: Infinity },
            { edge: 'top', align: 'right', width: right, depth: Infinity },
            { edge: 'top', align: 'center', width: size.width, depth: top },
            { edge: 'bottom', align: 'center', width: size.width, depth: bottom },
          ],
        };
        const busy = findAction(sim, angle, action);
        if (busy) findAction(sim, angle, soon, AHEAD);
        lean.look(busy ? action : null, stage, seen.since, busy ? soon : null);
        seen.since = 0;
      }
      lean.step(Math.min(delta, 0.1));
      // Slide the picture, not the world: panning and raycasts keep working.
      const shiftX = (right - left) / 2,
        shiftY = (bottom - top) / 2 - (c.zoom * air) / 2;
      offset.current.x += (shiftX - offset.current.x) * glide;
      offset.current.y += (shiftY - offset.current.y) * glide;
      c.setViewOffset(
        size.width,
        size.height,
        offset.current.x,
        offset.current.y,
        size.width,
        size.height,
      );
      framed.current += (zoom * base * rushZoom - framed.current) * glide;
      c.zoom = framed.current * lean.zoom.value;
      settled.current = true;
      c.updateProjectionMatrix();
      // Whatever is placed on the screen this frame needs this frame's camera.
      c.updateMatrixWorld();
    }
  });
  return (
    <OrbitControls
      camera={overviewCamera.current}
      enabled={!driving}
      ref={controls}
      enableRotate={false}
      enablePan
      enableZoom={false}
      target={[0, 0, 0]}
      maxPolarAngle={Math.PI / 2}
    />
  );
}
/** Seen from above, the land around the arena steps back so the arena leads. */
function Spotlight({ width, depth }: { width: number; depth: number }) {
  const uniforms = useMemo(() => ({ extent: { value: new Vector2(width / 2, depth / 2) } }), []);
  uniforms.extent.value.set(width / 2, depth / 2);
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[width / 2, 0, depth / 2]}
      raycast={() => null}
      frustumCulled={false}
    >
      <planeGeometry args={[420, 420]} />
      <shaderMaterial
        transparent
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        uniforms={uniforms}
        vertexShader={`varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
        fragmentShader={`uniform vec2 extent; varying vec2 at;
          void main() {
            float d = length(max(abs(at) - extent, 0.0));
            gl_FragColor = vec4(0.03, 0.12, 0.16, smoothstep(10.0, 44.0, d) * 0.08);
          }`}
      />
    </mesh>
  );
}
/** Keeps the pointer from looking into a group that is not drawn. */
const skip = () => false as unknown as void;
const look = Object3D.prototype.raycast;
/**
 * Holds the detailed model of a vehicle, which only the driver's view shows. From above it
 * is drawn for a few frames as a speck inside the simple one, so that whoever takes a seat
 * later does not wait for shapes and shaders, and then rests.
 */
function CloseUp({ shown, children }: { shown: boolean; children: ReactNode }) {
  const ref = useRef<Group>(null),
    drawn = useRef(0);
  useFrame(() => {
    if (!ref.current) return;
    const warming = !shown && drawn.current < 3;
    if (warming) drawn.current++;
    ref.current.visible = shown || warming;
    ref.current.scale.setScalar(warming ? 0.001 : 1);
  });
  return (
    <group ref={ref} raycast={shown ? look : skip}>
      {children}
    </group>
  );
}
function ActiveVehicle({
  sim,
  id,
  selected,
  through,
  onClick,
  onHover,
  interpolation,
  cockpit,
  overview,
  rich,
  scales,
  outline,
  input,
  rig,
}: {
  /** Seen from above, where broad shapes read better than fine ones. */
  overview: boolean;
  rich: boolean;
  outline: FleetOutline;
  scales: VehicleScales;
  input: { current: DriverInput };
  rig: DriverRig;
  sim: SimView;
  id: number;
  selected: boolean;
  /** Something is aimed at the floor, so the pointer looks through the vehicle. */
  through: boolean;
  onClick: () => void;
  onHover: Props['onVehicleHover'];
  interpolation: { current: number };
  cockpit: boolean;
}) {
  const ref = useRef<Group>(null),
    model = useRef<Group>(null),
    toy = useRef<Group>(null),
    cab = useRef<Group>(null);
  const v = sim.vehicles.find((v) => v.id === id)!;
  useLayoutEffect(() => {
    outline.models.set(id, toy.current!);
    return () => void outline.models.delete(id);
  }, [outline, id]);
  // The cab shows the way ahead. The tail tool is seen on the vehicle itself.
  const switches = cockpit && canSwitchDriverSide(v);
  useFrame(() => model.current?.scale.setScalar(scales.get(id)), FRAME.size);
  useFrame(() => {
    if (cockpit && model.current && cab.current) {
      const rear = driverSide(v, input.current) === 'rear';
      model.current.visible = rear;
      cab.current.visible = !rear;
    } else if (model.current) model.current.visible = true;
    if (ref.current) {
      ref.current.position.set(
        v.px + (v.x - v.px) * interpolation.current,
        0,
        v.pz + (v.z - v.pz) * interpolation.current,
      );
      ref.current.rotation.y =
        v.pangle + angleDifference(v.angle, v.pangle) * interpolation.current;
    }
  });
  return (
    <group
      ref={ref}
      onPointerOver={(e) => {
        if (through) return;
        e.stopPropagation();
        onHover(v.id);
      }}
      onPointerOut={() => onHover(null)}
      onClick={(e) => {
        if (through) return;
        e.stopPropagation();
        onClick();
      }}
    >
      <group ref={model}>
        <group ref={toy} visible={overview} raycast={overview ? look : skip}>
          <OverviewVehicle
            kind={v.kind}
            vehicle={v}
            sim={sim}
            interpolation={interpolation}
            scales={overview ? scales : undefined}
            mark={markOf(sim.vehicles, id)}
          />
        </group>
        {(!overview || rich) && (
          <CloseUp shown={!overview}>
            {(!cockpit || switches) && (
              <VehicleModel
                kind={v.kind}
                vehicle={v}
                sim={sim}
                interpolation={interpolation}
                cockpit={cockpit}
                active={!overview}
                scales={!overview && !cockpit ? scales : undefined}
              />
            )}
          </CloseUp>
        )}
      </group>
      {cockpit && (
        <group ref={cab}>
          <Cockpit vehicle={v} sim={sim} input={input} rig={rig} />
        </group>
      )}
      {selected && !cockpit && (
        <Selection range={vehicleStats(v, { ...sim.run, tick: sim.tick }).range} />
      )}
      {v.state === 'stuck' && (
        <group position={[0, 3, 0]}>
          <Box size={[0.15, 0.45, 0.15]} color="#edb766" />
          <Box position={[0, -0.4, 0]} size={[0.15, 0.15, 0.15]} color="#edb766" />
        </group>
      )}
    </group>
  );
}
/** Draws a parked vehicle at its overview size; what is said about its reach stays true. */
function Sized({
  scales,
  outline,
  id,
  children,
}: {
  scales: VehicleScales;
  outline: FleetOutline;
  id: number;
  children: ReactNode;
}) {
  const ref = useRef<Group>(null);
  useLayoutEffect(() => {
    outline.models.set(id, ref.current!);
    return () => void outline.models.delete(id);
  }, [outline, id]);
  useFrame(() => ref.current?.scale.setScalar(scales.get(id)), FRAME.size);
  return <group ref={ref}>{children}</group>;
}
function LiveHay({ bale }: { bale: Bale }) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    if (!ref.current) return;
    ref.current.position.set(bale.x, 0, bale.z);
    ref.current.scale.y = 0.6 + 0.4 * (bale.integrity ?? 1);
  });
  return (
    <group ref={ref}>
      <Hay x={0} z={0} w={bale.w} d={bale.d} h={bale.h} />
    </group>
  );
}
function Selection({ range = 3, color = '#fff6e2' }: { range?: number; color?: string }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
      <ringGeometry args={[range - 0.1, range, 72]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} depthWrite={false} />
    </mesh>
  );
}
const FLOOR = new Plane(new Vector3(0, 1, 0), 0);
function Scene(props: Props) {
  const { run, sim, phase, selected, shopKind, grid, armed } = props;
  const a = useMemo(
    () => arenaFor(run.arena, run.round, run.seed, run.mode),
    [run.arena, run.round, run.seed, run.mode],
  );
  const overview = props.driverId === null;
  const rich = useQuality() === 'high';
  const scales = useMemo(() => new VehicleScales(), []);
  const outline = useMemo(() => new FleetOutline(), []);
  const rig = useMemo(() => new DriverRig(), [props.driverId]);
  const cab = useMemo(
    () => (props.driverId === null ? null : new CabView(props.driverId, props.driverInput, rig)),
    [props.driverId, props.driverInput, rig],
  );
  const arrivals = useMemo(() => new Arrivals(), []);
  const live = phase === 'round' || phase === 'summary';
  const driver = overview ? undefined : sim?.vehicles.find((v) => v.id === props.driverId);
  // What the driver's own tool does is drawn for the cab, see CockpitEffects.
  const others = useMemo(
    () => (sim && props.driverId !== null ? withoutDriver(sim, props.driverId) : null),
    [sim, props.driverId],
  );
  // The driver's own vehicle is always selected; do not dim the view from its cab.
  const highlight =
    props.highlightVehicle !== undefined
      ? props.highlightVehicle
      : phase === 'round' && overview
        ? selected
        : null;
  const [hover, setHover] = useState<[number, number] | null>(null);
  const aim = useRef(noAim());
  if (aim.current.armed !== armed) aim.current = { ...aim.current, armed, from: null };
  const vehicle = run.fleet.find((v) => v.id === props.placementId);
  const placed = useMemo(() => run.fleet.filter((v) => v.placed), [run.fleet]);
  const held = useRef<Held | null>(null);
  const carried = phase === 'setup' && vehicle && hover ? vehicle : null;
  const shown = useMemo(
    () => (carried && !carried.placed ? [...placed, carried] : placed),
    [placed, carried],
  );
  /** Where the pointer is on the floor, in metres, also while a drag leaves the arena. */
  const point = (e: ThreeEvent<PointerEvent | MouseEvent>): [number, number] => {
    const at = e.ray.intersectPlane(FLOOR, new Vector3()) ?? e.point;
    return [at.x + a.width / 2, at.z + a.depth / 2];
  };
  const look = useMemo<Look>(
    () => ({ ...(overview ? OVERVIEW : DRIVING), sharp: [a.width / 2, a.depth / 2] }),
    [overview, a.width, a.depth],
  );
  return (
    <>
      <Picture look={look} />
      <color attach="background" args={['#b9d08d']} />
      {!overview && (
        <group userData={{ still: true }}>
          <SkyDome mood={a.kind === 'barn' ? DAY : LATE} />
        </group>
      )}
      {!overview && <Surroundings key={a.kind} />}
      <fog
        key={`${overview}${a.kind}`}
        attach="fog"
        args={
          overview ? ['#c6d98f', 72, 170] : [a.kind === 'barn' ? '#d5e6dd' : '#e9dcc2', 34, 235]
        }
      />
      <Lighting sim={sim} kind={a.kind} width={a.width} depth={a.depth} driven={!overview} />
      <CameraRig
        rotation={props.rotation}
        zoom={props.zoom}
        width={a.width}
        depth={a.depth}
        sim={sim}
        driving={props.driverId !== null}
        safeArea={props.safeArea}
        shaking={props.shake !== false}
        follow={!!props.follow}
        round={phase === 'round'}
      />
      {sim && props.driverId !== null && (
        <DriverCamera
          sim={sim}
          vehicleId={props.driverId}
          input={props.driverInput}
          focus={props.driverFocus}
          interpolation={props.interpolation}
          rig={rig}
        />
      )}
      <group position={[-a.width / 2, 0, -a.depth / 2]}>
        {overview && <Spotlight width={a.width} depth={a.depth} />}
        <group userData={{ still: true }}>
          <Countryside arena={a} close={!overview} />
          {!overview && <Hills arena={a} />}
          <CockpitScenery arena={a} above={overview} />
          <ArenaTerrain arena={a} grid={grid && phase === 'setup'} />
        </group>
        <ContactShadows
          sim={live ? sim : null}
          fleet={run.fleet}
          arena={a}
          interpolation={props.interpolation}
          scales={scales}
          driverId={props.driverId}
          held={held}
        />
        {!overview && rich && <Debris arena={a} />}
        <ScreenPoints arena={a} />
        <ArrivalFx arrivals={arrivals} fleet={run.fleet} placing={phase === 'setup'} />
        <SurfacePatches patches={a.surfaces ?? []} labels={overview} />
        <ConditionFx run={run} arena={a} sim={live ? sim : null} overview={overview} />
        {!(phase === 'round' || phase === 'summary') &&
          a.obstacles
            .filter((o) => o.loose)
            .map((o) => <Hay key={o.id} x={o.x} z={o.z} w={o.w} d={o.d} h={o.h} />)}
        {(phase === 'setup' || phase === 'countdown') && (
          <GatePreview
            run={run}
            fleetMap={outline.map}
            arena={a}
            chevrons={phase === 'setup'}
            overview={overview}
            highlight={props.highlightVehicle ?? null}
          />
        )}
        {phase === 'garage' && !run.fleet.some((v) => v.placed) && (
          <group position={[a.width / 2, 0, a.depth / 2]} rotation={[0, 0.25, 0]}>
            <VehicleModel kind={shopKind} preview />
          </group>
        )}
        {!(phase === 'round' || phase === 'summary') &&
          run.fleet
            .filter((v) => v.placed && v.id !== carried?.id)
            .map((v) => {
              const [w, d] = footprint(v);
              return (
                <group
                  key={v.id}
                  position={[v.x + w / 2, 0, v.z + d / 2]}
                  rotation={[0, v.rotation, 0]}
                  onPointerOver={(e) => {
                    if (props.placementId !== null) return;
                    e.stopPropagation();
                    if (phase === 'setup' && props.placementId === null) props.onVehicleHover(v.id);
                  }}
                  onPointerOut={() => props.onVehicleHover(null)}
                  onClick={(e) => {
                    // The spot under the pointer decides, not the vehicle in front of it.
                    if (props.placementId !== null) return;
                    e.stopPropagation();
                    props.onVehicle(v.id);
                  }}
                >
                  <Sized scales={scales} outline={outline} id={v.id}>
                    <OverviewVehicle
                      kind={v.kind}
                      upgrades={v.upgrades}
                      id={v.id}
                      arrivals={arrivals}
                      scales={scales}
                      mark={markOf(shown, v.id)}
                    />
                  </Sized>
                  {rich && (
                    <CloseUp shown={false}>
                      <VehicleModel kind={v.kind} upgrades={v.upgrades} active={false} />
                    </CloseUp>
                  )}
                  {v.id === selected && <Selection range={vehicleStats(v, run).range} />}
                </group>
              );
            })}
        {carried && hover && (
          <HeldVehicle
            vehicle={carried}
            at={hover}
            arena={a}
            fleet={run.fleet}
            outline={outline}
            held={held}
            scales={scales}
          >
            <Sized scales={scales} outline={outline} id={carried.id}>
              <OverviewVehicle
                kind={carried.kind}
                upgrades={carried.upgrades}
                id={carried.id}
                scales={scales}
                mark={markOf(shown, carried.id)}
                held
              />
            </Sized>
          </HeldVehicle>
        )}
        {sim && (phase === 'round' || phase === 'summary') && (
          <>
            <BalloonInstances
              sim={sim}
              interpolation={props.interpolation}
              overview={overview}
              highlight={highlight}
              cab={cab}
              fleetMap={outline.map}
              aim={aim}
            />
            {overview && armed && <AimFx aim={aim} sim={sim} arena={a} outline={outline} />}
            <CombatEffects sim={others ?? sim} overview={overview} />
            <Projectiles sim={sim} driverId={props.driverId} rig={rig} />
            <ImpactWords sim={sim} outline={outline} />
            {sim.vehicles.map((v) => (
              <ActiveVehicle
                key={v.id}
                sim={sim}
                id={v.id}
                interpolation={props.interpolation}
                selected={selected === v.id}
                through={armed === 'pitchfork' || armed === 'gust'}
                cockpit={props.driverId === v.id}
                overview={overview}
                rich={rich}
                scales={scales}
                outline={outline}
                input={props.driverInput}
                rig={rig}
                onClick={() => props.onVehicle(v.id)}
                onHover={(id) => {
                  aim.current.vehicle = id;
                  props.onVehicleHover(id);
                }}
              />
            ))}
            {overview && <RushDusk sim={sim} width={a.width} depth={a.depth} />}
            {driver && (
              <CockpitEffects
                sim={sim}
                vehicle={driver}
                input={props.driverInput}
                rig={rig}
                interpolation={props.interpolation}
              />
            )}
            {sim.bales.map((b) => (
              <LiveHay key={b.id} bale={b} />
            ))}
          </>
        )}
        {overview && (
          <VehicleOutlines
            fleet={sim && live ? sim.vehicles : shown}
            outline={outline}
            safeArea={props.safeArea}
          />
        )}
        {overview && (
          <FleetTags
            fleet={sim && live ? sim.vehicles : run.fleet}
            outline={outline}
            held={carried?.id}
          />
        )}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[a.width / 2, 0.06, a.depth / 2]}
          onPointerMove={(e) => {
            const [x, z] = point(e);
            Object.assign(aim.current, { x, z, on: true });
            if (phase !== 'setup' || !vehicle) return;
            const p = cornerAt(vehicle, x, z);
            setHover((previous) => (previous?.[0] === p[0] && previous[1] === p[1] ? previous : p));
          }}
          onPointerOut={() => {
            aim.current.on = false;
            setHover(null);
          }}
          onPointerDown={(e) => {
            if (armed !== 'gust' || e.button) return;
            const [x, z] = point(e);
            Object.assign(aim.current, { x, z, on: true, from: { x, z } });
            // The drag may end anywhere, also beside the arena.
            (e.target as Element).setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            const now = aim.current;
            if (armed !== 'gust' || !now.from) return;
            [now.x, now.z] = point(e);
            const way = gustWay(now);
            now.from = null;
            // A click without a drag has no direction, and would waste the gust.
            if (way) props.onGust(way.dx, way.dz);
          }}
          onPointerCancel={() => {
            aim.current.from = null;
          }}
          onClick={(e) => {
            if (armed === 'gust') return;
            const [x, z] = point(e);
            if (phase === 'setup') {
              if (vehicle) props.onPlace(...cornerAt(vehicle, x, z));
              else props.onPlace(Math.floor(x), Math.floor(z));
            }
            // The command adds half a cell.
            else if (armed) props.onPoint(x - 0.5, z - 0.5);
          }}
        >
          <planeGeometry args={[a.width, a.depth]} />
          {/* Only there to be pointed at. */}
          <meshBasicMaterial visible={false} />
        </mesh>
      </group>
    </>
  );
}
export const ArenaScene = memo(function ArenaScene(props: Props) {
  return (
    <Canvas
      frameloop={props.frozen ? 'never' : 'always'}
      shadows
      orthographic
      camera={{ position: [35, 30, 35], zoom: 25, near: -80, far: 320 }}
      dpr={props.quality === 'low' ? 1 : [1, 1.5]}
      // The stencil separates vehicle outlines and keeps loose effects off the fleet.
      gl={{ antialias: true, stencil: true }}
    >
      <Suspense fallback={null}>
        <CalmContext.Provider value={!!props.calm}>
          <QualityContext.Provider value={props.quality ?? 'high'}>
            {props.cinematic ? (
              <CinematicStage
                {...props}
                mode={props.cinematic === true ? 'title' : props.cinematic}
              />
            ) : (
              <Scene {...props} />
            )}
          </QualityContext.Provider>
        </CalmContext.Provider>
      </Suspense>
    </Canvas>
  );
});
