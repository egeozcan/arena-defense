import { memo, useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Mesh, Vector3, type Group, MeshStandardMaterial } from 'three';
import { stepRotor, toolPulse } from './tool-motion';
import { type VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { angleDifference } from '../sim/vehicle-motion';
import { Box, Paint, type Vec } from './vehicle-parts';
export { Box } from './vehicle-parts';
import { STOCK_UPGRADES, vehicleAppearance, type VehicleUpgrades } from './vehicle-appearance';
import { ChassisUpgrades, TractionUpgrades } from './vehicle-upgrades';
import { Wheel, Track } from './RunningGear';
import { VehicleCab } from './VehicleCab';
import { groundTexture, vehicleReflections } from './vehicle-finishes';
import { StaticBatch } from './StaticBatch';
import { ConstructionTools } from './construction-tools';
import { FarmTools } from './farm-tools';
import { EngineDeck, Frame } from './VehicleBody';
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
  };
  const deps = [kind, cockpit, tiers.attack, tiers.speed, tiers.traction, tiers.unique];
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
  }, deps);
  useFrame(({ clock, frameloop }) => {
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
      else if (kind === 'crane') tool.current.rotation.x = -kick * 0.17;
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
                tireScale={appearance.tireScale}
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
                tireScale={appearance.tireScale}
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
        <TractionUpgrades kind={kind} tier={tiers.traction} />
        {kind === 'crane' && tiers.unique >= 5 && (
          <group userData={{ dynamic: true }} ref={outriggers} name="specialist-tower-outriggers">
            {[-1, 1].map((side) => (
              <group key={side}>
                <Paint position={[side * 1.3, 0.55, 0]} size={[1.4, 0.2, 0.25]} color="#56cadd" />
                <Box position={[side * 1.9, 0.28, 0]} size={[0.17, 0.55, 0.17]} color="#304553" />
                <Paint position={[side * 1.9, 0.08, 0]} size={[0.55, 0.15, 0.65]} color="#56cadd" />
              </group>
            ))}
          </group>
        )}
        <group ref={chassis} userData={{ dynamic: true }}>
          <Frame
            vehicle={vehicle}
            sim={sim}
            farm={farm}
            paint={c}
            tireScale={appearance.tireScale}
          />
          <group ref={slew ? upper : undefined} userData={{ dynamic: slew }}>
            <ChassisUpgrades kind={kind} upgrades={tiers} />
            <EngineDeck kind={kind} paint={c} speedTier={tiers.speed} vehicle={vehicle} sim={sim} />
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
    <group position={[x, 0, z]}>
      <Box position={[0, h / 2, 0]} size={[w, h, d]} color="#e9b847" surface="hay" />
      {[-0.32, 0.32].map((k) => (
        <Box
          key={k}
          position={[k * w, h / 2 + 0.025, 0]}
          size={[0.05, h + 0.055, d + 0.035]}
          color="#b08231"
        />
      ))}
      {Array.from({ length: 5 }, (_, i) => (
        <Box
          key={i}
          position={[0, h * (0.12 + i * 0.17), d / 2 + 0.012]}
          size={[w * 0.88, 0.022, 0.016]}
          color={i % 2 ? '#f5d375' : '#d59d3b'}
        />
      ))}
    </group>
  );
}
export function Tree({ x, z, scale = 1 }: { x: number; z: number; scale?: number }) {
  return (
    <group position={[x, -0.85, z]} scale={scale}>
      <Box position={[0, 1.1, 0]} size={[0.32, 2.2, 0.32]} color="#785132" surface="wood" />
      {[
        [-0.3, 2.3, 0, 1.2, '#35794b'],
        [0.55, 2.6, 0.1, 1, '#5c9e42'],
        [0, 3.1, -0.3, 1.05, '#7ab94b'],
      ].map(([px, py, pz, r, c], i) => (
        <mesh key={i} position={[px, py, pz] as Vec} castShadow>
          <icosahedronGeometry args={[r as number, 1]} />
          <meshStandardMaterial color={c as string} flatShading roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}
