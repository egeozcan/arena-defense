import { armorDamageFactor, targetHeightRange } from '../sim/capabilities';
import type { OwnedVehicle } from '../sim/data';

export interface Reach {
  min: number;
  max: number;
  armor: boolean;
}
/** What `canTargetBalloon` needs to know about a vehicle, worked out once per frame. */
export function reachOf(v: OwnedVehicle): Reach {
  const [min, max] = targetHeightRange(v);
  return { min, max, armor: armorDamageFactor(v) > 0 };
}
export function reaches(reach: Reach, height: number, armored: boolean) {
  return height >= reach.min && height <= reach.max && (!armored || reach.armor);
}
