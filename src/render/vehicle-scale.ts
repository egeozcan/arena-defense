import { footprint, trafficRadius, type Arena, type OwnedVehicle } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import { angleDifference } from '../sim/vehicle-motion';
import type { VehicleBounds } from './vehicle-bounds';

/** Vehicles are drawn this much larger from above, where they are only a few dozen pixels wide. */
export const OVERVIEW_SCALE = 1.32;
type Placed = Pick<OwnedVehicle, 'id' | 'kind' | 'x' | 'z'> & { angle?: number };

function span(v: Placed, model: VehicleBounds | undefined, dx: number, dz: number) {
  if (!model) return { body: trafficRadius(v), extra: 0 };
  const s = Math.sin(v.angle ?? 0),
    c = Math.cos(v.angle ?? 0);
  return model.span(c * dx - s * dz, s * dx + c * dz);
}

interface Fit {
  size: number;
  extension: number;
}

/** A separating plane between each pair leaves room for both silhouettes at
 * once. Spend spare space on the tools only after both chassis fit. */
function fit(
  self: Placed,
  others: readonly Placed[],
  arena: Arena,
  bales?: Arena['obstacles'],
  models?: ReadonlyMap<number, VehicleBounds>,
  driverId: number | null = null,
): Fit {
  const full = driverId === null ? OVERVIEW_SCALE : 1;
  let size = full,
    extension = 1;
  const limit = (dx: number, dz: number, other?: Placed) => {
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-6) return;
    const u = dx / distance,
      w = dz / distance;
    // The cockpit is fixed to the eye. Always leave the whole driver's berth
    // clear, even when the other model has to retract a boom to do so.
    const driver = other?.id === driverId;
    const a = span(self, models?.get(self.id), u, w),
      b = other && !driver ? span(other, models?.get(other.id), -u, -w) : undefined;
    const space = Math.max(0, distance - 0.12 - (driver ? trafficRadius(other) : 0));
    const bodies = a.body + (b?.body ?? 0);
    size = Math.min(size, space / bodies);
    if (a.extra > 0) {
      const spare = space / full - bodies;
      extension = Math.min(extension, Math.max(0, spare / (a.extra + (b?.extra ?? 0))));
    }
  };
  for (const o of others) if (o.id !== self.id) limit(o.x - self.x, o.z - self.z, o);
  limit(-self.x, 0);
  limit(arena.width - self.x, 0);
  limit(0, -self.z);
  limit(0, arena.depth - self.z);
  for (const list of [arena.obstacles, bales ?? []])
    for (const o of list) {
      if (o.loose && list === arena.obstacles && bales !== undefined) continue;
      const dx = o.x - self.x,
        dz = o.z - self.z;
      limit(
        Math.sign(dx) * Math.max(0, Math.abs(dx) - o.w / 2),
        Math.sign(dz) * Math.max(0, Math.abs(dz) - o.d / 2),
      );
    }
  return { size, extension };
}

export function roomFor(
  self: Placed,
  others: readonly Placed[],
  arena: Arena,
  bales?: Arena['obstacles'],
) {
  return fit(self, others, arena, bales).size;
}

/** Never ease through a hard limit. Only growth back into open space can lag. */
export class VehicleScales {
  private readonly now = new Map<number, Fit>();
  private readonly models = new Map<number, VehicleBounds>();

  register(id: number, rig: VehicleBounds) {
    this.models.set(id, rig);
    return () => {
      if (this.models.get(id) === rig) {
        rig.extend(1);
        this.models.delete(id);
        this.now.delete(id);
      }
    };
  }

  get(id: number) {
    return this.now.get(id)?.size ?? 1;
  }

  update(
    vehicles: readonly Placed[],
    arena: Arena,
    bales: Arena['obstacles'],
    driverId: number | null,
    dt: number,
  ) {
    // All joints have moved. Measure every model before fitting the first pair.
    for (const rig of this.models.values()) rig.measure();
    const ease = 1 - Math.exp(-Math.min(dt, 0.1) * 4);
    for (const v of vehicles) {
      const goal =
        v.id === driverId
          ? { size: 1, extension: 1 }
          : fit(v, vehicles, arena, bales, this.models, driverId);
      const from = this.now.get(v.id);
      if (from && v.id !== driverId) {
        goal.size = Math.min(goal.size, from.size + (goal.size - from.size) * ease);
        goal.extension = Math.min(
          goal.extension,
          from.extension + (goal.extension - from.extension) * ease,
        );
      }
      this.now.set(v.id, goal);
      this.models.get(v.id)?.extend(goal.extension);
    }
    // A held vehicle can leave the set without unmounting when the pointer
    // crosses into a blocked cell. Don't carry its old size into that preview.
    if (this.now.size > vehicles.length)
      for (const id of this.now.keys()) if (!vehicles.some((v) => v.id === id)) this.now.delete(id);
  }
}

/** Measure exactly the pose drawn this frame, including turns through ±π. */
export function displayPose(v: SimVehicle, alpha: number) {
  return {
    id: v.id,
    kind: v.kind,
    x: v.px + (v.x - v.px) * alpha,
    z: v.pz + (v.z - v.pz) * alpha,
    angle: v.pangle + angleDifference(v.angle, v.pangle) * alpha,
  };
}

/** Where the parked fleet stands, by the middle of each footprint. */
export function parked(fleet: readonly OwnedVehicle[]) {
  return fleet
    .filter((v) => v.placed)
    .map((v) => {
      const [w, d] = footprint(v);
      return { id: v.id, x: v.x + w / 2, z: v.z + d / 2, angle: v.rotation, kind: v.kind };
    });
}

export type Held = ReturnType<typeof parked>[number] & { fits: boolean };
