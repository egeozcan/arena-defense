import type {
  AbilityKind,
  ArenaKind,
  BalloonKind,
  Mode,
  OwnedVehicle,
  Run,
  VehicleKind,
} from './data';
import { POP_RUSH, type PopRushConfig } from './pop-rush';

export type WaveArchetype =
  | 'standard'
  | 'stampede'
  | 'convoy'
  | 'skyraid'
  | 'siege'
  | 'flank'
  | 'cascade';

export type ConditionId = 'crosswind' | 'updraft' | 'ambush' | 'regrowth' | 'slick' | 'hayfield';

export type DirectivePool = 'role' | 'structure' | 'tactics';

export type DirectiveId =
  | 'heavy_hydraulics'
  | 'air_superiority'
  | 'frontline_sweep'
  | 'heavy_artillery'
  | 'lean_fleet'
  | 'fleet_logistics'
  | 'scrap_pivot'
  | 'all_terrain'
  | 'pop_frenzy'
  | 'tactical_command'
  | 'pinpoint'
  | 'overclock_burst';

export type ContractId =
  | 'hazard_pay'
  | 'speed_clear'
  | 'compact_crew'
  | 'iron_discipline'
  | 'recovery_order';

export interface StrategyContext {
  mode: Mode;
  directives?: readonly DirectiveId[];
  fleet?: readonly Pick<OwnedVehicle, 'kind' | 'placed'>[];
  deployed?: readonly Pick<OwnedVehicle, 'kind' | 'placed'>[];
  tick?: number;
  contract?: ContractId;
}

export interface RoundPlan {
  archetype: WaveArchetype;
  conditions: ConditionId[];
  windDir: 1 | -1;
  flankGate: 0 | 1;
  surgeTick: number;
  contract?: ContractId;
}

export interface DirectiveMeta {
  id: DirectiveId;
  pool: DirectivePool;
  name: string;
  tag: string;
  upside: Record<Mode, string>;
  tradeoff: Record<Mode, string | null>;
}

export interface ArchetypeMeta {
  id: WaveArchetype;
  name: string;
  short: string;
  tip: string;
  budgetScale: number;
  weights: Record<BalloonKind, number>;
}

export interface ConditionMeta {
  id: ConditionId;
  name: string;
  tip: string;
}

export interface ContractMeta {
  id: ContractId;
  name: string;
  pill: string;
  summary: (run: Pick<Run, 'mode' | 'arena' | 'round' | 'seed'>) => string;
}

export const DIRECTIVE_ROUNDS: Record<Mode, readonly number[]> = {
  easy: [5, 11, 17],
  medium: [5, 13, 22, 31],
  hard: [5, 16, 28, 42],
};

export const DIRECTIVE_IDS: readonly DirectiveId[] = [
  'heavy_hydraulics',
  'air_superiority',
  'frontline_sweep',
  'heavy_artillery',
  'lean_fleet',
  'fleet_logistics',
  'scrap_pivot',
  'all_terrain',
  'pop_frenzy',
  'tactical_command',
  'pinpoint',
  'overclock_burst',
];

export const CONTRACT_IDS: readonly ContractId[] = [
  'hazard_pay',
  'speed_clear',
  'compact_crew',
  'iron_discipline',
  'recovery_order',
];

export const MUTUAL_EXCLUSIONS: readonly [DirectiveId, DirectiveId][] = [
  ['lean_fleet', 'fleet_logistics'],
  ['frontline_sweep', 'heavy_artillery'],
];

export const THEMED_ARCHETYPES: readonly Exclude<WaveArchetype, 'standard'>[] = [
  'stampede',
  'convoy',
  'skyraid',
  'siege',
  'flank',
  'cascade',
];

export const ARCHETYPES: Record<WaveArchetype, ArchetypeMeta> = {
  standard: {
    id: 'standard',
    name: 'Combined arms',
    short: 'Balanced',
    tip: 'Mixed pressure across both gates. Keep every height band and armor covered.',
    budgetScale: 1,
    weights: { basic: 0.39, layered: 0.26, armored: 0.145, high: 0.145, carrier: 0.06 },
  },
  stampede: {
    id: 'stampede',
    name: 'Swarm stampede',
    short: 'Stampede',
    tip: 'Dense opening flood of low and layered packs. Area sweeps and Pop Rush shine.',
    budgetScale: 1.06,
    weights: { basic: 0.55, layered: 0.35, armored: 0.04, high: 0.06, carrier: 0 },
  },
  convoy: {
    id: 'convoy',
    name: 'Iron convoy',
    short: 'Iron convoy',
    tip: 'Heavy armored column. Lean on Crush, Acid, Reinforced Mix, and Strongest targeting.',
    budgetScale: 1,
    weights: { basic: 0.18, layered: 0.22, armored: 0.44, high: 0.12, carrier: 0.04 },
  },
  skyraid: {
    id: 'skyraid',
    name: 'Sky raid',
    short: 'Sky raid',
    tip: 'Heavy high-altitude push. Prioritize Cranes, Blowers, Gust, and Highest targeting.',
    budgetScale: 0.92,
    weights: { basic: 0.23, layered: 0.3, armored: 0.12, high: 0.27, carrier: 0.08 },
  },
  siege: {
    id: 'siege',
    name: 'Carrier siege',
    short: 'Carrier siege',
    tip: 'Carriers enter early, dropping hay and low cargo. Target Most lives and bring hay clearers.',
    budgetScale: 0.96,
    weights: { basic: 0.22, layered: 0.3, armored: 0.14, high: 0.08, carrier: 0.26 },
  },
  flank: {
    id: 'flank',
    name: 'Flank blitz',
    short: 'Flank blitz',
    tip: 'Most of the wave pours through one gate. Shift short-range tools to that side.',
    budgetScale: 1,
    weights: { basic: 0.32, layered: 0.28, armored: 0.16, high: 0.14, carrier: 0.1 },
  },
  cascade: {
    id: 'cascade',
    name: 'Split storm',
    short: 'Split storm',
    tip: 'Staggered bursts of layered balloons that multiply when split. Focus fire or bring Demolisher.',
    budgetScale: 0.95,
    weights: { basic: 0.14, layered: 0.52, armored: 0.14, high: 0.14, carrier: 0.06 },
  },
};

