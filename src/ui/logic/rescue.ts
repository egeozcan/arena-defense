import { canTargetBalloon, type StrategyContext } from '../../sim/capabilities';
import type { AbilityKind, OwnedVehicle } from '../../sim/data';
import { gustLowerAmount } from '../../sim/strategy';

/** How long a gust keeps high-flyers down, in seconds of the wave. */
export const GUST_SECONDS = 10;

export interface Rescue {
  ability: Extract<AbilityKind, 'gust' | 'pitchfork'>;
  /** How many of the stranded balloons it helps with. */
  helps: number;
}

/** The ready ability that still gets at balloons no vehicle in the arena can hit, or null. */
export function rescueFor(
  stranded: { kind: string; float: number; armor: boolean }[],
  fleet: OwnedVehicle[],
  ready: (kind: AbilityKind) => boolean,
  ctx?: StrategyContext,
): Rescue | null {
  if (!stranded.length) return null;
  if (ready('gust')) {
    const drop = gustLowerAmount(ctx);
    // A gust pulls high-flyers down, but never below 2 m.
    const lowered = stranded.filter(
      (b) =>
        b.kind === 'high' &&
        fleet.some((v) => canTargetBalloon(v, Math.max(2, b.float - drop), b.armor, ctx)),
    );
    if (lowered.length) return { ability: 'gust', helps: lowered.length };
  }
  return ready('pitchfork') ? { ability: 'pitchfork', helps: stranded.length } : null;
}
