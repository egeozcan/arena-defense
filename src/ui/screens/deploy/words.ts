import {
  VEHICLES,
  arenaFor,
  canPlace,
  waveFor,
  type Arena,
  type BalloonKind,
  type Obstacle,
  type OwnedVehicle,
  type Run,
  type VehicleKind,
} from '../../../sim/data';
import {
  armorDamageFactor,
  targetHeightRange,
  type StrategyContext,
} from '../../../sim/capabilities';
import {
  gustLowerAmount,
  regenIntervalTicks,
  roundPlan,
} from '../../../sim/strategy';
import { gatePlans } from '../../../render/gates';
import type { Advice } from '../../logic/advice';
import { segmentsFor, type ReachColumn } from '../../logic/reach';
import { popsFor } from '../../logic/wave-progress';
import { stockVehicle, type forecast, type Threat } from '../../wave-forecast';

type Briefing = ReturnType<typeof forecast>;

export const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
export const lower = (kind: VehicleKind) => VEHICLES[kind].short.toLowerCase();
export const an = (word: string) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
const metres = (n: number) => Number(n.toFixed(1)).toString();
export const several = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const listed = (words: string[]) =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
export const heights = (min: number, max: number) =>
  max - min < 0.05 ? `${metres(min)} m` : `${metres(min)} to ${metres(max)} m`;

/** Heights a vehicle works at, as its stats say it: without the tolerance the simulation adds. */
export const band = (v: OwnedVehicle, ctx?: StrategyContext) => {
  const [low, high] = targetHeightRange(v, ctx);
  return `Hits ${heights(Math.max(0, low + 0.15), high - 0.2)}`;
};

/** "Your dozer and harvesters" */
const your = (vehicles: OwnedVehicle[]) => {
  const names = vehicles.map((v) => lower(v.kind));
  return `Your ${listed(
    [...new Set(names)].map((n) => (names.indexOf(n) === names.lastIndexOf(n) ? n : `${n}s`)),
  )}`;
};

/** Balloons that nothing in the fleet can hurt at any height they fly. */
export function untouched(threats: Threat[], fleet: OwnedVehicle[], ctx?: StrategyContext) {
  return threats.filter((t) =>
    segmentsFor(fleet, t.min, t.max, t.armored, ctx).every((s) => s.verdict !== 'ok'),
  );
}
const count = (threats: Threat[]) => threats.reduce((n, t) => n + t.count, 0);

/**
 * Plain and armored balloons of a kind share one capsule where the fleet treats them alike, so that
 * two capsules side by side always mean a difference.
 */
export function mergeLanes(columns: ReachColumn[]): ReachColumn[] {
  const verdicts = (l: ReachColumn['lanes'][number]) =>
    l.segments.map((s) => `${s.min}-${s.max}-${s.verdict}`).join();
  return columns.map((c) => {
    const [plain, armored, ...rest] = c.lanes.filter((l) => !l.cargo);
    if (!plain || !armored || rest.length || verdicts(plain) !== verdicts(armored)) return c;
    const both = { ...plain, count: plain.count + armored.count };
    return { ...c, lanes: [both, ...c.lanes.filter((l) => l.cargo)] };
  });
}

/** The top of the fleet's reach cuts through the first column, where the chart would name it. */
export const cutAtLabel = ([first]: ReachColumn[]) =>
  !!first && first.responders.length > 0 && first.verdict !== 'ok';

/** Second line of Start wave: what is wrong in plain words, or what is about to happen. */
export function startLine({
  briefing,
  deployed,
  parked,
  tooWeak,
  advice,
  pendingDirective = false,
  compactOverCap = 0,
  ctx,
}: {
  briefing: Briefing;
  deployed: OwnedVehicle[];
  parked: OwnedVehicle[];
  tooWeak: boolean;
  advice: Advice;
  pendingDirective?: boolean;
  compactOverCap?: number;
  ctx?: StrategyContext;
}) {
  if (!deployed.length) return 'Place a vehicle first';
  if (pendingDirective)
    return ctx?.mode === 'easy' ? 'Crew perk waiting' : 'Yard directive waiting';
  if (compactOverCap > 0)
    return `Recall ${several(compactOverCap, 'vehicle')} for contract`;
  // The same problem as on the recommendation, when that is about firepower.
  if (tooWeak && advice.power) return 'Firepower too weak';
  const lost = count(untouched(briefing.gaps, deployed, ctx));
  if (lost) return `${lost} can’t be hit`;
  if (briefing.gaps.length) return `${count(briefing.gaps)} only partly in reach`;
  if (tooWeak) return 'Firepower too weak';
  if (parked.length)
    return parked.length === 1
      ? `${VEHICLES[parked[0].kind].short} still parked`
      : `${parked.length} still parked`;
  return `${several(briefing.total, 'balloon')}, ${several(deployed.length, 'vehicle')}`;
}