export const CONDITIONS: Record<ConditionId, ConditionMeta> = {
  crosswind: {
    id: 'crosswind',
    name: 'Gale',
    tip: 'Cyclic gusts sweep balloons downwind. Positioning short-range tools downwind saves pursuit time.',
  },
  updraft: {
    id: 'updraft',
    name: 'Updraft',
    tip: 'Warm air lifts low and mid balloons higher (shown on the Reach Chart). Upgrade height or use mid-air tools.',
  },
  ambush: {
    id: 'ambush',
    name: 'Two-wave ambush',
    tip: 'A second faster surge erupts from the opposite gate. Split coverage or save Boost and Gust.',
  },
  regrowth: {
    id: 'regrowth',
    name: 'Regrowth bloom',
    tip: 'Regrowing balloons heal faster and appear more often. Use Strongest targeting and burst damage.',
  },
  slick: {
    id: 'slick',
    name: 'Slick floor',
    tip: 'Central oil and rough lanes punish low-traction chasers. Use dry edges, Traction, or ranged tools.',
  },
  hayfield: {
    id: 'hayfield',
    name: 'Hayfield',
    tip: 'Loose hay blocks lanes and flat shots. Bring Bulldozers, Traction pushing, or arcing Mixers.',
  },
};

export const DIRECTIVES: Record<DirectiveId, DirectiveMeta> = {
  heavy_hydraulics: {
    id: 'heavy_hydraulics',
    pool: 'role',
    name: 'Heavy Hydraulics',
    tag: 'Armor & splash',
    upside: {
      easy: '+0.35 armor factor on armor-capable tools (up to 1.85×) and +0.4 m splash on Mixer & splash tools.',
      medium: '+0.35 armor factor on armor-capable tools (up to 1.85×) and +0.4 m splash on Mixer & splash tools.',
      hard: '+0.35 armor factor on armor-capable tools (up to 1.85×) and +0.4 m splash on Mixer & splash tools.',
    },
    tradeoff: {
      easy: null,
      medium: 'Fleet tool interval +7% and drive speed −7%.',
      hard: 'Fleet tool interval +10% and drive speed −10%.',
    },
  },
  air_superiority: {
    id: 'air_superiority',
    pool: 'role',
    name: 'Air Command',
    tag: 'Sky control',
    upside: {
      easy: 'Crane & Blower +2 m range and +20% tool speed. Gust recharges 25% faster and lowers high-flyers 4.2 m.',
      medium: 'Crane & Blower +2 m range and +20% tool speed. Gust recharges 25% faster and lowers high-flyers 4.2 m.',
      hard: 'Crane & Blower +2 m range and +20% tool speed. Gust recharges 25% faster and lowers high-flyers 4.2 m.',
    },
    tradeoff: {
      easy: null,
      medium: 'Ground & mid tools −8% tool speed; Harvester & Dozer cost +12%.',
      hard: 'Ground & mid tools −12% tool speed; Harvester & Dozer cost +18%.',
    },
  },
  frontline_sweep: {
    id: 'frontline_sweep',
    pool: 'role',
    name: 'Frontline Sweep',
    tag: 'Close quarters',
    upside: {
      easy: 'Harvester, Dozer & Sprayer +22% tool speed and +0.45 m reach height.',
      medium: 'Harvester, Dozer & Sprayer +22% tool speed and +0.45 m reach height.',
      hard: 'Harvester, Dozer & Sprayer +22% tool speed and +0.45 m reach height.',
    },
    tradeoff: {
      easy: null,
      medium: 'Crane, Baler & Mixer −12% tool speed.',
      hard: 'Crane, Baler & Mixer −18% tool speed.',
    },
  },
  heavy_artillery: {
    id: 'heavy_artillery',
    pool: 'role',
    name: 'Long Barrel',
    tag: 'Ranged fire',
    upside: {
      easy: 'Baler, Mixer & Crane +20% damage and +1.5 m range; Baler +2 pierce.',
      medium: 'Baler, Mixer & Crane +20% damage and +1.5 m range; Baler +2 pierce.',
      hard: 'Baler, Mixer & Crane +20% damage and +1.5 m range; Baler +2 pierce.',
    },
    tradeoff: {
      easy: null,
      medium: 'Harvester, Dozer & Sprayer −15% tool speed; Baler, Mixer & Crane cost +10%.',
      hard: 'Harvester, Dozer & Sprayer −22% tool speed; Baler, Mixer & Crane cost +15%.',
    },
  },
  lean_fleet: {
    id: 'lean_fleet',
    pool: 'structure',
    name: 'Lean Crew',
    tag: 'Tall fleet',
    upside: {
      easy: 'While owning ≤ 4 vehicles: upgrades −15%, +20% damage, +18% tool speed, +15% drive speed.',
      medium: 'While owning ≤ 4 vehicles: upgrades −15%, +20% damage, +18% tool speed, +15% drive speed.',
      hard: 'While owning ≤ 5 vehicles: upgrades −15%, +20% damage, +18% tool speed, +15% drive speed.',
    },
    tradeoff: {
      easy: null,
      medium: 'Owning more than 4 vehicles cancels all bonuses and raises upgrade costs +15%.',
      hard: 'Owning more than 5 vehicles cancels all bonuses and raises upgrade costs +20%.',
    },
  },
  fleet_logistics: {
    id: 'fleet_logistics',
    pool: 'structure',
    name: 'Bulk Fleet',
    tag: 'Wide fleet',
    upside: {
      easy: 'Vehicle buys −20% and Tier 1–3 upgrades −15%. With ≥ 5 deployed: +12% drive & +10% tool speed.',
      medium: 'Vehicle buys −20% and Tier 1–3 upgrades −15%. With ≥ 5 deployed: +12% drive & +10% tool speed.',
      hard: 'Vehicle buys −20% and Tier 1–3 upgrades −15%. With ≥ 6 deployed: +12% drive & +10% tool speed.',
    },
    tradeoff: {
      easy: null,
      medium: 'Tier 4–5 upgrades cost +12%.',
      hard: 'Tier 4–5 upgrades cost +18%.',
    },
  },
  scrap_pivot: {
    id: 'scrap_pivot',
    pool: 'structure',
    name: 'Scrap & Pivot',
    tag: 'Adaptive roster',
    upside: {
      easy: 'Vehicles sell for 95% refund (was 70%); unique vehicle kinds (only 1 owned) gain +18% tool speed.',
      medium: 'Vehicles sell for 95% refund (was 70%); unique vehicle kinds (only 1 owned) gain +18% tool speed.',
      hard: 'Vehicles sell for 95% refund (was 70%); unique vehicle kinds (only 1 owned) gain +18% tool speed.',
    },
    tradeoff: {
      easy: null,
      medium: 'Cash from balloon pops −8%.',
      hard: 'Cash from balloon pops −12%.',
    },
  },
  all_terrain: {
    id: 'all_terrain',
    pool: 'structure',
    name: 'All-Terrain Crew',
    tag: 'Floor mastery',
    upside: {
      easy: '+0.20 traction, +8% drive speed, +18% mud/rough/oil speed, and +60% hay push & crush speed.',
      medium: '+0.20 traction, +8% drive speed, +18% mud/rough/oil speed, and +60% hay push & crush speed.',
      hard: '+0.20 traction, +8% drive speed, +18% mud/rough/oil speed, and +60% hay push & crush speed.',
    },
    tradeoff: {
      easy: null,
      medium: 'Ranged tools −0.4 m range; Harvester & Dozer −6% tool speed.',
      hard: 'Ranged tools −0.55 m range; Harvester & Dozer −9% tool speed.',
    },
  },
  pop_frenzy: {
    id: 'pop_frenzy',
    pool: 'tactics',
    name: 'Pop Frenzy',
    tag: 'Rush tempo',
    upside: {
      easy: 'Pop Rush triggers in 7 pops (was 10) and lasts 7 seconds (was 5 s).',
      medium: 'Pop Rush triggers in 7 pops (was 10) and lasts 7 seconds (was 5 s).',
      hard: 'Pop Rush triggers in 7 pops (was 10) and lasts 7 seconds (was 5 s).',
    },
    tradeoff: {
      easy: null,
      medium: 'Chain timeout tightens from 2.5 s to 1.8 s.',
      hard: 'Chain timeout tightens from 2.5 s to 1.55 s.',
    },
  },
  tactical_command: {
    id: 'tactical_command',
    pool: 'tactics',
    name: 'Command Desk',
    tag: 'Active abilities',
    upside: {
      easy: 'Global abilities cost −30%, all global & vehicle cooldowns −30%, Pitchfork radius 2.3 m.',
      medium: 'Global abilities cost −30%, all global & vehicle cooldowns −30%, Pitchfork radius 2.3 m.',
      hard: 'Global abilities cost −30%, all global & vehicle cooldowns −30%, Pitchfork radius 2.3 m.',
    },
    tradeoff: {
      easy: null,
      medium: 'Passive vehicle tool speed −8%.',
      hard: 'Passive vehicle tool speed −12%.',
    },
  },
  pinpoint: {
    id: 'pinpoint',
    pool: 'tactics',
    name: 'Precision Rig',
    tag: 'Targeting mastery',
    upside: {
      easy: 'Vehicles not on Nearest gain +35% damage, +2.0 m range, and +20% tool speed.',
      medium: 'Vehicles not on Nearest gain +35% damage, +2.0 m range, and +20% tool speed.',
      hard: 'Vehicles not on Nearest gain +35% damage, +2.0 m range, and +20% tool speed.',
    },
    tradeoff: {
      easy: null,
      medium: 'Aimed cone & splash −25%, Baler pierce −20%, Harvester/Dozer hit max 3 per swing, Nearest −10% tool speed.',
      hard: 'Aimed cone & splash −35%, Baler pierce −30%, Harvester/Dozer hit max 2 per swing, Nearest −15% tool speed.',
    },
  },
  overclock_burst: {
    id: 'overclock_burst',
    pool: 'tactics',
    name: 'Opening Surge',
    tag: 'Early blitz',
    upside: {
      easy: 'First 22 s of each wave: whole fleet +28% tool speed and +20% drive speed.',
      medium: 'First 22 s of each wave: whole fleet +28% tool speed and +20% drive speed.',
      hard: 'First 22 s of each wave: whole fleet +28% tool speed and +20% drive speed.',
    },
    tradeoff: {
      easy: null,
      medium: 'After 40 s: fleet tool speed −12% and drive speed −8%.',
      hard: 'After 40 s: fleet tool speed −16% and drive speed −12%.',
    },
  },
};

