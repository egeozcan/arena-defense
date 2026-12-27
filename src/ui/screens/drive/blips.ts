import { targetHeightRange, type StrategyContext } from '../../../sim/capabilities';
import type { BalloonKind, OwnedVehicle } from '../../../sim/data';
import type { Balloon } from '../../../sim/engine';

type Seen = Pick<Balloon, 'id' | 'kind' | 'layer' | 'x' | 'y' | 'z' | 'armor'>;
type Look = Pick<Seen, 'kind' | 'layer'>;
export interface Blip {
  /** The balloon it formed around. */
  id: number;
  x: number;
  z: number;
  count: number;
  /** The most frequent ones at a height this vehicle reaches, if there are any. */
  within?: Look;
  /** The most frequent ones above or below that. */
  beyond?: Look;
  above: boolean;
  below: boolean;
  armored: boolean;
}

function mostFrequent(balloons: Seen[]): Look | undefined {
  const kinds = new Map<BalloonKind, number>();
  for (const b of balloons) kinds.set(b.kind, (kinds.get(b.kind) ?? 0) + 1);
  if (!kinds.size) return undefined;
  const [kind] = [...kinds].reduce((a, b) => (b[1] > a[1] ? b : a));
  return { kind, layer: Math.max(...balloons.filter((b) => b.kind === kind).map((b) => b.layer)) };
}

/** Balloons on the radar. Those within `near` metres of each other become one mark with a count. */
export function blips(
  balloons: Seen[],
  vehicle: OwnedVehicle,
  near: number,
  ctx?: StrategyContext,
): Blip[] {
  const [low, high] = targetHeightRange(vehicle, ctx);
  const groups: Seen[][] = [];
  for (const b of balloons) {
    const group = groups.find(([first]) => Math.hypot(first.x - b.x, first.z - b.z) < near);
    if (group) group.push(b);
    else groups.push([b]);
  }
  return groups.map((members) => ({
    id: members[0].id,
    x: members.reduce((sum, b) => sum + b.x, 0) / members.length,
    z: members.reduce((sum, b) => sum + b.z, 0) / members.length,
    count: members.length,
    within: mostFrequent(members.filter((b) => b.y >= low && b.y <= high)),
    beyond: mostFrequent(members.filter((b) => b.y < low || b.y > high)),
    above: members.some((b) => b.y > high),
    below: members.some((b) => b.y < low),
    armored: members.some((b) => b.armor || b.kind === 'armored'),
  }));
}
