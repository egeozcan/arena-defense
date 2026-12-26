import { VEHICLES, type OwnedVehicle } from '../sim/data';
import type { FleetMap } from './fleet-map';

/** What the fleet rail calls each vehicle: its kind, and a number once there are two of it. */
export function fleetNames(fleet: readonly Pick<OwnedVehicle, 'id' | 'kind'>[]) {
  const names = new Map<number, string>();
  for (const [i, v] of fleet.entries()) {
    const alike = fleet.filter((o) => o.kind === v.kind).length > 1;
    const nth = fleet.slice(0, i + 1).filter((o) => o.kind === v.kind).length;
    names.set(v.id, VEHICLES[v.kind].short + (alike ? ` ${nth}` : ''));
  }
  return names;
}

export interface Tag {
  id: number;
  /** Where the vehicle's cab is and where its name goes, in metres on the screen. */
  u: number;
  v: number;
  /** From the cab. */
  aside: number;
  lift: number;
}
const DIRECTIONS = Array.from({ length: 24 }, (_, i) => {
  const turn = (i / 24) * Math.PI * 2;
  return [Math.sin(turn), -Math.cos(turn)];
});

/** Try the previous position first. A name must fit in full, including its pointer.
 * Hide it if every nearby position would cover the action or a panel. */
export function placeTag(tag: Tag, wide: number, tall: number, map: FleetMap) {
  const half = wide / 2,
    high = tall / 2;
  const price = (aside: number, lift: number) => {
    const u = tag.u + aside,
      v = tag.v + lift;
    if (map.occupied(u - half, u + half, v - high, v + high)) return Infinity;
    const distance = Math.hypot(aside, lift);
    // Prefer a pointer that meets the intended vehicle first.
    for (let d = 0; d < distance; d += 0.3) {
      const index = map.at(u - (aside * d) / distance, v - (lift * d) / distance);
      if (index >= 0) return distance + (map.patches[index].id === tag.id ? 0 : 4);
    }
    return distance;
  };
  let { aside, lift } = tag;
  let best = aside || lift ? price(aside, lift) - 1 : Infinity;
  for (let far = 0.85; far <= 5 && far < best; far += 0.4) {
    for (const [x, y] of DIRECTIONS) {
      const a = x * (far + half),
        l = y * (far + high);
      const cost = price(a, l);
      if (cost < best) {
        best = cost;
        aside = a;
        lift = l;
      }
    }
  }
  if (!Number.isFinite(best)) return false;
  tag.aside = aside;
  tag.lift = lift;
  const u = tag.u + aside,
    v = tag.v + lift;
  map.reserve(u - half, u + half, v - high, v + high);
  return true;
}