/** What the fleet reaches once the vehicle in hand stands on the floor. */
export function withThisLine(kind: VehicleKind, columns: ReachColumn[]) {
  const lanes = columns.flatMap((c) => c.lanes);
  const lost = lanes
    .filter((l) => l.segments.every((s) => s.verdict !== 'ok'))
    .reduce((n, l) => n + l.count, 0);
  if (lost) return `With this ${lower(kind)}, ${lost} still can’t be hit.`;
  if (lanes.some((l) => l.segments.some((s) => s.verdict !== 'ok')))
    return `With this ${lower(kind)}, some still fly out of reach.`;
  return `With this ${lower(kind)} you reach all of them.`;
}

const IN_THE_WAY: Record<Obstacle['kind'], string> = {
  hay: 'Hay in the way',
  stall: 'Shelter in the way',
  pile: 'Timber in the way',
  platform: 'Concrete in the way',
};
/** Why a vehicle does not fit here, or null when it does. */
export function whyNot(
  arena: Arena,
  fleet: OwnedVehicle[],
  vehicle: OwnedVehicle,
  x: number,
  z: number,
): string | null {
  if (canPlace(arena, fleet, vehicle, x, z)) return null;
  const fits = (obstacles: Obstacle[], others: OwnedVehicle[] = []) =>
    canPlace({ ...arena, obstacles }, others, vehicle, x, z);
  if (!fits([])) return 'Too close to the edge';
  const block = arena.obstacles.find((o) => !fits([o]));
  if (block) return IN_THE_WAY[block.kind];
  const neighbor = fleet.find((v) => !fits([], [v]));
  return neighbor ? `Too close to your ${lower(neighbor.kind)}` : 'No room here';
}

/** What a vehicle cannot do, for the card over the dock. */
export function cannot(v: OwnedVehicle, ctx?: StrategyContext) {
  const [low, high] = targetHeightRange(v, ctx);
  return [
    high < 6 && 'Not for high-flyers',
    low > 0.8 && 'Misses low balloons',
    !armorDamageFactor(v, ctx) && 'Can’t hurt armor',
  ].filter((s): s is string => !!s);
}

const NAMES = {
  basic: ['basic balloon', 'basic balloons'],
  layered: ['layered balloon', 'layered balloons'],
  armored: ['armored balloon', 'armored balloons'],
  high: ['high-flyer', 'high-flyers'],
  carrier: ['hay carrier', 'hay carriers'],
} as const;
export const kindWords = (kind: BalloonKind, n: number) => `${n} ${NAMES[kind][n === 1 ? 0 : 1]}`;
export function threatWords(t: Threat) {
  if (t.child) return `${several(t.count, 'balloon')} dropped by carriers`;
  const [one, many] = NAMES[t.kind];
  return `${t.count} ${t.armored && t.kind !== 'armored' ? 'armored ' : ''}${t.count === 1 ? one : many}`;
}

