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
const TURNS = 16;
const FAR = [1.7, 2.2, 2.8, 3.5];

/**
 * Finds a place near its cab for a name `wide` by `tall` metres: off every other vehicle, off the
 * names that have a place already, and where it was before if that is still about as good.
 */
export function placeTag(
  tag: Tag,
  wide: number,
  tall: number,
  map: FleetMap,
  taken: readonly { u: number; v: number; wide: number; tall: number }[],
  crowded: (left: number, right: number, bottom: number, top: number) => number,
) {
  const price = (aside: number, lift: number) => {
    const [u, v] = [tag.u + aside, tag.v + lift];
    const box = [u - wide / 2, u + wide / 2, v - tall / 2, v + tall / 2] as const;
    const { own, others } = map.cover(tag.id, ...box);
    let cost = others * 30 + own * 9 + Math.hypot(aside * 0.75, lift) + crowded(...box) * 0.35;
    for (const o of taken)
      if (Math.abs(o.u - u) < (o.wide + wide) / 2 && Math.abs(o.v - v) < (o.tall + tall) / 2)
        cost += 40;
    return cost;
  };
  let best = tag.aside || tag.lift ? price(tag.aside, tag.lift) - 1.5 : Infinity,
    [aside, lift] = [tag.aside, tag.lift];
  for (const far of FAR)
    for (let i = 0; i < TURNS; i++) {
      const turn = (i / TURNS) * Math.PI * 2,
        // Names are wide, so beside the vehicle they have to stand further off.
        a = Math.sin(turn) * (far + wide * 0.3),
        l = -Math.cos(turn) * far;
      const cost = price(a, l);
      if (cost < best) [best, aside, lift] = [cost, a, l];
    }
  tag.aside = aside;
  tag.lift = lift;
}
