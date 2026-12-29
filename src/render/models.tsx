import { memo, useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  type BufferGeometry,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Group,
} from 'three';
import { stepRotor, toolPulse } from './tool-motion';
import { type VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { angleDifference } from '../sim/vehicle-motion';
import { Box, Paint } from './vehicle-parts';
import { Rod } from './construction-parts';
import { gun } from './equipment';
export { Box } from './vehicle-parts';
import { STOCK_UPGRADES, vehicleAppearance, type VehicleUpgrades } from './vehicle-appearance';
import { ChassisUpgrades, TractionUpgrades } from './vehicle-upgrades';
import { Wheel, Track } from './RunningGear';
import { VehicleCab } from './VehicleCab';
import { groundTexture, vehicleReflections } from './vehicle-finishes';
import { StaticBatch } from './StaticBatch';
import { ConstructionTools, PARKED_BOOM } from './construction-tools';
import { FarmTools } from './farm-tools';
import { EngineDeck, Frame } from './VehicleBody';
import { bale } from './dressing';
import { useQuality } from './motion';
import { PropKit } from './prop-kit';
import { vehicleBounds } from './vehicle-bounds';
import { rearView } from './cab-depth';
import type { VehicleScales } from './vehicle-scale';
import { propPaint } from './surface-paint';
const MIN_SHADOW_RADIUS = 0.15;
export const VehicleModel = memo(function VehicleModel({
  kind,
  working = false,
  preview = false,
  grounded = false,
  vehicle,
  sim,
  interpolation,
  upgrades,
  cockpit = false,
  scales,
  onShow = !vehicle,
  active = true,
}: {
  kind: VehicleKind;
  upgrades?: VehicleUpgrades;
  working?: boolean;
  preview?: boolean;
  grounded?: boolean;
  vehicle?: SimVehicle;
  sim?: SimView;
  interpolation?: { current: number };
  cockpit?: boolean;
  /** Only the other vehicles seen through a windscreen need to fit the live arena. */
  scales?: VehicleScales;
  /** It stands still to be looked at. Without a vehicle in play that is what it is for. */
  onShow?: boolean;
  /** False while tucked away inside `CloseUp`: skips per-frame rig animation. */
  active?: boolean;
}) {
  const lastTime = useRef<number | null>(null);
  const rotor = useRef({ speed: 0, angle: 0 });
  const tool = useRef<Group>(null),
    reel = useRef<Group>(null),
    chassis = useRef<Group>(null),
    upper = useRef<Group>(null),
    outriggers = useRef<Group>(null),
    root = useRef<Group>(null);
  const u = upgrades ?? vehicle?.upgrades;
  const appearance = vehicleAppearance(kind, u);
  const tiers = u ?? STOCK_UPGRADES;
  const c = appearance.paint;
  const farm = kind !== 'excavator' && kind !== 'crane' && kind !== 'bulldozer';
  const slew = kind === 'excavator' || kind === 'crane';
  const toolProps = {
    kind,
    c,
    tiers,
    appearance,
    tool,
    reel,
    upper,
    cockpit,
    sim,
    vehicle,
    interpolation,
    working,
    onShow,
  };
  const deps = [kind, cockpit, tiers.attack, tiers.speed, tiers.traction, tiers.unique];
  useLayoutEffect(() => {
    if (scales && vehicle && root.current)
      return scales.register(vehicle.id, vehicleBounds(kind, root.current, tool.current));
  }, [scales, vehicle?.id, ...deps]);
  // Shadows of bolts, lamps and trim are a few pixels wide but each one is an
  // extra draw in the shadow pass. Only parts larger than this cast shadows.
  useLayoutEffect(() => {
    const scale = new Vector3();
    root.current?.updateWorldMatrix(true, true);
    root.current?.traverseVisible((object) => {
      if (object instanceof Mesh && object.material instanceof MeshStandardMaterial) {
        object.material.envMap = vehicleReflections();
        object.material.envMapIntensity = 0.83;
      }
      if (!(object instanceof Mesh) || object instanceof InstancedMesh || !object.castShadow)
        return;
      object.geometry.computeBoundingSphere();
      object.getWorldScale(scale);
      const radius = object.geometry.boundingSphere!.radius * Math.max(scale.x, scale.y, scale.z);
      if (radius < MIN_SHADOW_RADIUS) object.castShadow = false;
    });
    if (cockpit && root.current) return rearView(root.current);
  }, deps);
  useFrame(({ clock, frameloop }) => {
    if (!active) return;
    const alpha = interpolation?.current ?? 1;
    const t = sim ? sim.effectTick / 60 : frameloop === 'demand' ? 0 : clock.elapsedTime;
    const cycle = kind === 'baler' ? 45 : kind === 'sprayer' ? 20 : 60;
    const age =
      sim && vehicle ? sim.effectTick - vehicle.firedTick : working ? (t * 60) % cycle : -1;
    const kick = toolPulse(kind, age);
    const attacking = vehicle ? vehicle.state === 'attacking' : working;
    const headerPowered = kind === 'harvester' && !!vehicle && sim?.driverId === vehicle.id;
    const travel = vehicle ? vehicle.ptravel + (vehicle.travel - vehicle.ptravel) * alpha : 0;
    const elapsed = Math.max(0, t - (lastTime.current ?? t));
    lastTime.current = t;
    if (outriggers.current) {
      const deployed = !vehicle || vehicle.state === 'attacking';
      const extension = outriggers.current.scale.x;
      const next = extension + ((deployed ? 1 : 0.55) - extension) * -Math.expm1(-8 * elapsed);
      outriggers.current.scale.x = next;
      outriggers.current.position.y = 1 - next;
    }
    if (reel.current) {
      const target =
        kind === 'blower'
          ? attacking
            ? 28
            : 5
          : kind === 'mixer'
            ? attacking
              ? 2.8
              : 0.6
            : attacking || headerPowered
              ? 18
              : (vehicle?.speed ?? 0) * 3;
      stepRotor(rotor.current, target, elapsed);
      const axis = kind === 'blower' || kind === 'mixer' ? 'z' : 'x';
      reel.current.rotation[axis] = rotor.current.angle;
    }
    if (tool.current) {
      if (kind === 'baler') {
        const returnTime = Math.max(0, 1 - age / 11);
        tool.current.position.z = -kick * 0.18 - (vehicle?.pressRetraction ?? 0) * returnTime;
      } else if (kind === 'mixer') tool.current.position.z = -kick * 0.18;
      else if (kind === 'excavator') tool.current.rotation.x = kick * 0.24;
      else if (kind === 'crane')
        tool.current.rotation.x = -kick * 0.17 + (vehicle ? 0 : PARKED_BOOM);
      else if (kind === 'bulldozer') tool.current.rotation.x = kick * 0.16;
      else tool.current.rotation.x = -kick * 0.12;
    }
    if (upper.current && vehicle) {
      // The slew ring aims the boom independently of the crawler undercarriage.
      const heading = vehicle.pangle + angleDifference(vehicle.angle, vehicle.pangle) * alpha;
      const aim =
        vehicle.ptoolAngle + angleDifference(vehicle.toolAngle, vehicle.ptoolAngle) * alpha;
      upper.current.rotation.y = angleDifference(aim, heading);
    }
    if (chassis.current) {
      chassis.current.rotation.x = vehicle
        ? vehicle.ppitch + (vehicle.pitch - vehicle.ppitch) * alpha - kick * 0.024
        : -kick * 0.024;
      chassis.current.rotation.z = vehicle
        ? vehicle.proll + (vehicle.roll - vehicle.proll) * alpha
        : 0;
      const speed = vehicle ? Math.abs(vehicle.speed) : 0;
      chassis.current.position.y =
        Math.sin(travel * 8) * Math.min(0.025, speed * 0.004) - kick * 0.036;
    }
  });
  return (
    <group ref={root}>
      {(grounded || preview) && (
        <mesh
          position={[0, preview ? 0.046 : 0.057, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
        >
          <planeGeometry args={[3.2, 3.2]} />
          <meshBasicMaterial
            transparent
            map={groundTexture(farm)}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}
      {farm
        ? [-0.91, 0.91].map((x) => (
            <group key={x}>
              <Wheel
                paint={c}
                kind={kind}
                x={x}
                z={0.75}
                big
                r={appearance.wheels.front}
                traction={tiers.traction}
                steering={kind !== 'harvester'}
                vehicle={vehicle}
                interpolation={interpolation}
              />
              <Wheel
                paint={c}
                kind={kind}
                x={x}
                z={-0.72}
                r={appearance.wheels.rear}
                traction={tiers.traction}
                steering={kind === 'harvester'}
                rear
                vehicle={vehicle}
                interpolation={interpolation}
              />
            </group>
          ))
        : [-0.82, 0.82].map((x) => (
            <Track
              paint={c}
              kind={kind}
              key={x}
              x={x}
              vehicle={vehicle}
              interpolation={interpolation}
              traction={tiers.traction}
            />
          ))}
      <StaticBatch deps={deps} articulated>
        <TractionUpgrades kind={kind} tier={tiers.traction} paint={c} />
        {kind === 'crane' && tiers.unique >= 5 && (
          <group userData={{ dynamic: true }} ref={outriggers} name="specialist-tower-outriggers">
            {[-1, 1].map((side) => (
              <group key={side}>
                <Paint position={[side * 1.0, 0.55, 0]} size={[0.8, 0.26, 0.32]} color={gun} />
                <Paint position={[side * 1.5, 0.55, 0]} size={[0.9, 0.17, 0.22]} color={c} />
                <Paint position={[side * 1.42, 0.55, 0]} size={[0.09, 0.3, 0.36]} color="#56cadd" />
                <Rod
                  from={[side * 1.9, 0.72, 0]}
                  to={[side * 1.9, 0.38, 0]}
                  radius={0.1}
                  color={gun}
                />
                <Rod
                  from={[side * 1.9, 0.4, 0]}
                  to={[side * 1.9, 0.12, 0]}
                  radius={0.06}
                  color="#d3dce0"
                />
                <Paint position={[side * 1.9, 0.07, 0]} size={[0.5, 0.09, 0.56]} color={gun} />
                <Paint position={[side * 1.9, 0.12, 0]} size={[0.24, 0.06, 0.26]} color="#56cadd" />
              </group>
            ))}
          </group>
        )}
        <group ref={chassis} userData={{ dynamic: true }}>
          <Frame
            kind={kind}
            vehicle={vehicle}
            sim={sim}
            farm={farm}
            paint={c}
            wheels={appearance.wheels}
          />
          <group ref={slew ? upper : undefined} userData={{ dynamic: slew }}>
            <ChassisUpgrades kind={kind} upgrades={tiers} paint={c} cockpit={cockpit} />
            <EngineDeck
              kind={kind}
              paint={c}
              speedTier={tiers.speed}
              vehicle={vehicle}
              sim={sim}
              cockpit={cockpit}
            />
            {!cockpit && <VehicleCab kind={kind} paint={c} sim={sim} vehicle={vehicle} />}
            <FarmTools {...toolProps} />
            <ConstructionTools {...toolProps} />
          </group>
        </group>
      </StaticBatch>
      {preview && (
        <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[3.5, 64]} />
          <meshStandardMaterial color="#e8d5aa" />
        </mesh>
      )}
    </group>
  );
});
// One unit bale with its ties, stretched to size: a draw call each instead of eight.
let baleShape: BufferGeometry | null = null;
function baleGeometry() {
  if (baleShape) return baleShape;
  const kit = new PropKit(23);
  bale(kit, 0, 0, 0, 1.4, 0.9, 1);
  return (baleShape = kit.build());
}
export function Hay({
  x,
  z,
  w = 1.4,
  d = 1,
  h = 0.9,
}: {
  x: number;
  z: number;
  w?: number;
  d?: number;
  h?: number;
}) {
  return (
    <mesh
      position={[x, 0, z]}
      scale={[w / 1.4, h / 0.9, d]}
      geometry={baleGeometry()}
      material={propPaint(useQuality() === 'high')}
      castShadow
      receiveShadow
    />
  );
}
