import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { VEHICLES, type Arena, type OwnedVehicle } from '../sim/data';
import type { SimView } from '../ui/sim-client';
import { useQuality } from './motion';
import { FRAME } from './fleet-map';
import { LAY, SHAPE, SpriteBatch } from './sprites';
import { displayPose, parked, type Held, type VehicleScales } from './vehicle-scale';

const INK = '#17101f';

/**
 * The dark that gathers under vehicles and loose bales, in one draw call. Also keeps the
 * drawing size of the fleet, because the shade has to grow with the vehicle above it.
 */
export function ContactShadows({
  sim,
  fleet,
  arena,
  interpolation,
  scales,
  driverId,
  held,
}: {
  sim: SimView | null;
  fleet: readonly OwnedVehicle[];
  arena: Arena;
  interpolation: { current: number };
  scales: VehicleScales;
  driverId: number | null;
  /** The vehicle in the player's hand, a little above the floor. */
  held: { current: Held | null };
}) {
  const batch = useMemo(() => new SpriteBatch(120, 1), []);
  useEffect(() => () => batch.dispose(), [batch]);
  const flat = useQuality() === 'low';
  const still = useMemo(() => (sim ? [] : parked(fleet)), [sim, fleet]);
  const loose = useMemo(() => arena.obstacles.filter((o) => o.loose), [arena]);
  useFrame((_, delta) => {
    const alpha = interpolation.current;
    const bales = sim ? sim.bales : loose;
    const hand = sim ? null : held.current;
    const standing = sim
      ? sim.vehicles.map((v) => displayPose(v, alpha))
      : hand
        ? still.filter((v) => v.id !== hand.id)
        : still;
    // A blocked preview floats above the board. It cannot displace the real fleet.
    scales.update(hand?.fits ? [...standing, hand] : standing, arena, bales, driverId, delta);
    batch.begin();
    const under = (id: number, x: number, z: number, angle: number, kind: OwnedVehicle['kind']) => {
      const s = scales.get(id),
        long = (VEHICLES[kind].footprint[1] === 3 ? 1.72 : 1.5) * s,
        wide = 1.32 * s;
      // Without real shadows the vehicle needs a soft one on the side away from the sun.
      if (flat)
        batch.add(
          SHAPE.slab,
          LAY.floor,
          x + 0.75 * s,
          0.07,
          z - 0.6 * s,
          wide * 1.25,
          long * 1.2,
          INK,
          0.42,
          0.5,
          0,
          angle,
        );
      batch.add(
        SHAPE.slab,
        LAY.floor,
        x,
        0.075,
        z,
        wide * 1.62,
        long * 1.52,
        INK,
        0.62,
        0.62,
        0,
        angle,
      );
      batch.add(
        SHAPE.slab,
        LAY.floor,
        x,
        0.08,
        z,
        wide * 1.02,
        long * 1.02,
        INK,
        0.78,
        0.3,
        0,
        angle,
      );
    };
    for (const v of standing) under(v.id, v.x, v.z, v.angle, v.kind);
    for (const b of bales) {
      if (flat)
        batch.add(
          SHAPE.slab,
          LAY.floor,
          b.x + 0.35,
          0.07,
          b.z - 0.3,
          b.w * 0.75,
          b.d * 0.8,
          INK,
          0.4,
          0.5,
        );
      batch.add(SHAPE.slab, LAY.floor, b.x, 0.075, b.z, b.w * 0.82, b.d * 0.92, INK, 0.62, 0.55);
    }
    batch.commit();
  }, FRAME.clearance);
  return <primitive object={batch.mesh} />;
}
