import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  InstancedMesh,
  Mesh,
  Object3D,
  Sphere,
  Vector3,
  type Group,
  type MeshStandardMaterial,
} from 'three';
import { PRESS, SPOUT } from '../sim/projectiles';
import { toolPulse } from './tool-motion';
import { type VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import { angleDifference, wheelSteering } from '../sim/vehicle-motion';
import { Box, Paint, type ShapeProps, type Vec } from './vehicle-parts';
export { Box } from './vehicle-parts';
import { UPGRADE_COLORS, vehicleAppearance, type VehicleUpgrades } from './vehicle-appearance';
import { ChassisUpgrades, ToolUpgrades, TractionUpgrades } from './vehicle-upgrades';
import { InstancedBoxes } from './InstancedBoxes';
import { TRACK_LINK_COUNT, trackLinkPose, wheelDetailMatrices } from './running-gear';
function Glass({ position, size }: ShapeProps) {
  return (
    <mesh position={position} castShadow>
      <boxGeometry args={size} />
      <meshPhysicalMaterial
        color="#347e96"
        metalness={0.32}
        roughness={0.12}
        clearcoat={1}
        transparent
        opacity={0.82}
      />
    </mesh>
  );
}
function Lamp({
  position,
  role,
  side = 0,
  vehicle,
  sim,
}: {
  position: Vec;
  role: 'head' | 'brake' | 'reverse' | 'indicator';
  side?: number;
  vehicle?: SimVehicle;
  sim?: SimView;
}) {
  const material = useRef<MeshStandardMaterial>(null);
  const color = role === 'brake' ? '#fa5940' : role === 'indicator' ? '#ffb83b' : '#fff4c4';
  useFrame(() => {
    if (!material.current) return;
    const braking = vehicle && vehicle.acceleration < -1.5 && Math.abs(vehicle.speed) > 0.2;
    const reversing = vehicle && vehicle.speed < -0.15;
    const indicating =
      vehicle && Math.sign(vehicle.steer) === side && Math.abs(vehicle.steer) > 0.22;
    material.current.emissiveIntensity =
      role === 'head'
        ? 0.45
        : role === 'brake'
          ? braking
            ? 2.5
            : 0.15
          : role === 'reverse'
            ? reversing
              ? 1.8
              : 0
            : indicating && Math.floor((sim?.tick ?? 0) / 18) % 2 === 0
              ? 2
              : 0.05;
  });
  return (
    <mesh position={position} castShadow>
      <boxGeometry args={[role === 'reverse' ? 0.08 : 0.17, 0.09, 0.055]} />
      <meshStandardMaterial
        ref={material}
        color={color}
        emissive={color}
        roughness={0.2}
        metalness={0.25}
      />
    </mesh>
  );
}
interface RunningGearProps {
  x: number;
  vehicle?: SimVehicle;
  interpolation?: { current: number };
  traction?: number;
}
function Wheel({
  x,
  z,
  big = false,
  tireScale = 1,
  traction = 0,
  steering = false,
  rear = false,
  vehicle,
  interpolation,
}: RunningGearProps & {
  z: number;
  big?: boolean;
  tireScale?: number;
  steering?: boolean;
  rear?: boolean;
}) {
  const knuckle = useRef<Group>(null),
    rotor = useRef<Group>(null);
  const r = (big ? 0.58 : 0.43) * tireScale;
  const outside = x > 0 ? -1 : 1;
  const detail = useMemo(() => wheelDetailMatrices(r, outside), [r, outside]);
  useFrame(() => {
    const alpha = interpolation?.current ?? 1;
    const steer = vehicle ? vehicle.psteer + (vehicle.steer - vehicle.psteer) * alpha : 0;
    if (knuckle.current) knuckle.current.rotation.y = steering ? wheelSteering(steer, x, rear) : 0;
    if (rotor.current) {
      const travel = vehicle
        ? x < 0
          ? vehicle.pleftTravel + (vehicle.leftTravel - vehicle.pleftTravel) * alpha
          : vehicle.prightTravel + (vehicle.rightTravel - vehicle.prightTravel) * alpha
        : 0;
      // The local axle points toward -X; negative rotation rolls toward +Z.
      rotor.current.rotation.y = -travel / r;
    }
  });
  return (
    <group position={[x, r, z]} ref={knuckle}>
      <group rotation={[0, 0, Math.PI / 2]}>
        <group ref={rotor}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[r, r, 0.34, 24]} />
            <meshStandardMaterial color="#172025" roughness={0.96} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[0, side * 0.175, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              castShadow
            >
              <torusGeometry args={[r * 0.75, r * 0.2, 8, 24]} />
              <meshStandardMaterial color="#253038" roughness={0.9} />
            </mesh>
          ))}
          <InstancedBoxes matrices={detail.treads} size={[0.085, 0.19, 0.09]} color="#354048" />
          {traction >= 2 && (
            <InstancedBoxes
              matrices={detail.chains}
              size={[0.05, 0.37, 0.05]}
              color={UPGRADE_COLORS.traction}
            />
          )}
          <mesh position={[0, outside * 0.195, 0]} castShadow>
            <cylinderGeometry args={[r * 0.56, r * 0.56, 0.055, 24]} />
            <meshStandardMaterial color="#c6ccca" metalness={0.7} roughness={0.32} />
          </mesh>
          <mesh position={[0, outside * 0.228, 0]}>
            <cylinderGeometry args={[r * 0.42, r * 0.42, 0.028, 20]} />
            <meshStandardMaterial color="#41515b" metalness={0.55} roughness={0.5} />
          </mesh>
          <InstancedBoxes
            matrices={detail.spokes}
            size={[r * 0.37, 0.03, 0.07]}
            color={traction >= 1 ? UPGRADE_COLORS.traction : '#e0d9c4'}
          />
          <mesh position={[0, outside * 0.27, 0]}>
            <cylinderGeometry args={[r * 0.18, r * 0.18, 0.045, 12]} />
            <meshStandardMaterial color="#e59b48" metalness={0.45} roughness={0.3} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
