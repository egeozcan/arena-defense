import { footprint, type Arena, type OwnedVehicle } from '../sim/data';

/** Vehicles are drawn this much larger from above, where they are only a few dozen pixels wide. */
export const OVERVIEW_SCALE = 1.22;
interface Placed {
  id: number;
  x: number;
  z: number;
}

/**
 * How large a vehicle may be drawn: full overview size in the open, down to its true
 * size where it stands close to another vehicle, a wall or a stack.
 */
export function roomFor(
  self: Placed,
  others: readonly Placed[],
  arena: Arena,
  bales: Arena['obstacles'] = [],
) {
  let room = Infinity;
  for (const o of others)
    if (o.id !== self.id) room = Math.min(room, Math.hypot(o.x - self.x, o.z - self.z) / 2.65);
  const gap = Math.min(self.x, self.z, arena.width - self.x, arena.depth - self.z);
  room = Math.min(room, gap / 1.4);
  for (const list of [arena.obstacles, bales])
    for (const o of list) {
      if (o.loose && list === arena.obstacles && bales.length) continue;
      const dx = Math.max(0, Math.abs(self.x - o.x) - o.w / 2),
        dz = Math.max(0, Math.abs(self.z - o.z) - o.d / 2);
      room = Math.min(room, Math.hypot(dx, dz) / 1.4);
    }
  return Math.max(1, Math.min(OVERVIEW_SCALE, room));
}

/** Eased drawing sizes, by vehicle. */
export class VehicleScales {
  private readonly now = new Map<number, number>();

  get(id: number) {
    return this.now.get(id) ?? 1;
  }

  update(
    vehicles: readonly Placed[],
    arena: Arena,
    bales: Arena['obstacles'],
    large: boolean,
    dt: number,
  ) {
    const ease = 1 - Math.exp(-Math.min(dt, 0.1) * 4);
    for (const v of vehicles) {
      const goal = large ? roomFor(v, vehicles, arena, bales) : 1;
      const from = this.now.get(v.id);
      this.now.set(v.id, from === undefined ? goal : from + (goal - from) * ease);
    }
  }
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

export type Held = ReturnType<typeof parked>[number];
