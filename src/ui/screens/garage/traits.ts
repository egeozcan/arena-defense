import { VEHICLES, type OwnedVehicle, type Run, type VehicleKind } from '../../../sim/data';
import {
  armorDamageFactor,
  vehicleStats,
  vehicleTool,
  type StrategyContext,
} from '../../../sim/capabilities';
import { unwantedParked } from '../../../sim/strategy';
import type { Game } from '../../game/useGame';
import { threatName } from '../../wave-forecast';

const GOOD_AT: Record<VehicleKind, string> = {
  harvester: 'Clears low crowds',
  sprayer: 'Sprays whole groups',
  excavator: 'Breaks armor',
  crane: 'Hits high-flyers',
  baler: 'Shoots through rows',
  blower: 'Hits high-flyers',
  bulldozer: 'Sweeps low crowds',
  mixer: 'Splashes groups',
};

/** What a vehicle is good at, and up to two things it cannot do in its present build. */
export function traits(
  v: OwnedVehicle,
  ctx?: StrategyContext,
): { good: string; limits: string[] } {
  const { min, max } = vehicleStats(v, ctx),
    armor = armorDamageFactor(v, ctx),
    limits: string[] = [];
  if (min > 0) limits.push(`Misses below ${min} m`);
  // High-flyers start at 6 m.
  if (max < 6) limits.push(`Stays below ${Number(max.toFixed(2))} m`);
  if (armor === 0) limits.push('Can’t hurt armor yet');
  else if (armor <= 0.5) limits.push('Weak against armor');
  if (v.kind === 'excavator' && !vehicleTool(v, ctx).splash) limits.push('One balloon at a time');
  return { good: GOOD_AT[v.kind], limits: limits.slice(0, 2) };
}

/** "Harvester", or "Harvester 2" when there are several. */
export function fleetName(fleet: OwnedVehicle[], v: OwnedVehicle) {
  const same = fleet.filter((o) => o.kind === v.kind);
  return VEHICLES[v.kind].short + (same.length > 1 ? ` ${same.indexOf(v) + 1}` : '');
}

type State = Pick<Game, 'run' | 'advice' | 'briefing' | 'deployed' | 'parked' | 'tooWeak'>;
const kindOf = (run: Run, id: number) => run.fleet.find((v) => v.id === id)!.kind;

/** The recommendation in one sentence, for the strip at the top. */
export function stripLine({ run, advice, briefing }: State) {
  if (advice.kind === 'deploy' && briefing.gaps.length)
    return `Your ${VEHICLES[kindOf(run, advice.vehicleId)].short.toLowerCase()} reaches these. Deploy it.`;
  return advice.title;
}

/** What waits in the arena, under "To the arena". */
export function forwardLine({ run, advice, briefing, deployed, parked, tooWeak }: State) {
  const extra = unwantedParked(run, deployed.length, parked);
  if (advice.kind === 'deploy' && extra.some((v) => v.id === advice.vehicleId)) {
    const name = VEHICLES[kindOf(run, advice.vehicleId)].short.toLowerCase();
    return briefing.gaps.length ? `Deploy ${name} to close the gap` : `Deploy your ${name}`;
  }
  if (!deployed.length) return parked.length ? 'Deploy your fleet' : 'You have no vehicle yet';
  const lost = briefing.gaps.filter((g) => g.coverage === 'uncovered');
  if (lost.length) return `${lost.reduce((n, g) => n + g.count, 0)} can’t be hit`;
  if (briefing.gaps.length)
    return `Some ${threatName(briefing.gaps[0]).toLowerCase()} can’t be hit`;
  if (tooWeak) return 'Firepower too weak';
  return `Round ${run.round}, ${briefing.total} balloons`;
}