/** Title and first lines of the launch check: the worst problem, and what it costs. */
export function launchWords({
  briefing,
  deployed,
  parked,
  lives,
  pendingDirective = false,
  compactOverCap = 0,
  ctx,
}: {
  briefing: Briefing;
  deployed: OwnedVehicle[];
  parked: OwnedVehicle[];
  lives: number;
  pendingDirective?: boolean;
  compactOverCap?: number;
  ctx?: StrategyContext;
}): { title: string; body: string } {
  if (pendingDirective)
    return ctx?.mode === 'easy'
      ? {
          title: 'A crew perk is waiting',
          body: 'Choose a permanent crew perk before starting the wave.',
        }
      : {
          title: 'A yard directive is waiting',
          body: 'Choose a directive (or decline for a supply grant) before starting the wave.',
        };
  if (compactOverCap > 0)
    return {
      title: `Contract allows ${several(deployed.length - compactOverCap, 'vehicle')}`,
      body: `You have ${deployed.length} deployed. Recall ${several(compactOverCap, 'vehicle')} or switch back to Standard.`,
    };
  const bySize = (list: Threat[]) => [...list].sort((a, b) => b.count - a.count);
  const [worst, ...others] = bySize(untouched(briefing.gaps, deployed, ctx));
  if (worst) {
    const armor = segmentsFor(deployed, worst.min, worst.max, worst.armored, ctx).some(
      (s) => s.verdict === 'armor',
    );
    const rest = others.length ? `The same goes for ${listed(others.map(threatWords))}. ` : '';
    return {
      title: `${armor ? 'Tools bounce off' : 'Nothing reaches'} ${threatWords(worst)}`,
      body: `${rest}${others.length ? 'Together they' : 'They'} cost you ${several(lives, 'life', 'lives')} if they are still up when the clock runs out.`,
    };
  }
  const part = bySize(briefing.gaps)[0];
  if (part)
    return {
      title: `Some ${NAMES[part.child ? 'basic' : part.kind][1]} fly out of reach`,
      body: 'Any that stay there cost lives when the clock runs out.',
    };
  if (parked.length)
    return {
      title:
        parked.length === 1
          ? `Your ${lower(parked[0].kind)} is still parked`
          : `${parked.length} vehicles are still parked`,
      body: 'Only deployed vehicles fight.',
    };
  return {
    title: 'Time will run out',
    body: 'Your fleet reaches them all, but not within three minutes. Every balloon left costs lives.',
  };
}

export function waveIntro(run: Run) {
  const plan = roundPlan(run);
  const wave = waveFor(run.round, run.seed, run.mode, run.contract);
  const gates = gatePlans(run, arenaFor(run.arena, run.round, run.seed, run.mode)).length;
  const pops = wave.reduce((n, s) => n + popsFor(s), 0);
  let via = gates > 1 ? 'through both gates' : 'through one gate';
  if (plan.archetype === 'flank' && gates > 1) {
    const side = plan.flankGate === 0 ? 'West' : 'East';
    via = `mostly through the ${side} gate`;
  } else if (plan.conditions.includes('ambush') && gates > 1) {
    via = 'in two surges through both gates';
  }
  return `${several(wave.length, 'balloon')} ${via} in 3 minutes.${
    pops > wave.length ? ` Popping every layer takes ${pops.toLocaleString('en-US')} pops.` : ''
  }`;
}

export interface WaveFact {
  column: ReachColumn;
  title: string;
  /** What this kind does. */
  habit: string;
  /** What to know about the fleet and these balloons, one sentence each. */
  notes: string[];
}

const LAYERS = ['', 'One layer', 'Two layers', 'Three layers', 'Four layers', 'Five layers'];
function habit(column: ReachColumn, layers: number) {
  switch (column.kind) {
    case 'basic':
      return 'One pop and they are gone.';
    case 'layered':
      if (layers < 2) return 'One layer: one pop and they are gone.';
      return `${LAYERS[layers] ?? `${layers} layers`}: ${layers === 2 ? 'the first pop' : 'every pop but the last'} sets two smaller balloons free.`;
    case 'armored':
      return 'Slow and tough. Light tools bounce off.';
    case 'high':
      return 'They stay high above most tools.';
    case 'carrier':
      return 'Each drops three balloons near the ground, and a hay bale.';
  }
}

/** A stock vehicle of each kind that would cover the whole column. */
function counters(column: ReachColumn, ctx?: StrategyContext) {
  return (Object.keys(VEHICLES) as VehicleKind[]).filter((kind) =>
    column.lanes.every((l) =>
      l.segments.every((s) =>
        segmentsFor([stockVehicle(kind)], s.min, s.max, l.armored, ctx).every(
          (x) => x.verdict === 'ok',
        ),
      ),
    ),
  );
}

