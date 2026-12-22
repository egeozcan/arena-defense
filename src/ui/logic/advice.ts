import {
  BALLOONS,
  MODES,
  PATHS,
  VEHICLES,
  price,
  upgradeAllowed,
  upgradePrice,
  waveFor,
  type OwnedVehicle,
  type PathName,
  type Run,
  type VehicleKind,
} from '../../sim/data';
import { forecast, recommendation, stockVehicle, type Threat } from '../wave-forecast';
import { firepower, type Firepower } from './firepower';
import { BALLOON_NAMES, segmentsFor } from './reach';

export type Advice = {
  title: string;
  body: string;
  /** Label for the button that does it, or null when there is nothing to press. */
  label: string | null;
  /** True when pressing the button improves the coming wave right now. The button is then gold. */
  fix: boolean;
  /**
   * Firepower now and after pressing the button, when more firepower is the point of it. Drawn as
   * "Too weak → Close" with `body` above it.
   */
  power?: { from: Firepower; to: Firepower };
  /** A second problem the button does not solve, in one line. */
  also?: string;
} & (
  | { kind: 'ready' }
  | { kind: 'deploy'; vehicleId: number }
  | { kind: 'buy'; vehicle: VehicleKind; cost: number }
  | { kind: 'upgrade'; vehicleId: number; path: PathName; tier: number; cost: number }
  | { kind: 'save'; vehicle: VehicleKind | null; cost: number }
);

/** Share of a threat's flight band that nothing in the fleet can hurt, weighted by its count. */
function exposure(threats: Threat[], fleet: OwnedVehicle[]) {
  return threats.reduce((sum, t) => {
    const open = segmentsFor(fleet, t.min, t.max, t.armored).filter((s) => s.verdict !== 'ok');
    if (!open.length) return sum;
    const band = t.max - t.min;
    return sum + t.count * (band ? open.reduce((n, s) => n + s.max - s.min, 0) / band : 1);
  }, 0);
}

/**
 * Lives the coming wave takes for certain: balloons that nothing in the fleet can hit at any height
 * they fly, still up when the clock runs out.
 */
export function livesAtStake(run: Run, fleet = run.fleet.filter((v) => v.placed)) {
  const lost = forecast(run, fleet).threats.filter(
    (t) => !t.child && segmentsFor(fleet, t.min, t.max, t.armored).every((s) => s.verdict !== 'ok'),
  );
  return waveFor(run.round, run.seed, run.mode)
    .filter((s) =>
      lost.some((t) => t.kind === s.kind && t.armored === (s.armor || s.kind === 'armored')),
    )
    .reduce((sum, s) => sum + (s.kind === 'layered' ? s.layer : BALLOONS[s.kind].lives), 0);
}

export interface UpgradeFix {
  vehicle: OwnedVehicle;
  path: PathName;
  tier: number;
  /** Price of every step from the current tier up to `tier`. */
  total: number;
  /** Price of the next step alone. */
  next: number;
  left: number;
}

/** Upgrades that would close part of the gap, cheapest useful tier per vehicle and path. */
export function upgradeFixes(run: Run, threats: Threat[], fleet: OwnedVehicle[]): UpgradeFix[] {
  const now = exposure(threats, fleet);
  if (!now) return [];
  const fixes: UpgradeFix[] = [];
  for (const vehicle of fleet)
    for (const path of PATHS) {
      let step = vehicle,
        total = 0;
      while (upgradeAllowed(step, path)) {
        total += upgradePrice(run, step, path);
        step = { ...step, upgrades: { ...step.upgrades, [path]: step.upgrades[path] + 1 } };
        const left = exposure(
          threats,
          fleet.map((v) => (v.id === vehicle.id ? step : v)),
        );
        if (left < now - 1e-6) {
          fixes.push({
            vehicle,
            path,
            tier: step.upgrades[path],
            total,
            next: upgradePrice(run, vehicle, path),
            left,
          });
          break;
        }
      }
    }
  return fixes.sort((a, b) => a.left - b.left || a.total - b.total);
}