function hashRng(seed: number) {
  let state = seed | 0;
  return () => {
    let t = (state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function modeSalt(mode: Mode): number {
  return mode === 'easy' ? 1 : mode === 'medium' ? 2 : 3;
}

export function freshSeed(avoid?: number): number {
  let seed = 73429;
  for (let i = 0; i < 8; i++) {
    let raw = 0;
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      raw = buf[0];
    } else {
      raw = Math.floor(Math.random() * 0x7fffffff);
    }
    seed = 10000 + (raw % 989990000);
    if (seed !== avoid) break;
  }
  return seed;
}

export function expectedDirectivesFor(mode: Mode, round: number): number {
  let count = 0;
  for (const r of DIRECTIVE_ROUNDS[mode]) if (round >= r) count++;
  return count;
}

export function takenDirectivesCount(run: Pick<Run, 'directives' | 'skippedDirectives'>): number {
  return (run.directives?.length ?? 0) + (run.skippedDirectives ?? 0);
}

export function pendingDirective(
  run: Pick<Run, 'mode' | 'round' | 'directives' | 'skippedDirectives'>,
): boolean {
  return takenDirectivesCount(run) < expectedDirectivesFor(run.mode, run.round);
}

export function supplyGrantCash(round: number): number {
  return 150 + round * 12;
}

export function hasDirective(ctx: StrategyContext | undefined, id: DirectiveId): boolean {
  return !!ctx?.directives?.includes(id);
}

export function isMutuallyExclusive(a: DirectiveId, b: DirectiveId): boolean {
  return MUTUAL_EXCLUSIONS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function directivesValid(
  mode: Mode,
  directives: readonly DirectiveId[],
  skipped: number,
): boolean {
  if (skipped < 0 || !Number.isSafeInteger(skipped)) return false;
  if (mode === 'easy' && skipped > 0) return false;
  if (directives.length + skipped > DIRECTIVE_ROUNDS[mode].length) return false;
  const seen = new Set<DirectiveId>();
  for (const id of directives) {
    if (!DIRECTIVE_IDS.includes(id) || seen.has(id)) return false;
    for (const prev of seen) if (isMutuallyExclusive(prev, id)) return false;
    seen.add(id);
  }
  return true;
}

export function directiveChoices(
  run: Pick<Run, 'seed' | 'mode' | 'directives' | 'skippedDirectives'>,
): DirectiveId[] {
  const owned = new Set(run.directives ?? []);
  const draftIndex = takenDirectivesCount(run);
  const next = hashRng(run.seed + (draftIndex + 1) * 7919 + modeSalt(run.mode) * 199);
  const eligible = DIRECTIVE_IDS.filter(
    (id) => !owned.has(id) && ![...owned].some((o) => isMutuallyExclusive(o, id)),
  );
  const chosen: DirectiveId[] = [];
  const pools: DirectivePool[] = ['role', 'structure', 'tactics'];
  for (const pool of pools) {
    const candidates = eligible.filter(
      (id) => DIRECTIVES[id].pool === pool && !chosen.includes(id),
    );
    if (candidates.length) chosen.push(candidates[Math.floor(next() * candidates.length)]);
  }
  while (chosen.length < 3) {
    const rest = eligible.filter((id) => !chosen.includes(id));
    if (!rest.length) break;
    chosen.push(rest[Math.floor(next() * rest.length)]);
  }
  return chosen;
}

export function leanCap(mode: Mode): number {
  return mode === 'hard' ? 5 : 4;
}

export function bulkThreshold(mode: Mode): number {
  return mode === 'hard' ? 6 : 5;
}

export function ownedCount(ctx?: StrategyContext): number {
  return ctx?.fleet ? ctx.fleet.length : (ctx?.deployed?.length ?? 0);
}

export function deployedCount(ctx?: StrategyContext): number {
  if (ctx?.deployed) return ctx.deployed.length;
  return ctx?.fleet ? ctx.fleet.filter((v) => v.placed).length : 0;
}

export function isLeanActive(ctx?: StrategyContext): boolean {
  return !!ctx && hasDirective(ctx, 'lean_fleet') && ownedCount(ctx) <= leanCap(ctx.mode);
}

export function isLeanOverCap(ctx?: StrategyContext): boolean {
  return (
    !!ctx &&
    ctx.mode !== 'easy' &&
    hasDirective(ctx, 'lean_fleet') &&
    ownedCount(ctx) > leanCap(ctx.mode)
  );
}

export function isBulkActive(ctx?: StrategyContext): boolean {
  return !!ctx && hasDirective(ctx, 'fleet_logistics') && deployedCount(ctx) >= bulkThreshold(ctx.mode);
}

export function isSingletonOwned(ctx: StrategyContext | undefined, kind: VehicleKind): boolean {
  if (!ctx || !hasDirective(ctx, 'scrap_pivot')) return false;
  const list = ctx.fleet ?? ctx.deployed;
  if (!list) return false;
  let count = 0;
  for (const v of list) if (v.kind === kind) count++;
  return count === 1;
}

/** Opening Surge active phase: 1 = opening burst (<22s), -1 = fatigued (>=40s, Med/Hard), 0 = neutral. */
export function overclockPhase(ctx?: StrategyContext): -1 | 0 | 1 {
  if (!ctx || !hasDirective(ctx, 'overclock_burst') || ctx.tick === undefined) return 0;
  if (ctx.tick < 1320) return 1;
  if (ctx.tick >= 2400 && ctx.mode !== 'easy') return -1;
  return 0;
}

export function popRushConfig(ctx?: Pick<StrategyContext, 'mode' | 'directives'>): PopRushConfig {
  if (!ctx || !hasDirective(ctx, 'pop_frenzy')) return { ...POP_RUSH };
  return {
    ...POP_RUSH,
    charge: 7,
    durationTicks: 420,
    chainTicks: ctx.mode === 'hard' ? 93 : ctx.mode === 'medium' ? 108 : POP_RUSH.chainTicks,
  };
}

export function pitchforkRadius(ctx?: Pick<StrategyContext, 'directives'>): number {
  return hasDirective(ctx as StrategyContext | undefined, 'tactical_command') ? 2.3 : 1.5;
}

export function gustLowerAmount(ctx?: Pick<StrategyContext, 'directives'>): number {
  return hasDirective(ctx as StrategyContext | undefined, 'air_superiority') ? 4.2 : 3;
}

export function abilityCooldownFactor(
  ctx: Pick<StrategyContext, 'directives'> | undefined,
  kind: AbilityKind,
): number {
  let factor = 1;
  if (hasDirective(ctx as StrategyContext | undefined, 'tactical_command')) factor *= 0.7;
  if (kind === 'gust' && hasDirective(ctx as StrategyContext | undefined, 'air_superiority'))
    factor *= 0.75;
  return factor;
}

export function vehicleAbilityCooldownFactor(
  ctx: Pick<StrategyContext, 'directives'> | undefined,
): number {
  return hasDirective(ctx as StrategyContext | undefined, 'tactical_command') ? 0.7 : 1;
}

export function sellRefundRate(ctx?: Pick<StrategyContext, 'directives'>): number {
  return hasDirective(ctx as StrategyContext | undefined, 'scrap_pivot') ? 0.95 : 0.7;
}

export function hazardExtraFraction(mode: Mode): number {
  return mode === 'hard' ? 0.3 : mode === 'medium' ? 0.24 : 0.18;
}

export function popCashFactor(ctx?: Pick<StrategyContext, 'mode' | 'directives' | 'contract'>): number {
  if (!ctx) return 1;
  let factor = 1;
  if (hasDirective(ctx, 'scrap_pivot') && ctx.mode !== 'easy')
    factor *= ctx.mode === 'hard' ? 0.88 : 0.92;
  if (ctx.contract === 'hazard_pay') factor *= 1 / (1 + hazardExtraFraction(ctx.mode) * 0.55);
  return factor;
}

export function contractDriftScale(mode: Mode, contract?: ContractId): number {
  switch (contract) {
    case 'hazard_pay':
      return 1.1;
    case 'speed_clear':
      return mode === 'hard' ? 1.22 : mode === 'medium' ? 1.18 : 1.12;
    case 'iron_discipline':
      return mode === 'hard' ? 1.28 : mode === 'medium' ? 1.22 : 1.16;
    case 'recovery_order':
      return mode === 'hard' ? 1.25 : mode === 'medium' ? 1.2 : 1.15;
    default:
      return 1;
  }
}

export function contractHpScale(mode: Mode, contract?: ContractId): number {
  if (contract === 'iron_discipline')
    return mode === 'hard' ? 1.2 : mode === 'medium' ? 1.15 : 1.1;
  if (contract === 'recovery_order')
    return mode === 'hard' ? 1.25 : mode === 'medium' ? 1.2 : 1.15;
  return 1;
}

const CONDITION_FREE_ROUNDS = new Set([1, 2, 3, 6, 8, 10]);

export function isBenchmarkRound(round: number): boolean {
  return CONDITION_FREE_ROUNDS.has(round) || (round >= 20 && round % 10 === 0);
}

export function hasBaselineSurface(round: number): boolean {
  return (
    (round >= 5 && round % 5 === 0) ||
    (round >= 7 && round % 5 === 2) ||
    (round >= 12 && round % 5 === 3)
  );
}

export function hasBaselineHay(round: number): boolean {
  return round >= 4 && (round - 4) % 3 === 0;
}

function shuffledBlock(seed: number, mode: Mode, block: number): Exclude<WaveArchetype, 'standard'>[] {
  const arr = [...THEMED_ARCHETYPES];
  const next = hashRng(seed + block * 4099 + modeSalt(mode) * 131 + 17);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function adjustedBlock(
  seed: number,
  mode: Mode,
  block: number,
): Exclude<WaveArchetype, 'standard'>[] {
  let prevLast: Exclude<WaveArchetype, 'standard'> | null = null;
  let list = shuffledBlock(seed, mode, 0);
  for (let b = 0; b <= block; b++) {
    list = shuffledBlock(seed, mode, b);
    if (prevLast !== null && list[0] === prevLast) [list[0], list[1]] = [list[1], list[0]];
    prevLast = list[list.length - 1];
  }
  return list;
}

export function waveArchetype(round: number, seed: number, mode: Mode): WaveArchetype {
  if (round <= 6 || round === 8 || round === 10 || (round >= 20 && round % 10 === 0))
    return 'standard';
  if (mode === 'easy' && round <= 10) return 'standard';
  if (mode === 'medium' && round === 7) return 'standard';
  if (mode === 'medium' && round === 9) {
    const next = hashRng(seed + round * 1013 + 2);
    return next() < 0.45 ? 'flank' : 'standard';
  }
  if (mode === 'hard' && (round === 7 || round === 9)) {
    const next = hashRng(seed + round * 1013 + 3);
    return next() < 0.6 ? 'flank' : 'standard';
  }
  const idx = round - 11 - Math.floor((round - 11) / 10);
  const block = Math.floor(idx / THEMED_ARCHETYPES.length);
  const slot = idx % THEMED_ARCHETYPES.length;
  return adjustedBlock(seed, mode, block)[slot];
}

function eligibleConditionsFor(
  mode: Mode,
  round: number,
  archetype: WaveArchetype,
): ConditionId[] {
  if (isBenchmarkRound(round)) return [];
  if (mode !== 'hard' && round <= 6) return [];
  if (mode === 'hard' && (round === 4 || round === 5)) return ['crosswind'];
  const list: ConditionId[] = [];
  const baseSurface = hasBaselineSurface(round);
  const baseHay = hasBaselineHay(round);
  if (round >= 7 || mode === 'hard') list.push('crosswind');
  const ambushStart = mode === 'hard' ? 7 : mode === 'medium' ? 9 : 15;
  if (round >= ambushStart && archetype !== 'flank' && archetype !== 'skyraid')
    list.push('ambush');
  if (mode !== 'easy') {
    const updraftStart = mode === 'hard' ? 9 : 11;
    if (round >= updraftStart && archetype !== 'skyraid') list.push('updraft');
    const regrowthStart = mode === 'hard' ? 14 : 16;
    if (
      round >= regrowthStart &&
      archetype !== 'cascade' &&
      archetype !== 'skyraid' &&
      archetype !== 'convoy' &&
      archetype !== 'siege'
    )
      list.push('regrowth');
    if (round >= 11 && !baseSurface && archetype !== 'skyraid') list.push('slick');
    if (round >= 11 && !baseHay && archetype !== 'siege' && archetype !== 'skyraid')
      list.push('hayfield');
  }
  return list;
}

function conditionsCompatible(a: ConditionId, b: ConditionId): boolean {
  if (a === b) return false;
  // Avoid doubling two floor-only modifiers simultaneously so duals mix distinct tactical axes.
  if ((a === 'slick' && b === 'hayfield') || (a === 'hayfield' && b === 'slick')) return false;
  return true;
}

function rollRoundConditions(
  mode: Mode,
  round: number,
  seed: number,
  archetype: WaveArchetype,
  prevPrimary: ConditionId | null,
): ConditionId[] {
  const eligible = eligibleConditionsFor(mode, round, archetype);
  if (!eligible.length) return [];
  const next = hashRng(seed + round * 3571 + modeSalt(mode) * 613);
  if (mode === 'hard' && (round === 4 || round === 5)) {
    if (prevPrimary === 'crosswind') return [];
    return next() < 0.5 ? ['crosswind'] : [];
  }
  const chance = mode === 'easy' ? 0.42 : mode === 'medium' ? 0.65 : 0.75;
  if (next() >= chance) return [];
  const primaryPool = eligible.filter((c) => c !== prevPrimary);
  const pool = primaryPool.length ? primaryPool : eligible;
  const primary = pool[Math.floor(next() * pool.length)];
  const out: ConditionId[] = [primary];
  if (mode === 'hard' && round >= 25 && !isBenchmarkRound(round)) {
    const denseIdx = round - 25 - Math.floor((round - 25) / 10);
    if (denseIdx % 3 === 1) {
      const secondaryPool = eligible.filter((c) => conditionsCompatible(primary, c));
      if (secondaryPool.length) {
        out.push(secondaryPool[Math.floor(next() * secondaryPool.length)]);
      }
    }
  }
  return out;
}

export function roundConditions(
  mode: Mode,
  round: number,
  seed: number,
  archetype = waveArchetype(round, seed, mode),
): ConditionId[] {
  const start = Math.max(1, round - 9);
  let prev: ConditionId | null = null;
  let current: ConditionId[] = [];
  for (let r = start; r <= round; r++) {
    const arch = r === round ? archetype : waveArchetype(r, seed, mode);
    current = rollRoundConditions(mode, r, seed, arch, prev);
    prev = current[0] ?? null;
  }
  return current;
}

export function roundPlanFor(
  mode: Mode,
  round: number,
  seed: number,
  contract?: ContractId,
): RoundPlan {
  const archetype = waveArchetype(round, seed, mode);
  const conditions = roundConditions(mode, round, seed, archetype);
  const next = hashRng(seed + round * 6151 + modeSalt(mode) * 97);
  const windDir: 1 | -1 = next() < 0.5 ? 1 : -1;
  const flankGate: 0 | 1 = next() < 0.5 ? 0 : 1;
  return {
    archetype,
    conditions,
    windDir,
    flankGate,
    surgeTick: conditions.includes('ambush') ? 840 : 0,
    contract,
  };
}

export function roundPlan(run: Pick<Run, 'mode' | 'round' | 'seed' | 'contract'>): RoundPlan {
  return roundPlanFor(run.mode, run.round, run.seed, run.contract);
}

/** Unit threat cost used to keep themed waves balanced against the baseline budget. */
export function unitCost(kind: BalloonKind, round: number): number {
  if (kind === 'basic') return 1;
  if (kind === 'layered') {
    const layers = Math.min(4, 2 + Math.floor(round / 10));
    return 1 + 0.65 * (layers - 1);
  }
  if (kind === 'armored') return 2;
  if (kind === 'high') return 1.45;
  return 3.3;
}

export function regenIntervalTicks(
  mode: Mode,
  conditions: readonly ConditionId[],
): number {
  if (!conditions.includes('regrowth')) return 300;
  return mode === 'hard' ? 180 : 210;
}

/** Cyclic crosswind speed (m/s) at `tick` (0 during lull and first 3 s of entry). */
export function crosswindStrength(
  mode: Mode,
  conditions: readonly ConditionId[],
  tick: number,
): number {
  if (!conditions.includes('crosswind') || tick < 180) return 0;
  const phase = (tick - 180) % 600;
  if (phase >= 360) return 0;
  // Smooth 0.5 s ramp-in/out so balloons never jerk abruptly.
  const ramp = Math.min(1, phase / 30, (360 - phase) / 30);
  const peak = mode === 'hard' ? 0.85 : mode === 'medium' ? 0.65 : 0.45;
  return peak * ramp;
}

export function crosswindPeak(mode: Mode): number {
  return mode === 'hard' ? 0.85 : mode === 'medium' ? 0.65 : 0.45;
}

export function conditionDriftScale(
  mode: Mode,
  archetype: WaveArchetype,
  conditions: readonly ConditionId[],
): number {
  let scale = 1;
  if (conditions.includes('ambush'))
    scale *= mode === 'hard' ? 1.24 : mode === 'medium' ? 1.16 : 1.08;
  if (archetype === 'cascade') scale *= 1.08;
  return scale;
}

export function contractCap(mode: Mode, round: number): number {
  if (round <= 9) return 2;
  if (round <= 19) return 3;
  if (round <= 34) return mode === 'hard' && round >= 25 ? 5 : 4;
  return mode === 'hard' ? 6 : 5;
}

const roundTo5 = (n: number) => Math.round(n / 5) * 5;

export function speedClearDeadline(
  mode: Mode,
  arena: ArenaKind,
  round: number,
  ambush = false,
): number {
  const pad =
    arena === 'barn'
      ? mode === 'hard'
        ? 8
        : mode === 'medium'
          ? 4
          : 0
      : mode === 'hard'
        ? 14
        : mode === 'medium'
          ? 6
          : 0;
  const raw =
    arena === 'barn'
      ? Math.max(30, Math.min(80, roundTo5(28 + round * 0.65 + pad)))
      : Math.max(45, Math.min(135, roundTo5(40 + round * 1.45 + pad)));
  return raw + (ambush ? 6 : 0);
}

export function isContractRound(
  run: Pick<Run, 'mode' | 'round' | 'seed' | 'lives'>,
  maxLives: number,
): boolean {
  const start = run.mode === 'hard' ? 4 : run.mode === 'medium' ? 5 : 6;
  if (run.round < start) return false;
  if (run.lives < maxLives) return true;
  const chance = run.mode === 'hard' ? 0.65 : run.mode === 'medium' ? 0.6 : 0.55;
  const active = (r: number) => {
    if (r < start) return false;
    const next = hashRng(run.seed + r * 2687 + modeSalt(run.mode) * 419);
    return next() < chance;
  };
  // Prevent triple consecutive non-damaged dispatch streaks to curb cumulative snowball.
  if (active(run.round - 1) && active(run.round - 2)) return false;
  return active(run.round);
}

export function isContractEligible(
  run: Pick<Run, 'mode' | 'round' | 'seed' | 'lives' | 'fleet' | 'abilities'>,
  id: ContractId,
  maxLives: number,
): boolean {
  if (!isContractRound(run, maxLives)) return false;
  switch (id) {
    case 'hazard_pay':
    case 'speed_clear':
      return true;
    case 'compact_crew':
      return run.fleet.length > contractCap(run.mode, run.round);
    case 'iron_discipline':
      return (
        Object.keys(run.abilities).length > 0 || run.fleet.some((v) => v.upgrades.unique >= 3)
      );
    case 'recovery_order':
      return run.lives < maxLives;
  }
}

export function contractOffers(
  run: Pick<Run, 'mode' | 'arena' | 'round' | 'seed' | 'lives' | 'fleet' | 'abilities'> &
    Partial<Pick<Run, 'contract'>>,
  maxLives: number,
): ContractId[] {
  if (!isContractRound(run, maxLives)) return [];
  const damaged = run.lives < maxLives;
  const eligible = CONTRACT_IDS.filter((id) => isContractEligible(run, id, maxLives));
  // Independent per-contract deterministic score so adding/removing another eligible contract
  // does not reshuffle unrelated offers.
  const score = (id: ContractId) =>
    hashRng(
      run.seed +
        run.round * 1733 +
        modeSalt(run.mode) * 307 +
        (CONTRACT_IDS.indexOf(id) + 1) * 997,
    )();
  const ranked = [...eligible].sort((a, b) => {
    if (a === 'recovery_order') return -1;
    if (b === 'recovery_order') return 1;
    return score(a) - score(b);
  });
  const chosen = ranked.slice(0, 2);
  if (run.contract && eligible.includes(run.contract) && !chosen.includes(run.contract)) {
    if (damaged && chosen[0] === 'recovery_order') return ['recovery_order', run.contract];
    return chosen.length ? [run.contract, chosen[0]] : [run.contract];
  }
  return chosen;
}

export function contractReward(
  id: ContractId,
  round: number,
  mode: Mode,
): { cash: number; lives: number } {
  switch (id) {
    case 'hazard_pay':
      return { cash: roundTo5(60 + round * 2), lives: 0 };
    case 'speed_clear':
    case 'compact_crew':
    case 'iron_discipline':
      return { cash: 95 + round * 5, lives: 0 };
    case 'recovery_order':
      return {
        cash: 45 + round * 2,
        lives: mode === 'hard' ? 10 : mode === 'medium' ? 8 : 6,
      };
  }
}

export function contractLabel(
  id: ContractId,
  run: Pick<Run, 'mode' | 'arena' | 'round' | 'seed'>,
): { name: string; pill: string; rule: string; reward: string } {
  const reward = contractReward(id, run.round, run.mode);
  const plan = roundPlanFor(run.mode, run.round, run.seed);
  const cashText = `+$${reward.cash}`;
  switch (id) {
    case 'hazard_pay': {
      const pct = Math.round(hazardExtraFraction(run.mode) * 100);
      return {
        name: 'Double Shift',
        pill: '2× Shift',
        rule: `+${pct}% balloons, +10% drift speed`,
        reward: `${cashText} + extra pops`,
      };
    }
    case 'speed_clear': {
      const sec = speedClearDeadline(
        run.mode,
        run.arena,
        run.round,
        plan.conditions.includes('ambush'),
      );
      const drift = Math.round((contractDriftScale(run.mode, id) - 1) * 100);
      const clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
      return {
        name: 'Beat the Clock',
        pill: 'Timed',
        rule: `Clear under ${clock} (+${drift}% drift; miss forfeits clear bonus)`,
        reward: cashText,
      };
    }
    case 'compact_crew': {
      const cap = contractCap(run.mode, run.round);
      return {
        name: 'Skeleton Crew',
        pill: `≤${cap} Crew`,
        rule: `Deploy at most ${cap} vehicles`,
        reward: cashText,
      };
    }
    case 'iron_discipline': {
      const drift = Math.round((contractDriftScale(run.mode, id) - 1) * 100);
      const hp = Math.round((contractHpScale(run.mode, id) - 1) * 100);
      return {
        name: 'No Crutches',
        pill: 'No Abil.',
        rule: `No abilities, +${drift}% drift, +${hp}% tough HP`,
        reward: cashText,
      };
    }
    case 'recovery_order': {
      const hp = Math.round((contractHpScale(run.mode, id) - 1) * 100);
      const drift = Math.round((contractDriftScale(run.mode, id) - 1) * 100);
      return {
        name: 'Field Repair',
        pill: 'Repair',
        rule: `+${hp}% tough HP & +${drift}% drift; clear to heal`,
        reward: `${cashText} · +${reward.lives} lives`,
      };
    }
  }
}

export function unwantedParked<T>(
  run: Pick<Run, 'mode' | 'round' | 'contract'>,
  deployedCountValue: number,
  parked: T[],
): T[] {
  if (run.contract === 'compact_crew' && deployedCountValue >= contractCap(run.mode, run.round))
    return [];
  return parked;
}

export function compactOverCap(
  run: Pick<Run, 'mode' | 'round' | 'contract'>,
  deployedCountValue: number,
): number {
  if (run.contract !== 'compact_crew') return 0;
  return Math.max(0, deployedCountValue - contractCap(run.mode, run.round));
}

export function conditionBadge(id: ConditionId, windDir: 1 | -1): string {
  if (id === 'crosswind') return windDir > 0 ? 'Gale → East' : 'Gale ← West';
  return CONDITIONS[id].name;
}
