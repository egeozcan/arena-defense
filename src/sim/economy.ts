import {
  ABILITIES,
  MODES,
  VEHICLES,
  VEHICLE_ABILITIES,
  price,
  vehiclePrice,
  type AbilityKind,
  type OwnedVehicle,
  type Run,
  type VehicleKind,
} from './data';
import {
  abilityCooldownFactor,
  hasDirective,
  isContractEligible,
  sellRefundRate,
  vehicleAbilityCooldownFactor,
  type StrategyContext,
} from './strategy';

function replacementCost(run: Run) {
  return Math.min(...(Object.keys(VEHICLES) as VehicleKind[]).map((k) => vehiclePrice(run, k)));
}

export function sellRefund(run: Pick<Run, 'directives'>, v: Pick<OwnedVehicle, 'spent'>) {
  return Math.floor(v.spent * sellRefundRate(run));
}

export function abilityCost(run: Run, kind: AbilityKind) {
  const tier = run.abilities[kind];
  const discount = hasDirective(run, 'tactical_command') ? 0.7 : 1;
  return price(run, ABILITIES[kind].price * (tier === 0 ? 0.5 : 1) * discount);
}

export function abilityCooldownTicks(
  run: Pick<Run, 'abilities' | 'directives'>,
  kind: AbilityKind,
  tier = run.abilities[kind] ?? 0,
) {
  return Math.round(
    ABILITIES[kind].cooldown * 60 * (tier >= 1 ? 0.8 : 1) * abilityCooldownFactor(run, kind),
  );
}

export function vehicleAbilityCooldownTicks(
  ctx: Pick<StrategyContext, 'directives'> | undefined,
  kind: VehicleKind,
) {
  return Math.round(VEHICLE_ABILITIES[kind].cooldown * 60 * vehicleAbilityCooldownFactor(ctx));
}

export function canBuyAbility(run: Run, kind: AbilityKind) {
  const remaining = run.cash - abilityCost(run, kind);
  return (
    run.abilities[kind] !== 2 &&
    remaining >= 0 &&
    (run.fleet.length > 0 || remaining >= replacementCost(run))
  );
}

export function purchaseAbility(run: Run, kind: AbilityKind): Run {
  if (!canBuyAbility(run, kind)) return run;
  const tier = run.abilities[kind];
  return {
    ...run,
    cash: run.cash - abilityCost(run, kind),
    abilities: { ...run.abilities, [kind]: tier === undefined ? 0 : tier + 1 },
  };
}

export function canSellVehicle(run: Run, id: number) {
  const vehicle = run.fleet.find((v) => v.id === id);
  return (
    !!vehicle &&
    (run.fleet.length > 1 || run.cash + sellRefund(run, vehicle) >= replacementCost(run))
  );
}

export function sellVehicle(run: Run, id: number): Run {
  if (!canSellVehicle(run, id)) return run;
  const vehicle = run.fleet.find((v) => v.id === id)!;
  const fleet = run.fleet.filter((v) => v.id !== id);
  const next: Run = {
    ...run,
    cash: run.cash + sellRefund(run, vehicle),
    fleet,
  };
  if (next.contract && !isContractEligible(next, next.contract, MODES[next.mode].lives)) {
    delete next.contract;
  }
  return next;
}