/** Vehicle kinds that close the gap, best first. */
export function closingKinds(run: Run, fleet = run.fleet.filter((v) => v.placed)): VehicleKind[] {
  const { threats } = forecast(run, fleet);
  const now = exposure(threats, fleet);
  if (!now) return [];
  return (Object.keys(VEHICLES) as VehicleKind[])
    .map((kind) => ({
      kind,
      left: exposure(threats, [...fleet, stockVehicle(kind)]),
      cost: VEHICLES[kind].cost,
    }))
    .filter((c) => c.left < now - 1e-6)
    .sort((a, b) => a.left - b.left || a.cost - b.cost)
    .map((c) => c.kind);
}

const lower = (kind: VehicleKind) => VEHICLES[kind].short.toLowerCase();
const article = (word: string) => (/^[aeiou]/.test(word) ? 'an' : 'a');
const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;

function plural(t: Threat) {
  if (t.child) return 'balloons that carriers drop';
  return `${t.armored && t.kind !== 'armored' ? 'armored ' : ''}${BALLOON_NAMES[t.kind]}`;
}
/** What keeps the fleet from them: their height, or armor its tools bounce off. */
function gapVerb(gap: Threat, fleet: OwnedVehicle[]) {
  const verdicts = segmentsFor(fleet, gap.min, gap.max, gap.armored).map((s) => s.verdict);
  return verdicts.includes('out') ? 'fly out of reach' : 'can’t be hurt';
}
function gapTitle(gap: Threat, fleet: OwnedVehicle[]) {
  const name = plural(gap);
  const verdicts = segmentsFor(fleet, gap.min, gap.max, gap.armored).map((s) => s.verdict);
  if (verdicts.every((v) => v === 'armor')) return `Your tools bounce off ${gap.count} ${name}`;
  if (verdicts.includes('ok')) return `Some ${name} fly out of reach`;
  return `Nothing reaches the ${name}`;
}

const POWER_AFTER: Record<Firepower, string> = {
  light: 'It helps, but the fleet stays too weak. Use your abilities and drive one yourself.',
  fair: '',
  strong: '',
};

/**
 * The clock would win. Takes the cheapest affordable step that makes the fleet strong enough, or the
 * one that adds most when none does, and says which of the two it is.
 */
