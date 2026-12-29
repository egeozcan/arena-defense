import type { BalloonKind, OwnedVehicle, Run } from '../../sim/data';
import { armorDamageFactor, targetHeightRange, type StrategyContext } from '../../sim/capabilities';
import { forecast, heightLabel, type Threat } from '../wave-forecast';
import { KIND_ORDER } from './wave-progress';

/** `ok` can be hit, `armor` is in height but the damage bounces, `out` is beyond every tool. */
export type Verdict = 'ok' | 'armor' | 'out';
export interface Segment {
  min: number;
  max: number;
  verdict: Verdict;
}
/** One lane of a column: plain and armored balloons of a kind can have different verdicts. */
export interface Lane {
  key: string;
  count: number;
  armored: boolean;
  /** Ground-level balloons a carrier drops. */
  cargo: boolean;
  segments: Segment[];
}
export interface ReachColumn {
  kind: BalloonKind;
  name: string;
  count: number;
  /** Balloons of this kind that wear added armor. */
  shielded: number;
  min: number;
  max: number;
  lanes: Lane[];
  verdict: Verdict;
  /** Vehicles that can hit at least part of this column, those that cover all of it first. */
  responders: OwnedVehicle[];
  /** How many of them cover all of it: whole height, added armor and dropped cargo. */
  full: number;
  /** What holds back each of the others, in the order of `responders` after the full ones. */
  limits: ('height' | 'armor')[];
  label: string;
}

/** How the interface speaks of several of them. */
export const BALLOON_NAMES: Record<BalloonKind, string> = {
  basic: 'basic balloons',
  layered: 'layered balloons',
  armored: 'armored balloons',
  high: 'high-flyers',
  carrier: 'hay carriers',
};

const RANK: Record<Verdict, number> = { ok: 0, armor: 1, out: 2 };
const EPSILON = 1e-6;

/** Split a flight band into the parts the fleet can hit and the parts it cannot. */
export function segmentsFor(
  fleet: OwnedVehicle[],
  min: number,
  max: number,
  armored: boolean,
  ctx?: StrategyContext,
): Segment[] {
  const reach = fleet.map((v) => ({
    range: targetHeightRange(v, ctx),
    hurts: !armored || armorDamageFactor(v, ctx) > 0,
  }));
  const at = (height: number): Verdict => {
    const here = reach.filter(({ range: [low, high] }) => height >= low && height <= high);
    return here.some((r) => r.hurts) ? 'ok' : here.length ? 'armor' : 'out';
  };
  if (max - min < EPSILON) return [{ min, max, verdict: at(min) }];
  const cuts = [
    min,
    ...reach.flatMap(({ range }) => range).filter((h) => h > min + EPSILON && h < max - EPSILON),
    max,
  ].sort((a, b) => a - b);
  const segments: Segment[] = [];
  for (let i = 1; i < cuts.length; i++) {
    if (cuts[i] - cuts[i - 1] < EPSILON) continue;
    const verdict = at((cuts[i] + cuts[i - 1]) / 2);
    const last = segments.at(-1);
    if (last?.verdict === verdict) last.max = cuts[i];
    else segments.push({ min: cuts[i - 1], max: cuts[i], verdict });
  }
  return segments;
}

const VERDICT_TEXT: Record<Verdict, string> = {
  ok: 'your fleet can hit all of them',
  armor: 'your fleet reaches them but cannot break the armor',
  out: 'not all of them are in reach',
};

/** Columns for the reach chart: one per balloon kind, from the ground up. */
export function reachColumns(
  threats: Threat[],
  fleet: OwnedVehicle[],
  ctx?: StrategyContext,
): ReachColumn[] {
  const groups = new Map<BalloonKind, Threat[]>();
  for (const t of threats) {
    const kind = t.child ? 'carrier' : t.kind;
    groups.set(kind, [...(groups.get(kind) ?? []), t]);
  }
  return [...groups]
    .map(([kind, list]) => {
      const lanes = list
        .map((t) => ({
          key: t.key,
          count: t.count,
          armored: t.armored,
          cargo: t.child,
          segments: segmentsFor(fleet, t.min, t.max, t.armored, ctx),
        }))
        .sort((a, b) => Number(a.armored) - Number(b.armored));
      const own = list.filter((t) => !t.child);
      const min = Math.min(...own.map((t) => t.min)),
        max = Math.max(...own.map((t) => t.max));
      const verdict = lanes
        .flatMap((l) => l.segments)
        .reduce<Verdict>((worst, s) => (RANK[s.verdict] > RANK[worst] ? s.verdict : worst), 'ok');
      const count = own.reduce((n, t) => n + t.count, 0);
      const shielded =
        kind === 'armored' ? 0 : own.filter((t) => t.armored).reduce((n, t) => n + t.count, 0);
      const credits = fleet
        .map((v) => ({
          v,
          parts: list.flatMap((t) => segmentsFor([v], t.min, t.max, t.armored, ctx)),
        }))
        .filter(({ parts }) => parts.some((s) => s.verdict === 'ok'))
        .map(({ v, parts }) => ({
          v,
          full: parts.every((s) => s.verdict === 'ok'),
          limit: parts.some((s) => s.verdict === 'out') ? ('height' as const) : ('armor' as const),
        }))
        .sort((a, b) => Number(b.full) - Number(a.full));
      const responders = credits.map((c) => c.v);
      const name = BALLOON_NAMES[kind];
      return {
        kind,
        name,
        count,
        shielded,
        min,
        max,
        lanes,
        verdict,
        responders,
        full: credits.filter((c) => c.full).length,
        limits: credits.filter((c) => !c.full).map((c) => c.limit),
        label: `${count} ${name}, ${heightLabel(min, max)} high${shielded ? `, ${shielded} with armor` : ''}: ${VERDICT_TEXT[verdict]}`,
      };
    })
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
}

