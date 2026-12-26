import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Matrix4, Mesh, Vector3, type Group } from 'three';
import { canPlace, footprint, VEHICLES, type Arena, type OwnedVehicle } from '../sim/data';
import { clearOfVehicles } from './crowd';
import { FRAME, surfaceDots } from './fleet-map';
import { useCalm } from './motion';
import { LAY, SHAPE, SpriteBatch } from './sprites';
import type { Held, VehicleScales } from './vehicle-scale';
import type { FleetOutline } from './VehicleOutlines';

export const FITS = '#5fe3a1',
  BLOCKED = '#ff6b5e';
/** Metres above the floor at which it is carried. */
const LIFT = 1.05;

/** Those already standing that alone are in the way; the arena itself blocks for good. */
export function inTheWay(
  arena: Arena,
  fleet: OwnedVehicle[],
  vehicle: OwnedVehicle,
  x: number,
  z: number,
) {
  if (!canPlace(arena, [], vehicle, x, z)) return [];
  return fleet.filter(
    (v) => v.placed && v.id !== vehicle.id && !canPlace(arena, [v], vehicle, x, z),
  );
}

/** Half the width and length of whatever is low on a toy. Booms high up do not count. */
function roomOf(toy: Group) {
  const toToy = new Matrix4(),
    p = new Vector3();
  const room = { side: 0, ahead: 0 };
  toy.updateWorldMatrix(true, true);
  const home = toy.matrixWorld.clone().invert();
  toy.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    toToy.multiplyMatrices(home, object.matrixWorld);
    const dots = surfaceDots(object.geometry);
    for (let i = 0; i < dots.length; i += 3) {
      p.fromArray(dots, i).applyMatrix4(toToy);
      if (p.y > 1.4) continue;
      room.side = Math.max(room.side, Math.abs(p.x));
      room.ahead = Math.max(room.ahead, p.z);
    }
  });
  return room;
}

/**
 * A vehicle on the player's pointer: the toy itself, carried a little above the footprint it
 * would take, with an arrow where it will face. Its outline and the footprint are mint where
 * it fits and coral where it does not; there the footprint is also hatched and signed.
 */
export function HeldVehicle({
  vehicle,
  at,
  arena,
  fleet,
  outline,
  held,
  scales,
  children,
}: {
  vehicle: OwnedVehicle;
  /** Corner of the footprint. */
  at: [number, number];
  arena: Arena;
  fleet: OwnedVehicle[];
  outline: FleetOutline;
  held: { current: Held | null };
  scales: VehicleScales;
  children: ReactNode;
}) {
  const layer = useRef<Group>(null),
    ref = useRef<Group>(null);
  const calm = useCalm();
  const { floor, over } = useMemo(() => {
    const made = { floor: new SpriteBatch(2, 1.5), over: new SpriteBatch(2, 5) };
    // Seen through whatever stands in the way, the footprint never on top of a vehicle.
    for (const { mesh } of [made.floor, made.over]) mesh.material.depthTest = false;
    clearOfVehicles(made.floor.mesh);
    return made;
  }, []);
  useEffect(
    () => () => {
      floor.dispose();
      over.dispose();
    },
    [floor, over],
  );
  const [w, d] = footprint(vehicle),
    [x, z] = [at[0] + w / 2, at[1] + d / 2];
  const fits = canPlace(arena, fleet, vehicle, at[0], at[1]);
  useLayoutEffect(() => {
    held.current = { id: vehicle.id, x, z, angle: vehicle.rotation, kind: vehicle.kind, fits };
    return () => {
      held.current = null;
    };
  }, [held, vehicle, x, z, fits]);
  useLayoutEffect(() => {
    const { tints } = outline;
    tints.set(vehicle.id, { hue: fits ? FITS : BLOCKED, width: 5.4 });
    if (!fits)
      for (const v of inTheWay(arena, fleet, vehicle, at[0], at[1]))
        tints.set(v.id, { hue: BLOCKED, width: 4.4 });
    return () => tints.clear();
  }, [outline, fits, vehicle, arena, fleet, at]);
  const placed = useRef(false);
  const room = useRef({ side: 0, ahead: 0 });
  // The toy inside comes at its drawing size, so its room is taken from there.
  useLayoutEffect(() => {
    room.current = roomOf(ref.current!.children[0] as Group);
  }, [vehicle.kind, vehicle.upgrades]);
  useFrame(({ camera, clock }, delta) => {
    // Keep the carried model and its outline above roofs and parked cabs. Moving
    // along the orthographic sight line preserves its screen position and the
    // depth relationships between its own parts. The footprint stays on the floor.
    const offset = layer.current!.position.setFromMatrixColumn(camera.matrixWorld, 2);
    offset.multiplyScalar((arena.ceiling + 1) / Math.max(0.1, offset.y));
    const group = ref.current!;
    // It slides from cell to cell, while the footprint snaps.
    const ease = calm || !placed.current ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 26);
    placed.current = true;
    const turn = vehicle.rotation - group.rotation.y;
    group.position.x += (x - group.position.x) * ease;
    group.position.z += (z - group.position.z) * ease;
    group.position.y = LIFT + (calm ? 0 : Math.sin(clock.elapsedTime * 2.6) * 0.06);
    group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
    const [wide, deep] = VEHICLES[vehicle.kind].footprint;
    const [sin, cos] = [Math.sin(vehicle.rotation), Math.cos(vehicle.rotation)];
    const hue = fits ? FITS : BLOCKED,
      s = scales.get(vehicle.id);
    // The footprint shows round the toy on every side.
    const { side, ahead } = room.current;
    const [half, long] = [
      Math.max(wide / 2, Math.min(side, wide * 0.8)) * s + 0.35,
      Math.max(deep / 2, Math.min(ahead, deep * 0.7)) * s + 0.35,
    ];
    floor.begin();
    over.begin();
    // Held up, it throws its shade away from the sun, onto the footprint and past it.
    floor.add(
      SHAPE.slab,
      LAY.floor,
      x + 0.55,
      0.08,
      z - 0.45,
      half,
      long,
      '#141626',
      0.5,
      0.55,
      0,
      vehicle.rotation,
    );
    floor.add(
      SHAPE.pad,
      LAY.floor,
      x,
      0.09,
      z,
      half * 1.16,
      long + half * 0.16,
      hue,
      1,
      (long / half) * (fits ? 1 : -1),
      0,
      vehicle.rotation,
    );
    const front = Math.max(long, ahead * s) + 1.05;
    over.add(
      SHAPE.arrow,
      LAY.floor,
      x + sin * front,
      0.1,
      z + cos * front,
      1.05,
      1,
      hue,
      1,
      0.95,
      0,
      vehicle.rotation,
    );
    if (!fits)
      over.add(
        SHAPE.no,
        LAY.face,
        x,
        vehicle.kind === 'crane' ? 5.8 : 4.6,
        z,
        0.75,
        0.75,
        BLOCKED,
        1,
      );
    floor.commit();
    over.commit();
  }, FRAME.size);
  return (
    <>
      <group ref={layer}>
        <group ref={ref}>{children}</group>
      </group>
      <primitive object={floor.mesh} />
      <primitive object={over.mesh} />
    </>
  );
}