/** Everything the details drawer says about the kinds in the wave, from the ground up. */
export function waveFacts(run: Run, columns: ReachColumn[], layers: number): WaveFact[] {
  const deployed = run.fleet.filter((v) => v.placed),
    parked = run.fleet.filter((v) => !v.placed);
  const gustDrop = gustLowerAmount(run);
  return columns.map((column) => {
    const notes: string[] = [];
    const hits = (v: OwnedVehicle) =>
      column.lanes.some((l) =>
        l.segments.some((s) =>
          segmentsFor([v], s.min, s.max, l.armored, run).some((x) => x.verdict === 'ok'),
        ),
      );
    if (column.shielded)
      notes.push(
        `${column.shielded} of them ${column.shielded === 1 ? 'wears' : 'wear'} added armor.`,
      );
    if (!column.responders.length) {
      const armor = column.lanes.some((l) => l.segments.some((s) => s.verdict === 'armor'));
      if (deployed.length)
        notes.push(armor ? 'Your tools bounce off them.' : 'No tool on the floor reaches them.');
      const ready = parked.find(hits);
      if (ready) notes.push(`Your ${lower(ready.kind)} does, but it isn’t deployed yet.`);
      const others = counters(column, run).filter((kind) => kind !== ready?.kind);
      const gust =
        column.kind === 'high' &&
        deployed.some((v) =>
          segmentsFor(
            [v],
            Math.max(2, column.min - gustDrop),
            Math.max(2, column.max - gustDrop),
            false,
            run,
          ).some((s) => s.verdict === 'ok'),
        );
      const help = [
        ...others.slice(0, 2).map((kind) => an(lower(kind))),
        ...(gust ? ['Gust'] : []),
      ];
      if (help.length) {
        const words =
          help.length > 1 ? `${help.slice(0, -1).join(', ')} or ${help.at(-1)}` : help[0];
        notes.push(`${words[0].toUpperCase()}${words.slice(1)} helps${ready ? ' too' : ''}.`);
      }
    }
    const few = column.responders.slice(column.full);
    const low = few.filter((v) => targetHeightRange(v, run)[1] < column.max),
      high = few.filter((v) => !low.includes(v) && targetHeightRange(v, run)[0] > column.min);
    few.forEach((v, i) => {
      if (column.limits[i] === 'armor') notes.push(`${your([v])} can’t hurt the armored ones.`);
      else if (!low.includes(v) && !high.includes(v))
        notes.push(`${your([v])} can’t get at the balloons they drop.`);
    });
    const byHeight = (vs: OwnedVehicle[]) =>
      vs.filter((v) => column.limits[few.indexOf(v)] !== 'armor');
    for (const [group, end] of [
      [byHeight(low), 'lower'],
      [byHeight(high), 'higher'],
    ] as const) {
      if (!group.length) continue;
      const [from, to] = targetHeightRange(group[0], run);
      const limit =
        group.length > 1
          ? ''
          : end === 'lower'
            ? `, up to ${metres(to - 0.2)} m`
            : `, from ${metres(from + 0.15)} m`;
      notes.push(
        `${your(group)} only ${group.length > 1 ? 'reach' : 'reaches'} the ${end} ones${limit}.`,
      );
    }
    return {
      column,
      title: `${kindWords(column.kind, column.count)}, ${heights(column.min, column.max)} high`,
      // That they fly high is said by the note already.
      habit: column.kind === 'high' && !column.responders.length ? '' : habit(column, layers),
      notes: [...new Set(notes)],
    };
  });
}

/** Balloons that do something of their own in this wave. */
export function trickWords(
  { fleeing, regen }: Pick<Briefing, 'fleeing' | 'regen'>,
  run?: Pick<Run, 'mode' | 'round' | 'seed' | 'contract'>,
) {
  const regenSec = run ? regenIntervalTicks(run.mode, roundPlan(run).conditions) / 60 : 5;
  const secText = Number(regenSec.toFixed(1)).toString();
  return [
    fleeing && `${fleeing} dodge vehicles that come close.`,
    regen && `${regen} grow back after ${secText} seconds without a hit.`,
  ].filter((s): s is string => !!s);
}

/** What lies on the floor this round. */
export function groundWords(arena: Arena, { oil, rough }: Pick<Briefing, 'oil' | 'rough'>) {
  const hay = arena.obstacles.filter((o) => o.loose).length;
  return [
    hay && `${several(hay, 'loose hay bale')} to clear, push or drive around.`,
    rough && `${several(rough, 'rough patch', 'rough patches')}: slower travel.`,
    oil && `${several(oil, 'oil slick')}: weak steering and braking.`,
  ].filter((s): s is string => !!s);
}
