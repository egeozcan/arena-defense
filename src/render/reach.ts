import { armorDamageFactor, targetHeightRange, type StrategyContext } from '../sim/capabilities';
import type { OwnedVehicle } from '../sim/data';

export interface Reach {
  min: number;
  max: number;
  armor: boolean;
}
/** What `canTargetBalloon` needs to know about a vehicle, worked out once per frame. */
export function reachOf(v: OwnedVehicle, ctx?: StrategyContext): Reach {
  const [min, max] = targetHeightRange(v, ctx);
  return { min, max, armor: armorDamageFactor(v, ctx) > 0 };
}
export function reaches(reach: Reach, height: number, armored: boolean) {
  return height >= reach.min && height <= reach.max && (!armored || reach.armor);
}