/**
 * Plain and armored balloons of a kind share one capsule where the fleet treats them alike, so that
 * two capsules side by side always mean a difference.
 */
export function mergeLanes(columns: ReachColumn[]): ReachColumn[] {
  const verdicts = (l: Lane) =>
    l.segments.map((s) => `${s.min}-${s.max}-${s.verdict}`).join();
  return columns.map((c) => {
    const [plain, armored, ...rest] = c.lanes.filter((l) => !l.cargo);
    if (!plain || !armored || rest.length || verdicts(plain) !== verdicts(armored)) return c;
    const both = { ...plain, count: plain.count + armored.count };
    return { ...c, lanes: [both, ...c.lanes.filter((l) => l.cargo)] };
  });
}

/** Heights at least one vehicle of the fleet can work at, merged where they touch. */
export function fleetReach(fleet: OwnedVehicle[], ctx?: StrategyContext): [number, number][] {
  const zones: [number, number][] = [];
  for (const [low, high] of fleet
    .map((v) => targetHeightRange(v, ctx))
    .sort((a, b) => a[0] - b[0])) {
    const last = zones.at(-1);
    if (last && low <= last[1] + EPSILON) last[1] = Math.max(last[1], high);
    else zones.push([Math.max(0, low), high]);
  }
  return zones;
}

export function waveColumns(run: Run, fleet = run.fleet.filter((v) => v.placed)) {
  const ctx: StrategyContext = { ...run, deployed: fleet };
  return reachColumns(forecast(run, fleet).threats, fleet, ctx);
}

/** Low heights decide most waves, so they get most of the axis. */
const STOPS: [number, number][] = [
  [0, 0],
  [3, 0.46],
  [6, 0.66],
];
export interface Axis {
  top: number;
  ticks: number[];
  /** Height in metres to a share of the axis, 0 at the ground and 1 at the top. */
  at: (metres: number) => number;
}
export function reachAxis(columns: Pick<ReachColumn, 'max'>[], highlight?: [number, number]): Axis {
  const highest = Math.max(0, ...columns.map((c) => c.max));
  if (highest <= 3) {
    return { top: 3, ticks: [0, 3], at: (m) => Math.min(1, Math.max(0, m / 3)) };
  }
  const wanted = Math.max(highest + 0.4, Math.min(highlight?.[1] ?? 0, 14), 7);
  const top = Math.min(16, Math.ceil(wanted));
  const stops: [number, number][] = [...STOPS, [top, 1]];
  return {
    top,
    ticks: [0, 3, 6, top],
    at(m) {
      if (m <= 0) return 0;
      for (let i = 1; i < stops.length; i++) {
        const [h, y] = stops[i],
          [h0, y0] = stops[i - 1];
        if (m <= h) return y0 + ((m - h0) / (h - h0)) * (y - y0);
      }
      return 1;
    },
  };
}

/**
 * Widens the axis where a band out of reach starts close to the fleet's zone, so that the gap between
 * them can always be seen. `least` is the share of the plot a real gap gets at the minimum.
 */
export function openGaps(
  axis: Axis,
  zones: [number, number][],
  outside: [number, number][],
  least: number,
): Axis {
  let at = axis.at;
  const pairs = outside
    .flatMap(([low, high]) =>
      zones.flatMap(([from, to]): [number, number][] =>
        low > to ? [[to, low]] : from > high ? [[high, from]] : [],
      ),
    )
    // Only the gaps with nothing in between.
    .filter(
      ([low, high]) =>
        ![...zones, ...outside].some(([from, to]) => from < high - 1e-6 && to > low + 1e-6),
    )
    .sort((a, b) => a[0] - b[0]);
  for (const [low, high] of pairs) {
    const from = at(low),
      to = at(high),
      size = to - from;
    if (size <= 0 || size >= least) continue;
    const old = at,
      rest = (1 - least) / (1 - size),
      start = from * rest;
    at = (m) => {
      const y = old(m);
      if (y <= from) return y * rest;
      if (y >= to) return start + least + (y - to) * rest;
      return start + ((y - from) / size) * least;
    };
  }
  return { ...axis, at };
}
