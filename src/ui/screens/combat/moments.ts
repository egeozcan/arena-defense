/** What the combat screen says about a moment of the wave. Pure, so it can be tested without a screen. */
import {
  BALLOONS,
  VEHICLES,
  type AbilityKind,
  type OwnedVehicle,
  type Run,
  type VehicleKind,
} from '../../../sim/data';
import { canTargetBalloon, type StrategyContext } from '../../../sim/capabilities';
import { abilityCooldownTicks } from '../../../sim/economy';
import type { Balloon, PopEvent, SimVehicle } from '../../../sim/engine';
import type { FleetState } from '../../hud/FleetRail';
import { BALLOON_NAMES } from '../../logic/reach';
import { GUST_SECONDS, type Rescue } from '../../logic/rescue';
import { stockVehicle } from '../../wave-forecast';

const WORK: Record<VehicleKind, string> = {
  harvester: 'Cutting',
  sprayer: 'Spraying',
  excavator: 'Smashing',
  crane: 'Hoisting',
  baler: 'Baling',
  blower: 'Blowing',
  bulldozer: 'Shoving',
  mixer: 'Pouring',
};

type Live = Pick<
  SimVehicle,
  'kind' | 'state' | 'target' | 'wait' | 'yieldUntil' | 'upgrades' | 'targeting' | 'boostUntil'
>;

/** One or two words for what a vehicle is doing. `status` is the simulation's own account of it. */
export function liveState(v: Live, status: string, tick: number): FleetState {
  if (v.state === 'clearing')
    return { text: 'Clearing hay', icon: 'hit', tone: 'info', full: 'Hay is in the way' };
  if (status.startsWith('Out of reach'))
    return {
      text: 'Can’t reach',
      icon: 'alert',
      tone: 'warn',
      full: 'Every balloon left flies above or below its tool',
    };
  if (status === 'Armor needs upgrades')
    return {
      text: 'Too weak',
      icon: 'shield',
      tone: 'warn',
      full: 'Its tool bounces off the armor that is left',
    };
  if (status === 'Waiting for balloons' || status === 'Wave cleared')
    return { text: 'Waiting', icon: 'clock', tone: 'dim', full: 'No balloon to go for right now' };
  if (v.state === 'stuck')
    return { text: 'Stuck', icon: 'alert', tone: 'warn', full: 'Looking for another way' };
  if (v.yieldUntil > tick || v.state === 'yielding' || v.wait > 30)
    return { text: 'Waiting', icon: 'clock', tone: 'dim', full: 'Letting another vehicle pass' };
  if (v.state === 'attacking') return { text: WORK[v.kind], icon: 'hit', tone: 'good' };
  return { text: 'Chasing', icon: 'arrow', tone: 'info', full: 'On its way to a balloon' };
}