function Track({ x, vehicle, interpolation, traction = 0 }: RunningGearProps) {
  const links = useRef<InstancedMesh>(null),
    cleats = useRef<InstancedMesh>(null),
    rollers = useRef<Group>(null);
  const object = useMemo(() => new Object3D(), []);
  const pose = useMemo(() => ({ y: 0, z: 0, tilt: 0 }), []);
  // The belt occupies this envelope at every phase, including wider traction cleats.
  const bounds = useMemo(() => new Sphere(new Vector3(0, 0.39, 0), 1.5), []);
  const lastTravel = useRef<number | null>(null);
  useFrame(() => {
    const alpha = interpolation?.current ?? 1;
    const travel = vehicle
      ? x < 0
        ? vehicle.pleftTravel + (vehicle.leftTravel - vehicle.pleftTravel) * alpha
        : vehicle.prightTravel + (vehicle.rightTravel - vehicle.prightTravel) * alpha
      : 0;
    if (links.current && cleats.current && travel !== lastTravel.current) {
      for (let i = 0; i < TRACK_LINK_COUNT; i++) {
        trackLinkPose(i, travel, pose);
        object.position.set(0, 0.39 + pose.y, pose.z);
        object.rotation.set(pose.tilt, 0, 0);
        object.updateMatrix();
        links.current.setMatrixAt(i, object.matrix);
        object.translateY(0.045);
        object.updateMatrix();
        cleats.current.setMatrixAt(i, object.matrix);
      }
      links.current.instanceMatrix.needsUpdate = true;
      cleats.current.instanceMatrix.needsUpdate = true;
      lastTravel.current = travel;
    }
    rollers.current?.children.forEach((roller) => {
      roller.rotation.x = travel / 0.27;
    });
  });
  return (
    <group position={[x, 0, 0]}>
      <Paint position={[0, 0.4, 0]} size={[0.4, 0.56, 2.12]} color="#1b292e" />
      <group ref={rollers}>
        {[-0.83, -0.28, 0.28, 0.83].map((z) => (
          <group key={z} position={[0, 0.39, z]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.27, 0.27, 0.46, 16]} />
              <meshStandardMaterial color="#52636c" metalness={0.55} roughness={0.52} />
            </mesh>
            <Box
              position={[Math.sign(x) * 0.24, 0, 0]}
              size={[0.035, 0.36, 0.065]}
              color="#b1b8ac"
            />
            <mesh position={[Math.sign(x) * 0.265, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.08, 0.08, 0.04, 10]} />
              <meshStandardMaterial color="#d5a156" metalness={0.6} />
            </mesh>
          </group>
        ))}
      </group>
      <instancedMesh
        ref={links}
        args={[undefined, undefined, TRACK_LINK_COUNT]}
        boundingSphere={bounds}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[0.54, 0.065, 0.15]} />
        <meshStandardMaterial color="#35434b" roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={cleats}
        args={[undefined, undefined, TRACK_LINK_COUNT]}
        boundingSphere={bounds}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[traction >= 2 ? 0.67 : 0.56, traction >= 2 ? 0.055 : 0.03, 0.045]} />
        <meshStandardMaterial
          color={traction >= 2 ? UPGRADE_COLORS.traction : '#718079'}
          roughness={0.85}
        />
      </instancedMesh>
    </group>
  );
}
const MIN_SHADOW_RADIUS = 0.15;
export const VehicleModel = memo(function VehicleModel({
  kind,
  working = false,
  preview = false,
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
  vehicle?: SimVehicle;
  sim?: SimView;
  interpolation?: { current: number };
  cockpit?: boolean;
}) {
  const lastTime = useRef(0);
  const tool = useRef<Group>(null),
    reel = useRef<Group>(null),
    beacon = useRef<Group>(null),
    chassis = useRef<Group>(null),
    upper = useRef<Group>(null),
    outriggers = useRef<Group>(null),
    root = useRef<Group>(null);
  // Shadows of bolts, lamps and trim are a few pixels wide but each one is an
  // extra draw in the shadow pass. Only parts larger than this cast shadows.
  useLayoutEffect(() => {
    const scale = new Vector3();
    root.current?.updateWorldMatrix(true, true);
    root.current?.traverse((object) => {
      if (!(object instanceof Mesh) || object instanceof InstancedMesh || !object.castShadow)
        return;
      object.geometry.computeBoundingSphere();
      object.getWorldScale(scale);
      const radius = object.geometry.boundingSphere!.radius * Math.max(scale.x, scale.y, scale.z);
      if (radius < MIN_SHADOW_RADIUS) object.castShadow = false;
    });
  });
  useFrame(({ clock }) => {
    const alpha = interpolation?.current ?? 1;
    const t = sim ? (sim.tick - 1 + alpha) / 60 : clock.elapsedTime;
    const kick = sim && vehicle ? toolPulse(kind, sim.effectTick - vehicle.firedTick) : 0;
    const attacking = vehicle ? vehicle.state === 'attacking' : working;
    const headerPowered = kind === 'harvester' && !!vehicle && sim?.driverId === vehicle.id;
    const travel = vehicle ? vehicle.ptravel + (vehicle.travel - vehicle.ptravel) * alpha : 0;
    if (outriggers.current) {
      const deployed = !vehicle || vehicle.state === 'attacking';
      outriggers.current.scale.x = deployed ? 1 : 0.55;
      outriggers.current.position.y = deployed ? 0 : 0.45;
    }
    const elapsed = Math.max(0, t - lastTime.current);
    lastTime.current = t;
    if (reel.current) {
      if (kind === 'blower') reel.current.rotation.z += elapsed * (attacking ? 28 : 5);
      else if (kind === 'mixer') reel.current.rotation.z += elapsed * (attacking ? 2.8 : 0.6);
      else
        reel.current.rotation.x +=
          elapsed * (attacking || headerPowered ? 18 : (vehicle?.speed ?? 0) * 3);
    }
    if (tool.current) {
      if (kind === 'baler' && vehicle && sim) {
        const returnTime = Math.max(0, 1 - (sim.effectTick - vehicle.firedTick) / 11);
        tool.current.position.z = -kick * 0.18 - vehicle.pressRetraction * returnTime;
      } else if (kind === 'mixer') tool.current.position.z = -kick * 0.18;
      else if (kind === 'excavator') tool.current.rotation.x = kick * 0.24;
      else if (kind === 'crane') tool.current.rotation.x = -kick * 0.17;
      else if (kind === 'bulldozer') tool.current.rotation.x = kick * 0.16;
      else tool.current.rotation.x = -kick * 0.12;
    }
    if (beacon.current) beacon.current.rotation.y = t * 4;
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
        : 0;
      chassis.current.rotation.z = vehicle
        ? vehicle.proll + (vehicle.roll - vehicle.proll) * alpha
        : 0;
      const speed = vehicle ? Math.abs(vehicle.speed) : 0;
      chassis.current.position.y =
        Math.sin(travel * 8) * Math.min(0.025, speed * 0.004) - kick * 0.036;
    }
  });
  const u = upgrades ?? vehicle?.upgrades;
  const appearance = vehicleAppearance(kind, u);
  const tiers = u ?? { attack: 0, speed: 0, traction: 0, unique: 0 };
  const c = appearance.paint,
    farm = kind !== 'excavator' && kind !== 'crane' && kind !== 'bulldozer',
    cabX = kind === 'excavator' ? -0.35 : 0;
  return (
    <group ref={root}>
      {farm
        ? [-0.91, 0.91].map((x) => (
            <group key={x}>
              <Wheel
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
              key={x}
              x={x}
              vehicle={vehicle}
              interpolation={interpolation}
              traction={tiers.traction}
            />
          ))}
      <TractionUpgrades kind={kind} tier={tiers.traction} />
      {kind === 'crane' && tiers.unique >= 5 && (
        <group ref={outriggers} name="specialist-tower-outriggers">
          {[-1, 1].map((side) => (
            <group key={side}>
              <Paint position={[side * 1.3, 0.55, 0]} size={[1.4, 0.2, 0.25]} color="#56cadd" />
              <Box position={[side * 1.9, 0.28, 0]} size={[0.17, 0.55, 0.17]} color="#304553" />
              <Paint position={[side * 1.9, 0.08, 0]} size={[0.55, 0.15, 0.65]} color="#56cadd" />
            </group>
          ))}
        </group>
      )}
      <group ref={chassis}>
        <Paint position={[0, 0.64, 0]} size={[1.55, 0.42, 2.1]} color="#243942" />
        {farm &&
          [-0.91, 0.91].map((x) => (
            <group key={x}>
              <Paint
                position={[x, 1.22 + (appearance.tireScale - 1) * 1.16, 0.75]}
                size={[0.48, 0.14, 1.08]}
                color={c}
              />
              <Box position={[x * 0.72, 0.61, 0]} size={[0.22, 0.1, 0.95]} color="#58625d" />
            </group>
          ))}
        {!farm && (
          <mesh position={[0, 0.89, -0.2]} castShadow>
            <cylinderGeometry args={[0.65, 0.65, 0.14, 24]} />
            <meshStandardMaterial color="#4d5a5c" metalness={0.7} roughness={0.4} />
          </mesh>
        )}
        <group ref={kind === 'excavator' || kind === 'crane' ? upper : undefined}>
          <ChassisUpgrades kind={kind} upgrades={tiers} />
          <Paint position={[0, 0.94, -0.35]} size={[1.48, 0.6, 1.5]} color={c} />
          <Paint position={[0, 1.22, -0.7]} size={[1.25, 0.28, 0.95]} color={c} />
          {!cockpit && (
            <group>
              <Paint
                position={[cabX, 1.65, -0.49]}
                size={[kind === 'excavator' ? 0.85 : 1.15, 1, 1]}
                color={c}
              />
              <Glass
                position={[cabX, 1.78, 0.03]}
                size={[kind === 'excavator' ? 0.65 : 0.95, 0.68, 0.05]}
                color="#16596e"
              />
              {[-1, 1].map((side) => (
                <group key={side}>
                  <Glass
                    position={[cabX + side * (kind === 'excavator' ? 0.44 : 0.6), 1.78, -0.5]}
                    size={[0.035, 0.66, 0.76]}
                    color="#247e96"
                  />
                  <Box
                    position={[cabX + side * (kind === 'excavator' ? 0.465 : 0.625), 1.75, -0.51]}
                    size={[0.035, 0.7, 0.06]}
                    color="#e2d6b3"
                  />
                  <Box
                    position={[side * 0.8, 1.6, 0.07]}
                    size={[0.14, 0.2, 0.12]}
                    color="#304956"
                  />
                </group>
              ))}
              <Box
                position={[cabX - 0.18, 1.95, 0.065]}
                size={[0.085, 0.32, 0.012]}
                rotation={[0, 0, -0.4]}
                color="#addfe4"
              />
              <Paint
                position={[cabX, 2.21, -0.5]}
                size={[kind === 'excavator' ? 1 : 1.4, 0.16, 1.18]}
                color="#fff1ce"
              />
              <group position={[cabX, 2.35, -0.65]} ref={beacon}>
                <mesh>
                  <cylinderGeometry args={[0.14, 0.16, 0.18, 12]} />
                  <meshStandardMaterial
                    color="#ffb52f"
                    emissive="#ff8a1a"
                    emissiveIntensity={0.35}
                  />
                </mesh>
                <Box position={[0, 0, 0.13]} size={[0.1, 0.12, 0.035]} color="#fff4b1" />
              </group>
            </group>
          )}
          <Paint position={[0, 0.68, 0.99]} size={[1.6, 0.18, 0.21]} color="#bac4ba" />
          <Box position={[0, 0.97, -1.115]} size={[0.88, 0.35, 0.025]} color="#1a3039" />
          {Array.from({ length: 5 }, (_, i) => (
            <Box
              key={i}
              position={[0, 0.84 + i * 0.055, -1.135]}
              size={[0.83, 0.016, 0.018]}
              color="#88938b"
            />
          ))}
          {[-1, 1].map((side) => (
            <group key={side}>
              <Lamp
                position={[side * 0.65, 0.81, -1.14]}
                role="brake"
                vehicle={vehicle}
                sim={sim}
              />
              <Lamp
                position={[side * 0.5, 0.81, -1.14]}
                role="reverse"
                vehicle={vehicle}
                sim={sim}
              />
              <Lamp position={[side * 0.68, 1.15, 0.51]} role="head" />
              <Lamp
                position={[side * 0.69, 1.02, 0.51]}
                role="indicator"
                side={side}
                vehicle={vehicle}
                sim={sim}
              />
              <Box
                position={[side * 0.69, 0.89, -0.08]}
                size={[0.24, 0.075, 0.46]}
                color="#758279"
              />
              <Box
                position={[side * 0.74, 0.72, -0.15]}
                size={[0.26, 0.055, 0.3]}
                color="#b2b8a7"
              />
            </group>
          ))}
          <Box position={[0.57, 1.65, -0.88]} size={[0.12, 1.1, 0.12]} color="#22343e" />
          <Paint position={[0, 0.62, -1.12]} size={[1.28, 0.19, 0.16]} color="#e4d8c0" />
          {[0, 1, 2].map((i) => (
            <Box
              key={i}
              position={[0.751, 1.05, -0.77 + i * 0.14]}
              size={[0.02, 0.12, 0.075]}
              color="#663c30"
            />
          ))}
          {kind === 'harvester' && (
            <>
              <group
                position={[0, tiers.unique >= 2 ? 0.78 : 0.58, 1.45]}
                scale={[appearance.toolWidth, 1, 1]}
              >
                <ToolUpgrades kind={kind} upgrades={tiers} />
                <Paint size={[3.2, 0.24, 0.65]} color={c} />
                <group ref={reel} position={[0, 0.2, 0.33]}>
                  <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                    <cylinderGeometry args={[0.14, 0.14, 3.05, 16]} />
                    <meshStandardMaterial color="#213841" metalness={0.4} />
                  </mesh>
                  {Array.from({ length: 5 }, (_, i) => (
                    <Box
                      key={i}
                      position={[
                        0,
                        Math.cos(i * Math.PI * 0.4) * 0.27,
                        Math.sin(i * Math.PI * 0.4) * 0.27,
                      ]}
                      size={[2.95, 0.07, 0.07]}
                      color="#3b5560"
                    />
                  ))}
                  {[-1.48, 1.48].map((x) => (
                    <mesh key={x} rotation={[0, 0, Math.PI / 2]} position={[x, 0, 0]}>
                      <cylinderGeometry args={[0.34, 0.34, 0.065, 12]} />
                      <meshStandardMaterial color={c} />
                    </mesh>
                  ))}
                </group>
                {Array.from({ length: 10 }, (_, i) => (
                  <Box
                    key={i}
                    position={[-1.4 + i * 0.31, -0.12, 0.7]}
                    size={[0.08, 0.08, 0.55]}
                    color="#f5d789"
                  />
                ))}
              </group>
              <Paint
                position={[0.97, 1.82, -0.6]}
                size={[0.24, 0.24, 1.8]}
                rotation={[0.1, 0.18, 0]}
                color={c}
              />
            </>
          )}
          {kind === 'sprayer' && (
            <group ref={tool} scale={[appearance.reach, 1, 1]}>
              {!cockpit && <ToolUpgrades kind={kind} upgrades={tiers} />}
              <mesh position={[0, 1.25, 0.53]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.56, 0.56, 1.3, 20]} />
                <meshPhysicalMaterial color="#dcf0a6" roughness={0.3} clearcoat={0.8} />
              </mesh>
              {[-0.45, 0.45].map((z) => (
                <mesh key={z} position={[0, 1.25, 0.53 + z]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.57, 0.035, 6, 20]} />
                  <meshStandardMaterial color="#527f39" />
                </mesh>
              ))}
              <Paint position={[0, 1.04, 1.14]} size={[5, 0.11, 0.13]} color="#315a45" />
              {[-2, -1, 0, 1, 2].map((x) => (
                <group key={x}>
                  <Box position={[x, 0.93, 1.14]} size={[0.11, 0.19, 0.11]} color="#ffdb6f" />
                  <Box
                    position={[x / 2, 1.28, 0.8]}
                    size={[0.06, 0.06, 2.1]}
                    rotation={[0, Math.atan2(x, 1), 0]}
                    color="#6b9651"
                  />
                </group>
              ))}
            </group>
          )}
          {kind === 'baler' && (
            <>
              <Paint position={[0, 1.07, 0.68]} size={[1.5, 0.65, 1.02]} color={c} />
              <Paint position={[0, 1.48, 0.7]} size={[1.25, 0.13, 0.9]} color="#f4e0b2" />
              {[-1, 1].map((side) => (
                <group key={side}>
                  <Box
                    position={[side * 0.77, 1.16, 0.6]}
                    size={[0.03, 0.3, 0.55]}
                    color="#49374f"
                  />
                  {[0, 1, 2].map((i) => (
                    <Box
                      key={i}
                      position={[side * 0.79, 1.06 + i * 0.1, 0.6]}
                      size={[0.02, 0.035, 0.48]}
                      color="#eacb81"
                    />
                  ))}
                </group>
              ))}
              <Paint position={[0, 1.81, 0.24]} size={[0.8, 0.87, 0.7]} color="#53606a" />
              <group ref={upper} position={[0, PRESS.height - 0.12, 0]}>
                <group ref={tool} scale={[appearance.toolWidth, 1, appearance.reach]}>
                  {!cockpit && <ToolUpgrades kind={kind} upgrades={tiers} />}
                  <Paint position={[0, 0.15, 0.32]} size={[1.1, 0.8, 1.05]} color={c} />
                  <Paint position={[0, 0.15, 0.9]} size={[1.2, 0.9, 0.18]} color="#f4d886" />
                  <Box position={[0, 0.15, 1]} size={[0.87, 0.56, 0.05]} color="#2a303b" />
                  <Paint position={[0, 0.12, 1.07]} size={[0.64, 0.4, 0.15]} color="#d5ac53" />
                  {[-0.2, 0.2].map((x) => (
                    <Box
                      key={x}
                      position={[x, 0.12, PRESS.reach]}
                      size={[0.025, 0.42, 0.025]}
                      color="#72522d"
                    />
                  ))}
                  <mesh position={[0, -0.38, 0]} castShadow>
                    <cylinderGeometry args={[0.52, 0.52, 0.16, 20]} />
                    <meshStandardMaterial color="#53606a" metalness={0.7} />
                  </mesh>
                </group>
              </group>
              <group ref={reel} position={[0, 0.6, 1.36]}>
                <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                  <cylinderGeometry args={[0.14, 0.14, 1.45, 16]} />
                  <meshStandardMaterial color="#edc861" />
                </mesh>
                {[0, 1, 2, 3].map((i) => (
                  <Box
                    key={i}
                    position={[
                      0,
                      Math.cos((i * Math.PI) / 2) * 0.22,
                      Math.sin((i * Math.PI) / 2) * 0.22,
                    ]}
                    size={[1.4, 0.06, 0.07]}
                    color="#efe1b0"
                  />
                ))}
              </group>
              <Paint position={[0, 0.42, 1.33]} size={[1.72, 0.14, 0.5]} color={c} />
            </>
          )}
          {kind === 'blower' && (
            <>
              <Paint position={[0, 1.1, 0.65]} size={[1.45, 0.55, 0.9]} color={c} />
              {[-1, 1].map((side) => (
                <Box
                  key={side}
                  position={[side * 0.77, 1.15, 0.65]}
                  size={[0.04, 0.25, 0.6]}
                  color="#eff0cf"
                />
              ))}
              <group ref={upper} position={[0, 1.65, 0.65]}>
                <Paint position={[0, 0, 0]} size={[0.5, 0.4, 0.5]} color="#3e5665" />
                <group ref={tool}>
                  {!cockpit && <ToolUpgrades kind={kind} upgrades={tiers} />}
                  <mesh position={[0, 0.55, 0.12]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.82, 0.68, 0.66, 32, 1, true]} />
                    <meshStandardMaterial color={c} side={2} metalness={0.35} roughness={0.3} />
                  </mesh>
                  <mesh position={[0, 0.55, 0.47]} castShadow>
                    <torusGeometry args={[0.8, 0.1, 10, 32]} />
                    <meshStandardMaterial color="#f1dfb5" metalness={0.35} />
                  </mesh>
                  <group ref={reel} position={[0, 0.55, 0.44]}>
                    {[0, 1, 2, 3, 4].map((i) => (
                      <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 5]}>
                        <Paint
                          position={[0, 0.36, 0]}
                          rotation={[0, 0.25, -0.28]}
                          size={[0.26, 0.62, 0.08]}
                          color="#eceddd"
                        />
                      </group>
                    ))}
                    <mesh>
                      <sphereGeometry args={[0.18, 16, 12]} />
                      <meshStandardMaterial color="#3d5461" metalness={0.8} />
                    </mesh>
                  </group>
                  {[-0.45, 0, 0.45].map((x) => (
                    <Box
                      key={x}
                      position={[x, 0.55, 0.59]}
                      size={[0.025, Math.sqrt(0.64 - x * x) * 2, 0.025]}
                      color="#738d93"
                    />
                  ))}
                  {[-1, 1].map((side) => (
                    <Paint
                      key={side}
                      position={[side * 0.77, 0.1, 0]}
                      rotation={[0, 0, side * 0.2]}
                      size={[0.13, 0.58, 0.22]}
                      color="#546d78"
                    />
                  ))}
                  {[0, 1, 2].map((i) => (
                    <Box
                      key={i}
                      position={[0.87, 0.7 + i * 0.1, 0.35]}
                      size={[0.3, 0.045, 0.03]}
                      rotation={[0, 0.15, -0.25]}
                      color={i % 2 ? '#f3d681' : '#e9fbf4'}
                    />
                  ))}
                </group>
              </group>
            </>
          )}
          {kind === 'excavator' && (
            <group
              ref={tool}
              position={[0.4, 1.35, 0.3]}
              scale={[appearance.toolWidth, 1, appearance.reach]}
            >
              <ToolUpgrades kind={kind} upgrades={tiers} />
              <Paint
                position={[0, 1.1, 1]}
                size={[0.36, 2.8, 0.36]}
                rotation={[0.7, 0, 0]}
                color={c}
              />
              <Paint
                position={[0, 1.4, 2.55]}
                size={[0.29, 2.5, 0.3]}
                rotation={[-0.75, 0, 0]}
                color="#ed951e"
              />
              <Box
                position={[0.24, 1.2, 1.1]}
                size={[0.08, 1.9, 0.08]}
                rotation={[0.7, 0, 0]}
                color="#c1e0e5"
              />
              <Box
                position={[0.21, 1.7, 2.38]}
                size={[0.08, 1.25, 0.08]}
                rotation={[-0.75, 0, 0]}
                color="#293d45"
              />
              {[
                [0, 2.25, 1.95],
                [0, 0.6, 3.25],
              ].map((pos, i) => (
                <mesh key={i} position={pos as Vec} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.18, 0.18, 0.48, 12]} />
                  <meshStandardMaterial color="#4e6370" metalness={0.5} />
                </mesh>
              ))}
              <Paint
                position={[0, 0.58, 3.25]}
                size={[1, 0.72, 0.85]}
                rotation={[0.2, 0, 0]}
                color="#425361"
              />
              {[-0.35, 0, 0.35].map((x) => (
                <Box key={x} position={[x, 0.29, 3.8]} size={[0.13, 0.17, 0.3]} color="#9aabb4" />
              ))}
            </group>
          )}
          {kind === 'crane' && (
            <group
              ref={tool}
              position={[0, 1.3, 0.5]}
              scale={[appearance.toolWidth, tiers.unique >= 5 ? 1.18 : 1, appearance.reach]}
            >
              <ToolUpgrades kind={kind} upgrades={tiers} />
              <Paint
                position={[0, 2, 1.3]}
                size={[0.45, 5, 0.45]}
                rotation={[0.58, 0, 0]}
                color={c}
              />
              <Paint
                position={[0, 4, 2.7]}
                size={[0.3, 3, 0.3]}
                rotation={[0.58, 0, 0]}
                color="#ffd45a"
              />
              <Box position={[0, 2.9, 3.58]} size={[0.045, 3, 0.045]} color="#243c46" />
              <mesh position={[0, 1.4, 3.58]} rotation={[0, 0, 0.4]} castShadow>
                <torusGeometry args={[0.24, 0.075, 8, 16, Math.PI * 1.4]} />
                <meshStandardMaterial color="#516776" metalness={0.6} />
              </mesh>
              <Paint position={[0, 1, -1.25]} size={[1.4, 0.6, 0.6]} color="#e27624" />
              {[0, 1, 2, 3].map((i) => (
                <Box
                  key={i}
                  position={[0.235, 0.8 + i * 0.35, 0.5 + i * 0.23]}
                  size={[0.025, 0.22, 0.25]}
                  rotation={[0.58, 0, 0]}
                  color="#283e48"
                />
              ))}
            </group>
          )}
          {kind === 'bulldozer' && (
            <group
              ref={tool}
              name="bulldozer-blade"
              position={[0, tiers.unique >= 4 ? 1.08 : 0.78, 1.42]}
              scale={[appearance.toolWidth, 1, 1]}
            >
              <ToolUpgrades kind={kind} upgrades={tiers} />
              {[-1, 1].map((side) => (
                <group key={side}>
                  <Paint
                    position={[side * 0.72, -0.18, -0.45]}
                    size={[0.19, 0.22, 1.32]}
                    color="#536168"
                  />
                  <Box
                    position={[side * 0.75, -0.22, -0.08]}
                    size={[0.08, 0.09, 0.65]}
                    color="#b8c4c4"
                  />
                </group>
              ))}
              <Paint
                position={[0, 0, 0.16]}
                size={[2.42, 0.84, 0.3]}
                rotation={[-0.22, 0, 0]}
                color={c}
              />
              <Paint position={[0, -0.45, 0.3]} size={[2.6, 0.17, 0.29]} color="#46545b" />
              {tiers.unique >= 1 &&
                [-1, 1].map((side) => (
                  <Paint
                    key={side}
                    position={[side * 1.31, 0, 0.16]}
                    size={[0.35, 0.84, 0.3]}
                    color={UPGRADE_COLORS.unique}
                  />
                ))}
              {tiers.unique >= 2 && (
                <Paint
                  position={[0, 0.32, 0.19]}
                  size={[2.85, 0.16, 0.28]}
                  color={UPGRADE_COLORS.unique}
                />
              )}
              {tiers.unique >= 3 &&
                [-0.9, 0, 0.9].map((x) => (
                  <Box
                    key={x}
                    position={[x, -0.48, 0.48]}
                    size={[0.36, 0.25, 0.44]}
                    color="#a6d9df"
                  />
                ))}
              {tiers.unique >= 4 &&
                [-1.02, 1.02].map((x) => (
                  <Paint
                    key={x}
                    position={[x, -0.05, -0.35]}
                    size={[0.16, 1.2, 0.14]}
                    color={UPGRADE_COLORS.unique}
                  />
                ))}
              {tiers.unique >= 5 &&
                [-1, 1].map((side) => (
                  <Paint
                    key={side}
                    position={[side * 1.63, 0, 0.25]}
                    size={[0.55, 0.98, 0.34]}
                    color={UPGRADE_COLORS.unique}
                  />
                ))}
              {tiers.attack >= 1 && (
                <Paint
                  position={[0, -0.52, 0.5]}
                  size={[2.65, 0.16, 0.2]}
                  color={UPGRADE_COLORS.attack}
                />
              )}
              {tiers.attack >= 3 &&
                Array.from({ length: 7 }, (_, i) => (
                  <Box
                    key={i}
                    position={[(i - 3) * 0.39, -0.59, 0.58]}
                    size={[0.14, 0.2, 0.27]}
                    color="#e5ebec"
                  />
                ))}
              {tiers.attack >= 5 && (
                <Paint
                  position={[0, 0.02, 0.52]}
                  size={[2.9, 0.33, 0.24]}
                  color={UPGRADE_COLORS.attack}
                />
              )}
            </group>
          )}
          {kind === 'mixer' && (
            <group name="concrete-mixer" position={[0, 2.2, -0.45]}>
              <ToolUpgrades kind={kind} upgrades={tiers} />
              <group ref={upper} position={[0, SPOUT.height - 2.2, 0.45]}>
                <mesh position={[0, -0.23, 0]} castShadow>
                  <cylinderGeometry args={[0.24, 0.32, 0.5, 12]} />
                  <meshStandardMaterial color="#4c5a5c" metalness={0.46} />
                </mesh>
                <group ref={tool}>
                  <Paint position={[0, 0, 0.35]} size={[0.5, 0.4, 1.05]} color={c} />
                  <Paint
                    position={[0, 0, SPOUT.reach - 0.09]}
                    size={[0.6, 0.52, 0.18]}
                    color="#ffedc8"
                  />
                  <Box position={[0, 0, SPOUT.reach]} size={[0.46, 0.38, 0.04]} color="#354441" />
                </group>
              </group>
              <group ref={reel}>
                <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.64, 0.86, 1.65, 16]} />
                  <meshStandardMaterial color="#e5e1d2" metalness={0.3} roughness={0.52} />
                </mesh>
                {[-0.48, 0.02, 0.52].map((z) => (
                  <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <torusGeometry args={[z > 0 ? 0.75 : 0.65, 0.07, 8, 20]} />
                    <meshStandardMaterial
                      color={tiers.unique >= 2 ? UPGRADE_COLORS.unique : c}
                      metalness={0.45}
                    />
                  </mesh>
                ))}
                {tiers.unique >= 5 && (
                  <Paint
                    position={[0, 0, 0.82]}
                    size={[1.65, 0.14, 0.15]}
                    color={UPGRADE_COLORS.unique}
                  />
                )}
              </group>
              <Paint position={[0, -0.75, 0]} size={[1.65, 0.2, 1.9]} color="#52636a" />
              {!cockpit && (
                <group>
                  <Paint position={[0, -0.62, 1.55]} size={[1.28, 0.9, 0.98]} color={c} />
                  <Glass position={[0, -0.48, 2.06]} size={[1.03, 0.54, 0.06]} />
                  {[-1, 1].map((side) => (
                    <Glass
                      key={side}
                      position={[side * 0.65, -0.46, 1.55]}
                      size={[0.04, 0.52, 0.68]}
                    />
                  ))}
                  <Paint position={[0, -0.1, 1.55]} size={[1.4, 0.14, 1.05]} color="#fff1ce" />
                </group>
              )}
              <Paint
                position={[0, -0.3, 1.08]}
                size={[0.56, 0.25, 0.88]}
                rotation={[-0.36, 0, 0]}
                color={c}
              />
              {tiers.unique >= 1 && (
                <Paint
                  position={[0, -0.48, 1.5]}
                  size={[0.75, 0.16, 0.4]}
                  color={UPGRADE_COLORS.unique}
                />
              )}
              {tiers.unique >= 3 && (
                <Paint
                  position={[0, 0.9, 0]}
                  size={[0.36, 0.2, 0.46]}
                  color={UPGRADE_COLORS.unique}
                />
              )}
              {tiers.unique >= 4 && (
                <Paint
                  position={[0, -0.58, 1.24]}
                  size={[0.9, 0.12, 0.3]}
                  color={UPGRADE_COLORS.unique}
                />
              )}
              {tiers.attack >= 1 && (
                <Paint
                  position={[0, -0.4, 1.5]}
                  size={[0.55, 0.16, 0.22]}
                  color={UPGRADE_COLORS.attack}
                />
              )}
              {tiers.attack >= 3 && (
                <Paint
                  position={[0, -0.4, 1.75]}
                  size={[0.7, 0.2, 0.22]}
                  color={UPGRADE_COLORS.attack}
                />
              )}
              {tiers.attack >= 5 && (
                <Paint
                  position={[0, -0.35, 1.98]}
                  size={[0.86, 0.28, 0.24]}
                  color={UPGRADE_COLORS.attack}
                />
              )}
            </group>
          )}
        </group>
      </group>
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
