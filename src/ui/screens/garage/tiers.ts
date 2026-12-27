import {
  PATHS,
  SURFACE_GRIP,
  upgradeAllowed,
  upgradePrice,
  type OwnedVehicle,
  type PathName,
  type Run,
} from '../../../sim/data';
import {
  armorDamageFactor,
  targetHeightRange,
  terrainHandlingFactor,
  toolIntervalTicks,
  vehicleStats,
  vehicleTool,
  type StrategyContext,
} from '../../../sim/capabilities';
import { hayHandling } from '../../../sim/hay';
import { upgradeFixes, type Advice } from '../../logic/advice';
import { firepower, type Firepower } from '../../logic/firepower';
import { BALLOON_NAMES, reachColumns, type ReachColumn } from '../../logic/reach';
import { forecast, type Threat } from '../../wave-forecast';

export const withTier = (v: OwnedVehicle, path: PathName, tier: number): OwnedVehicle => ({
  ...v,
  upgrades: { ...v.upgrades, [path]: Math.max(tier, v.upgrades[path]) },
});

/** Highest tier the rules still let this vehicle reach on a path. */
export function reachableTier(v: OwnedVehicle, path: PathName) {
  let step = v;
  while (upgradeAllowed(step, path)) step = withTier(step, path, step.upgrades[path] + 1);
  return step.upgrades[path];
}

/** Price of every step from the fitted tier up to `tier`. */
export function priceUpTo(run: Run, v: OwnedVehicle, path: PathName, tier: number) {
  let total = 0;
  for (let t = v.upgrades[path] + 1; t <= tier; t++) total += upgradePrice(run, v, path, t);
  return total;
}

export const damagePerSecond = (v: OwnedVehicle, ctx?: StrategyContext) =>
  (vehicleStats(v, ctx).damage * 60) / toolIntervalTicks(v, v.upgrades.speed === 5, false, ctx);

export interface Change {
  label: string;
  from: string;
  to: string;
}
/** What differs between two builds, most telling first, from the numbers the simulation uses. */
export function changesBetween(
  before: OwnedVehicle,
  after: OwnedVehicle,
  ctx?: StrategyContext,
): Change[] {
  const changes: Change[] = [];
  const add = (label: string, from: number, to: number, unit = '') => {
    const text = (n: number) => `${Number(n.toFixed(n < 2 ? 2 : 1))}${unit}`;
    if (text(from) !== text(to)) changes.push({ label, from: text(from), to: text(to) });
  };
  const a = vehicleStats(before, ctx),
    b = vehicleStats(after, ctx),
    tool = vehicleTool(before, ctx),
    next = vehicleTool(after, ctx);
  add('Reach', a.max, b.max, ' m');
  add('Range', a.range, b.range, ' m');
  add(
    'Against armor',
    armorDamageFactor(before, ctx) * 100,
    armorDamageFactor(after, ctx) * 100,
    '%',
  );
  add('Hooks', tool.targets, next.targets);
  add('Balloons per bale', tool.pierce, next.pierce);
  add('Splash', tool.splash, next.splash, ' m');
  add('Sweep', (tool.cone * 360) / Math.PI, (next.cone * 360) / Math.PI, '°');
  add('Damage', a.damage, b.damage);
  add(
    'Hits per second',
    60 / toolIntervalTicks(before, before.upgrades.speed === 5, false, ctx),
    60 / toolIntervalTicks(after, after.upgrades.speed === 5, false, ctx),
  );
  add('Speed', a.speed, b.speed, ' m/s');
  add('Grip', a.traction * 100, b.traction * 100, '%');
  if (before.upgrades.traction !== after.upgrades.traction) {
    const control = (v: OwnedVehicle, ground: number) => terrainHandlingFactor(v, ground, ctx) * 100;
    add('On oil', control(before, SURFACE_GRIP.oil), control(after, SURFACE_GRIP.oil), '%');
    add(
      'On rough ground',
      control(before, SURFACE_GRIP.rough),
      control(after, SURFACE_GRIP.rough),
      '%',
    );
    const hay = hayHandling(before, ctx),
      later = hayHandling(after, ctx);
    const push = (h: typeof hay) => (h.mode === 'push' ? h.pushSpeed : 0);
    add('Pushes hay', push(hay), push(later), ' m/s');
    if (hay.mode === 'crush' && later.mode === 'crush')
      add('Clears hay in', 1 / hay.crushRate, 1 / later.crushRate, ' s');
  }
  return changes;
}

export interface Pick {
  path: PathName;
  tier: number;
}
/**
 * The upgrade to look at first: what the recommendation names, then an affordable one that helps
 * with the coming wave, then the next step on the path the player has gone furthest.
 */
export function suggestedTier(run: Run, v: OwnedVehicle, advice: Advice): Pick {
  if (advice.kind === 'upgrade' && advice.vehicleId === v.id)
    return { path: advice.path, tier: advice.tier };
  const fleet = run.fleet.filter((o) => o.placed || o.id === v.id);
  const fix = upgradeFixes(run, forecast(run, fleet).threats, fleet).find(
    (f) => f.vehicle.id === v.id && f.total <= run.cash,
  );
  if (fix) return { path: fix.path, tier: fix.tier };
  const next = PATHS.filter((path) => upgradeAllowed(v, path))
    .map((path) => ({ path, tier: v.upgrades[path] + 1, cost: upgradePrice(run, v, path) }))
    .sort(
      (a, b) =>
        Number(b.cost <= run.cash) - Number(a.cost <= run.cash) ||
        b.tier - a.tier ||
        a.cost - b.cost,
    )[0];
  if (next) return { path: next.path, tier: next.tier };
  const path = [...PATHS].sort((a, b) => v.upgrades[b] - v.upgrades[a])[0];
  return { path, tier: v.upgrades[path] };
}