function strengthen(run: Run, fleet: OwnedVehicle[]): Advice | null {
  const now = firepower(run, fleet);
  if (now.level !== 'light') return null;
  const { gaps } = forecast(run, fleet);
  // One sentence per kind and reason, with or without armor.
  const missed = new Map<string, { gap: Threat; verb: string; count: number }>();
  for (const gap of gaps) {
    const verb = gapVerb(gap, fleet);
    const key = `${gap.kind} ${gap.child} ${verb}`;
    const known = missed.get(key);
    if (!known) missed.set(key, { gap, verb, count: gap.count });
    else {
      known.count += gap.count;
      if (!gap.armored) known.gap = gap;
    }
  }
  const also =
    [...missed.values()].map((m) => `${m.count} ${plural(m.gap)} ${m.verb}.`).join(' ') ||
    undefined;
  const title = gaps.length
    ? 'Your fleet is too weak for this wave'
    : 'In reach, but too much for the time';
  const buys = (Object.keys(VEHICLES) as VehicleKind[]).map((kind) => ({
    cost: price(run, VEHICLES[kind].cost),
    fleet: () => [...fleet, { ...stockVehicle(kind), id: -1, placed: true }],
    advice: (cost: number): Advice => ({
      kind: 'buy',
      vehicle: kind,
      cost,
      title,
      body: `With ${fleet.some((v) => v.kind === kind) ? 'one more' : article(lower(kind))} ${lower(kind)}:`,
      label: `Place ${lower(kind)}, ${dollars(cost)}`,
      fix: true,
    }),
  }));
  const upgrades = fleet.flatMap((v) =>
    (['attack', 'speed'] as const)
      .filter((path) => upgradeAllowed(v, path))
      .map((path) => {
        const tier = v.upgrades[path] + 1;
        const name = path === 'attack' ? 'Attack' : 'Speed';
        return {
          cost: upgradePrice(run, v, path),
          fleet: () =>
            fleet.map((o) =>
              o.id === v.id ? { ...v, upgrades: { ...v.upgrades, [path]: tier } } : o,
            ),
          advice: (cost: number): Advice => ({
            kind: 'upgrade',
            vehicleId: v.id,
            path,
            tier,
            cost,
            title,
            body: `With ${name} tier ${tier} on your ${lower(v.kind)}:`,
            label: `Upgrade ${lower(v.kind)}, ${dollars(cost)}`,
            fix: true,
          }),
        };
      }),
  );
  const options = [...buys, ...upgrades]
    .filter((o) => o.cost <= run.cash)
    .map((o) => ({ ...o, after: firepower(run, o.fleet()) }))
    .filter((o) => o.after.share - now.share > 0.01);
  const best =
    options.filter((o) => o.after.level !== 'light').sort((a, b) => a.cost - b.cost)[0] ??
    options.sort((a, b) => b.after.share - a.after.share || a.cost - b.cost)[0];
  if (best) {
    const advice = best.advice(best.cost);
    return {
      ...advice,
      body: POWER_AFTER[best.after.level] || advice.body,
      power: { from: now.level, to: best.after.level },
      also: also ?? (best.after.level === 'fair' ? 'Use your abilities too.' : undefined),
    };
  }
  return {
    kind: 'save',
    vehicle: null,
    cost: 0,
    title,
    body: 'Aim your abilities at the thickest crowd, or drive a vehicle yourself.',
    label: null,
    fix: false,
    also,
  };
}

/** The single most useful thing to do before the next wave. */
export function advise(run: Run): Advice {
  const advice = reachFirst(run);
  if (advice.power || advice.also || advice.kind === 'ready') return advice;
  const deployed = run.fleet.filter((v) => v.placed);
  return forecast(run, deployed).gaps.length &&
    deployed.length &&
    firepower(run, deployed).level === 'light'
    ? { ...advice, also: 'Your firepower is too weak as well.' }
    : advice;
}