export function clock(seconds: number) {
  const whole = Math.max(0, Math.ceil(seconds - 1e-6));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Lives it costs to let these go. */
export function livesFor(balloons: Pick<Balloon, 'kind' | 'layer'>[]) {
  return balloons.reduce(
    (sum, b) => sum + (b.kind === 'layered' ? b.layer : BALLOONS[b.kind].lives),
    0,
  );
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}
const a = (word: string) => `${/^[aeiou]/i.test(word) ? 'An' : 'A'} ${word}`;
const short = (kind: VehicleKind) => VEHICLES[kind].short.toLowerCase();

type Stranded = Pick<Balloon, 'kind' | 'float' | 'armor'>;

/** "22 high-flyers are out of reach" */
export function strandedText(
  list: Stranded[],
  fleet: OwnedVehicle[],
  ctx?: StrategyContext,
) {
  const [first] = list;
  const one = list.every((b) => b.kind === first.kind);
  const armored = list.every((b) => b.armor);
  const many = one ? BALLOON_NAMES[first.kind] : 'balloons';
  const name = `${armored && first.kind !== 'armored' ? 'armored ' : ''}${list.length === 1 ? many.slice(0, -1) : many}`;
  const shielded =
    armored && list.every((b) => fleet.some((v) => canTargetBalloon(v, b.float, false, ctx)));
  if (shielded) return `Nothing can hurt ${list.length} ${name}`;
  return `${list.length} ${name} ${list.length === 1 ? 'is' : 'are'} out of reach`;
}

/** What the ready ability would do about them. */
export function rescueText({ ability, helps }: Rescue, stranded: Stranded[]) {
  if (ability === 'pitchfork')
    return stranded.every((b) => b.armor)
      ? 'Pitchfork goes through armor'
      : 'Pitchfork hits at any height';
  const who =
    helps < stranded.length ? `${helps} of them` : stranded.length === 1 ? 'it' : 'all of them';
  return `Gust brings ${who} down for ${GUST_SECONDS} s`;
}

/** With no ability ready: which vehicle would have hit most of them, one the player owns first. */
export function laterText(list: Stranded[], run: Run) {
  const hits = (v: OwnedVehicle) =>
    list.filter((b) => canTargetBalloon(v, b.float, b.armor, run)).length;
  const enough = list.length / 2;
  const parked = run.fleet.find((v) => !v.placed && hits(v) >= enough);
  if (parked) return `Your parked ${short(parked.kind)} can hit them. Deploy it after the wave`;
  const [kind] = (Object.keys(VEHICLES) as VehicleKind[])
    .filter((k) => hits(stockVehicle(k)) >= enough)
    .sort(
      (x, y) =>
        hits(stockVehicle(y)) - hits(stockVehicle(x)) || VEHICLES[x].cost - VEHICLES[y].cost,
    );
  return kind ? `${a(short(kind))} can hit them. Get one after the wave` : null;
}

export interface Charge {
  owned: boolean;
  ready: boolean;
  /** Seconds of the wave until the next charge. */
  wait: number;
  /** 0 to 1 */
  filled: number;
  /** One entry per charge, true when it is ready. */
  charges: boolean[];
}
export function chargeOf(kind: AbilityKind, run: Run, readyAt: number[], tick: number): Charge {
  const tier = run.abilities[kind];
  const total = abilityCooldownTicks(run, kind, tier ?? 0);
  const charges = readyAt.map((t) => t <= tick);
  const ticks = readyAt.length ? Math.max(0, Math.min(...readyAt) - tick) : 0;
  return {
    owned: tier !== undefined,
    ready: charges.includes(true),
    wait: Math.ceil(ticks / 60),
    filled: Math.max(0, Math.min(1, 1 - ticks / total)),
    charges,
  };
}

const TOGETHER = 20; // Ticks between two pops of one hit...
const NEAR = 5.5; // ...and metres.

/** Pops worth a few coins: four or more in one hit, or a carrier. */
export function bigPops(events: PopEvent[], since: number) {
  const hits: { x: number; y: number; z: number; tick: number; count: number; cash: number }[] = [];
  let carrier = false;
  for (const e of events) {
    if (e.tick <= since) continue;
    const { cash } = BALLOONS[e.kind];
    const hit = hits.find(
      (h) => e.tick - h.tick <= TOGETHER && Math.hypot(h.x - e.x, h.z - e.z) < NEAR,
    );
    carrier = e.kind === 'carrier';
    const weight = carrier ? 4 : 1;
    if (hit) {
      hit.count += weight;
      hit.cash += cash;
    } else hits.push({ x: e.x, y: e.y, z: e.z, tick: e.tick, count: weight, cash });
  }
  return hits.filter((h) => h.count >= 4);
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
/** The place for a word of this size that covers the fewest of these points, near `home` if equal. */
export function freeSpot(
  points: { x: number; y: number }[],
  free: Box,
  size: { width: number; height: number },
  home: { x: number; y: number },
) {
  const STEPS = 6;
  let best = home,
    least = Infinity;
  const [wide, high] = [free.width - size.width, free.height - size.height];
  for (let i = 0; i <= STEPS; i++)
    for (let j = 0; j <= STEPS; j++) {
      const x = free.left + size.width / 2 + (Math.max(0, wide) * i) / STEPS;
      const y = free.top + size.height / 2 + (Math.max(0, high) * j) / STEPS;
      const hidden = points.filter(
        (p) => Math.abs(p.x - x) < size.width / 2 && Math.abs(p.y - y) < size.height / 2,
      ).length;
      const score = hidden + Math.hypot(x - home.x, y - home.y) / 10_000;
      if (score < least) [best, least] = [{ x, y }, score];
    }
  return best;
}
