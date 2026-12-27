import {
  ABILITIES,
  MODES,
  PATHS,
  TARGETS,
  VEHICLES,
  arenaFor,
  fitFleet,
  newRun,
  type Mode,
  type OwnedVehicle,
  type PathName,
  type Run,
} from '../sim/data';
import {
  CONTRACT_IDS,
  DIRECTIVE_IDS,
  contractOffers,
  directivesValid,
  type ContractId,
  type DirectiveId,
} from '../sim/strategy';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function knownKey<T extends object>(value: unknown, choices: T): value is keyof T {
  return typeof value === 'string' && Object.hasOwn(choices, value);
}

function integer(value: unknown, min = 0): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function savedUpgrades(value: unknown): value is Record<PathName, number> {
  if (!record(value) || Object.keys(value).some((path) => !PATHS.some((known) => known === path)))
    return false;
  const levels: number[] = [];
  for (const path of PATHS) {
    const level = value[path];
    if (!integer(level) || level > 5) return false;
    if (level > 0) levels.push(level);
  }
  return levels.length <= 2 && levels.filter((level) => level >= 3).length <= 1;
}

function savedAbilities(value: unknown): value is Run['abilities'] {
  return (
    record(value) &&
    Object.entries(value).every(
      ([kind, tier]) => knownKey(kind, ABILITIES) && integer(tier) && tier <= 2,
    )
  );
}

function savedVehicle(value: unknown): value is OwnedVehicle {
  return (
    record(value) &&
    integer(value.id, 1) &&
    knownKey(value.kind, VEHICLES) &&
    typeof value.placed === 'boolean' &&
    finite(value.x) &&
    finite(value.z) &&
    finite(value.rotation) &&
    TARGETS.some((target) => target === value.targeting) &&
    integer(value.spent) &&
    savedUpgrades(value.upgrades)
  );
}

function savedRun(value: unknown): value is Run {
  if (
    !record(value) ||
    value.version !== 1 ||
    !knownKey(value.mode, MODES) ||
    (value.arena !== 'barn' && value.arena !== 'yard') ||
    !integer(value.round, 1) ||
    !integer(value.cash) ||
    !integer(value.lives, 1) ||
    !integer(value.seed, -Number.MAX_SAFE_INTEGER) ||
    !integer(value.nextId, 1) ||
    typeof value.freeplay !== 'boolean' ||
    !savedAbilities(value.abilities) ||
    !Array.isArray(value.fleet) ||
    !value.fleet.every(savedVehicle)
  )
    return false;
  if (
    value.directives !== undefined &&
    (!Array.isArray(value.directives) ||
      !value.directives.every(
        (id): id is DirectiveId => typeof id === 'string' && DIRECTIVE_IDS.includes(id as DirectiveId),
      ))
  )
    return false;
  if (value.skippedDirectives !== undefined && !integer(value.skippedDirectives, 0)) return false;
  if (
    !directivesValid(
      value.mode as Mode,
      (value.directives as DirectiveId[] | undefined) ?? [],
      (value.skippedDirectives as number | undefined) ?? 0,
    )
  )
    return false;
  if (
    value.contract !== undefined &&
    (typeof value.contract !== 'string' || !CONTRACT_IDS.includes(value.contract as ContractId))
  )
    return false;
  // Waves are allocated eagerly. This generous save-only bound prevents a
  // corrupted freeplay round from exhausting memory during the first render.
  if (value.round > (value.freeplay ? 10000 : MODES[value.mode].rounds)) return false;
  const ids = new Set<number>();
  for (const vehicle of value.fleet) {
    if (ids.has(vehicle.id) || vehicle.id >= value.nextId) return false;
    ids.add(vehicle.id);
  }
  return true;
}

export function parseSavedRun(serialized: string | null): Run {
  try {
    const run = JSON.parse(serialized || 'null');
    if (savedRun(run)) {
      const repaired: Run = {
        ...run,
        fleet: fitFleet(arenaFor(run.arena, run.round, run.seed, run.mode), run.fleet),
      };
      if (
        repaired.contract &&
        !contractOffers(repaired, MODES[repaired.mode].lives).includes(repaired.contract)
      ) {
        delete repaired.contract;
      }
      return repaired;
    }
  } catch {}
  return newRun();
}