function reachFirst(run: Run): Advice {
  const deployed = run.fleet.filter((v) => v.placed),
    parked = run.fleet.filter((v) => !v.placed);
  const info = forecast(run, deployed);
  const { threats } = info;
  const gap = [...info.gaps].sort((a, b) => exposure([b], deployed) - exposure([a], deployed))[0];

  if (!gap) {
    if (parked.length) {
      const v = parked[0];
      return {
        kind: 'deploy',
        vehicleId: v.id,
        title: `Your ${lower(v.kind)} is still parked`,
        body: 'Only deployed vehicles fight.',
        label: `Deploy ${lower(v.kind)}`,
        fix: true,
      };
    }
    const weak = deployed.length ? strengthen(run, deployed) : null;
    if (weak) return weak;
    const last = !run.freeplay && run.round >= MODES[run.mode].rounds;
    const next = last ? [] : forecast({ ...run, round: run.round + 1 }, deployed).gaps;
    return {
      kind: 'ready',
      title: 'Your fleet reaches all of them',
      body: next.length
        ? `Round ${run.round + 1} brings ${plural(next[0])} you can’t hit yet.`
        : 'Start when you’re ready.',
      label: null,
      fix: false,
    };
  }

  const now = exposure(threats, deployed);
  const title = deployed.length ? gapTitle(gap, deployed) : 'No vehicle on the floor yet';

  const counter = parked
    .map((v) => ({ v, left: exposure(threats, [...deployed, v]) }))
    .filter((c) => c.left < now - 1e-6)
    .sort((a, b) => a.left - b.left)[0];
  if (counter)
    return {
      kind: 'deploy',
      vehicleId: counter.v.id,
      title,
      body: deployed.length
        ? `Your ${lower(counter.v.kind)} can. It isn’t deployed yet.`
        : `Your ${lower(counter.v.kind)} is still parked.`,
      label: `Deploy ${lower(counter.v.kind)}`,
      fix: true,
    };

  const specialist = recommendation(gap);
  const kinds = closingKinds(run, deployed)
    .map((kind) => ({
      kind,
      cost: price(run, VEHICLES[kind].cost),
      left: exposure(threats, [...deployed, stockVehicle(kind)]),
    }))
    // Among equals, the vehicle built for the job goes first.
    .sort(
      (a, b) =>
        a.left - b.left ||
        Number(b.kind === specialist) - Number(a.kind === specialist) ||
        a.cost - b.cost,
    );
  const upgrades = upgradeFixes(run, threats, deployed);
  const buy = kinds.find((k) => k.cost <= run.cash);
  const upgrade = upgrades.find((u) => u.total <= run.cash);
  // Buying adds a whole vehicle, so an upgrade only wins when it closes more, or as much for less.
  const preferUpgrade =
    upgrade &&
    (!buy ||
      upgrade.left < buy.left - 1e-6 ||
      (Math.abs(upgrade.left - buy.left) < 1e-6 && upgrade.total < buy.cost));
  if (preferUpgrade) {
    const { vehicle, path, tier } = upgrade;
    const name =
      path === 'unique' ? VEHICLES[vehicle.kind].unique : path[0].toUpperCase() + path.slice(1);
    const many = tier > vehicle.upgrades[path] + 1;
    return {
      kind: 'upgrade',
      vehicleId: vehicle.id,
      path,
      tier,
      cost: upgrade.total,
      title,
      body: `${name} tier ${tier} on your ${lower(vehicle.kind)} fixes that${many ? ', all steps included' : ''}.`,
      label: `Upgrade ${lower(vehicle.kind)}, ${dollars(upgrade.total)}`,
      fix: true,
    };
  }
  if (buy) {
    const word = lower(buy.kind);
    const other = kinds.find((k) => k !== buy && k.cost < buy.cost && k.left <= buy.left + 1e-6);
    const cheaper = other
      ? ` So can ${article(lower(other.kind))} ${lower(other.kind)}, ${dollars(other.cost)}.`
      : '';
    return {
      kind: 'buy',
      vehicle: buy.kind,
      cost: buy.cost,
      title,
      body: deployed.length
        ? `${article(word) === 'an' ? 'An' : 'A'} ${word} can.${cheaper}`
        : `${article(word) === 'an' ? 'An' : 'A'} ${word} reaches this wave.`,
      label: `Place ${word}, ${dollars(buy.cost)}`,
      fix: true,
    };
  }
  // A gap nobody can afford to close must not hide a fleet that is too weak for the rest.
  const weak = deployed.length ? strengthen(run, deployed) : null;
  if (weak?.fix) return weak;
  const plan = [
    ...kinds.slice(0, 1).map((k) => ({
      vehicle: k.kind as VehicleKind | null,
      cost: k.cost,
      text: `${article(lower(k.kind))} ${lower(k.kind)}`,
    })),
    ...upgrades.slice(0, 1).map((u) => ({
      vehicle: null,
      cost: u.total,
      text: `${u.path === 'unique' ? VEHICLES[u.vehicle.kind].unique : u.path[0].toUpperCase() + u.path.slice(1)} tier ${u.tier} on your ${lower(u.vehicle.kind)}`,
    })),
  ].sort((a, b) => a.cost - b.cost)[0];
  return {
    kind: 'save',
    vehicle: plan?.vehicle ?? null,
    cost: plan?.cost ?? 0,
    title,
    body: plan
      ? `Save ${dollars(plan.cost - run.cash)} more for ${plan.text}. Abilities can help until then.`
      : 'Aim your abilities at them. Pitchfork pops at any height.',
    label: null,
    fix: false,
  };
}