/** `armor` hurts the plain ones only, `blocked` is in height but every hit bounces off. */
type Cover = 'all' | 'part' | 'armor' | 'blocked' | 'none';
function coverOf(c: ReachColumn): Cover {
  if (c.full) return 'all';
  if (c.responders.length) return c.limits[0] === 'armor' ? 'armor' : 'part';
  return c.verdict === 'armor' ? 'blocked' : 'none';
}
const RANK: Record<Cover, number> = { none: 0, blocked: 0, armor: 1, part: 1, all: 2 };

export interface TierNews {
  column: ReachColumn;
  text: string;
}
/** Balloons of the coming wave that this vehicle gets at better with the new build. */
export function waveNews(
  threats: Threat[],
  before: OwnedVehicle,
  after: OwnedVehicle,
  ctx?: StrategyContext,
): TierNews[] {
  const old = reachColumns(threats, [before], ctx);
  return reachColumns(threats, [after], ctx).flatMap((column, i) => {
    const now = coverOf(column),
      was = coverOf(old[i]);
    if (RANK[now] <= RANK[was]) return [];
    if (was === 'armor' || was === 'blocked')
      return [{ column, text: now === 'all' ? 'armor no longer stops it' : 'hurts more of them' }];
    return [
      {
        column,
        text: `${now === 'all' ? 'all heights' : 'part of their height'}, was ${was === 'part' ? 'part' : 'none'}`,
      },
    ];
  });
}

const metres = (n: number) => `${Number(n.toFixed(1))} m`;
/** Why balloons stay out of reach of a fleet, for example "high-flyers stay above 6 m". */
function gapText(gap: Threat, fleet: OwnedVehicle[], ctx?: StrategyContext) {
  const name = gap.child
    ? 'the balloons carriers drop'
    : `${gap.armored && gap.kind !== 'armored' ? 'armored ' : ''}${BALLOON_NAMES[gap.kind]}`;
  const inHeight = fleet
    .map((v) => targetHeightRange(v, ctx))
    .filter(([a, b]) => b >= gap.min && a <= gap.max);
  if (gap.armored && !fleet.some((v) => armorDamageFactor(v, ctx) > 0) && inHeight.length)
    return `armor still protects the ${name}`;
  if (gap.coverage === 'partial') return `some ${name} still get past`;
  const top = Math.max(0, ...fleet.map((v) => targetHeightRange(v, ctx)[1]));
  return top < gap.min
    ? `${name} stay above ${metres(gap.min)}`
    : `${name} stay below ${metres(gap.max)}`;
}

export interface Verdict {
  tone: 'good' | 'warn' | 'plain';
  text: string;
  power?: { from: Firepower; to: Firepower };
  /** Nothing is out of reach any more, and it was before. */
  closes: boolean;
}
/** Whether the new build solves what is wrong with the coming wave, and if not, why. */
export function fixesWave(run: Run, before: OwnedVehicle, after: OwnedVehicle): Verdict | null {
  const deployed = run.fleet.filter((v) => v.placed);
  const others = deployed.filter((v) => v.id !== before.id);
  // A parked vehicle is judged as if it were deployed, so that the upgrade gets no credit for that.
  const old = forecast(run, [...others, before]).gaps,
    left = forecast(run, [...others, after]).gaps;
  const deploy = before.placed ? '' : ' once it is deployed';
  if (!before.placed && !old.length && forecast(run, deployed).gaps.length)
    return {
      tone: 'plain',
      closes: false,
      text: 'Deploying it closes the gap. It needs no upgrade for that.',
    };
  if (old.length) {
    if (!left.length)
      return {
        tone: 'good',
        closes: true,
        text: `Closes the gap in round ${run.round}${deploy}`,
      };
    const worst = [...left].sort((a, b) => b.count - a.count)[0];
    const better = left.reduce((n, t) => n + t.count, 0) < old.reduce((n, t) => n + t.count, 0);
    const why = gapText(worst, [...others, after], run);
    return {
      tone: 'warn',
      closes: false,
      text: `${better ? 'Helps, but' : `Doesn’t fix round ${run.round}:`} ${why}.`,
    };
  }
  const from = firepower(run, [...others, before]).level,
    to = firepower(run, [...others, after]).level;
  if (from === 'strong' || (from === to && from === 'fair')) return null;
  return from === to
    ? { tone: 'warn', closes: false, text: `Still too weak for round ${run.round}.` }
    : { tone: 'plain', closes: false, text: 'Firepower', power: { from, to } };
}

/** True when installing this tier is the best next step: the one gold button of the board. */
export function installIsTheFix(run: Run, advice: Advice, v: OwnedVehicle, { path, tier }: Pick) {
  if (tier <= v.upgrades[path] || tier > reachableTier(v, path)) return false;
  if (priceUpTo(run, v, path, tier) > run.cash || advice.kind === 'deploy') return false;
  if (advice.kind === 'upgrade' && advice.vehicleId === v.id && advice.path === path)
    return tier >= advice.tier;
  return !!fixesWave(run, v, withTier(v, path, tier))?.closes;
}
