import {
  BALLOONS,
  MODES,
  arenaFor,
  balloonHeightRange,
  waveFor,
  type BalloonKind,
  type OwnedVehicle,
  type Run,
  type VehicleKind,
} from '../../sim/data';
import {
  armorDamageFactor,
  targetHeightRange,
  terrainSpeedFactor,
  toolIntervalTicks,
  vehicleStats,
  vehicleTool,
} from '../../sim/capabilities';
import { POP_RUSH } from '../../sim/pop-rush';

/**
 * Whether the fleet can clear what it reaches: `strong` clears it all nearly every time, `light`
 * leaves some more often than not, `fair` can go either way. What it cannot reach at all is the reach chart's business.
 */
export type Firepower = 'light' | 'fair' | 'strong';

/** A wave lasts 180 s, but the last few balloons take longer to find than the average says. */
const SECONDS = 150;
const STEP = 2;
/** Balloons the arena holds. The rest wait at the gates or inside their parents. */
const ROOM = 300;

// Fitted to headless waves of varied fleets, modes, arenas and rounds.
const FIT = {
  /**
   * `pace` corrects the fire rate on paper for aiming, recoil and overkill. `crowd` is how dense
   * the balloons around a target are, compared with the same number spread over the whole arena.
   */
  tools: {
    harvester: { pace: 1.7, crowd: 0.66 },
    sprayer: { pace: 0.86, crowd: 0.24 },
    excavator: { pace: 0.94, crowd: 0.45 },
    crane: { pace: 0.87, crowd: 0.7 },
    baler: { pace: 0.81, crowd: 1.15 },
    blower: { pace: 0.57, crowd: 0.9 },
    bulldozer: { pace: 0.32, crowd: 0.64 },
    mixer: { pace: 0.82, crowd: 1.43 },
  } as Record<VehicleKind, { pace: number; crowd: number }>,
  /** Seconds to brake, turn and line up after a drive. */
  settle: 0.45,
  /** Drive to the next balloon, relative to a straight line across randomly scattered ones. */
  drive: 0.7,
  /** Balloons a vehicle effectively chooses from when it does not simply take the nearest. */
  picky: 5,
  /** Extra time for a balloon that flees or heals. */
  tricks: 0.33,
};
/** Shares where half and where nearly all of the simulated waves were cleared. */
const FAIR = 1,
  STRONG = 1.4;

interface Group {
  /** Middle of the slice of a flight band. */
  height: number;
  armored: boolean;
  layered: boolean;
  hp: number;
  count: number;
  /** Position of what one of them releases, or -1. Always earlier in the list. */
  child: number;
  children: number;
}

/** The wave as groups of equal balloons, cut at the heights where a vehicle's reach ends. */
function groupsFor(run: Run, fleet: OwnedVehicle[]) {
  const arena = arenaFor(run.arena, run.round, run.seed);
  const mode = MODES[run.mode];
  const tough =
    (1 + Math.max(0, run.round - 8) * mode.toughGrowth) *
    (run.freeplay ? 1 + Math.max(0, run.round - mode.rounds) * 0.02 : 1);
  const edges = fleet
    // The excavator's shockwave stays below 1 m.
    .flatMap((v) =>
      vehicleTool(v).shockwave ? [1, ...targetHeightRange(v)] : targetHeightRange(v),
    )
    .sort((a, b) => a - b);
  const groups: Group[] = [];
  const index = new Map<string, number>();
  const add = (
    kind: BalloonKind,
    layer: number,
    armored: boolean,
    height: number,
    count: number,
  ): number => {
    const key = `${kind}|${layer}|${armored}|${height}`;
    let at = index.get(key);
    if (at === undefined) {
      const splits = kind === 'layered' && layer > 1;
      const child = splits
        ? add(kind, layer - 1, armored, height, 0)
        : kind === 'carrier'
          ? add('basic', 1, false, 0.8, 0)
          : -1;
      at = groups.length;
      index.set(key, at);
      groups.push({
        height,
        armored,
        layered: kind === 'layered',
        hp: BALLOONS[kind].hp * (kind === 'basic' || kind === 'layered' ? 1 : tough),
        count: 0,
        child,
        children: splits ? 2 : kind === 'carrier' ? 3 : 0,
      });
    }
    groups[at].count += count;
    return at;
  };
  const wave = waveFor(run.round, run.seed, run.mode);
  for (const s of wave) {
    const armored = s.armor || s.kind === 'armored';
    const [min, max] = balloonHeightRange(s.kind, run.round, arena);
    if (max === min) {
      add(s.kind, s.layer, armored, min, 1);
      continue;
    }
    let from = min;
    for (const edge of [...edges, max]) {
      const to = Math.min(edge, max);
      if (to <= from) continue;
      add(s.kind, s.layer, armored, (from + to) / 2, (to - from) / (max - min));
      from = to;
    }
  }
  const tricks = wave.reduce((n, s) => n + Number(s.fleeing) + Number(s.regen), 0) / wave.length;
  return { groups, floor: arena.width * arena.depth, tricks };
}

/** Floor one attack covers. Balloons there are hit together with the target. */
function sweep(v: OwnedVehicle) {
  const { range } = vehicleStats(v),
    tool = vehicleTool(v);
  if (tool.pierce) return range * 2 * (tool.baleRadius + BALLOONS.basic.radius);
  if (tool.cone) return (tool.rear ? 2 : 1) * tool.cone * range ** 2;
  return Math.PI * tool.splash ** 2;
}

/**
 * Plays the wave with averages instead of single balloons. Every vehicle drives to a balloon it can
 * hit, attacks until it pops and moves on. The fewer are left, the longer the drives.
 *
 * `share` is the part of the reachable pops done when the clock runs out. Above 1 it is how many
 * times over the fleet could have done them. Deployed vehicles only, as in the reach chart.
 */
export function firepower(run: Run, fleet: OwnedVehicle[]): { level: Firepower; share: number } {
  const { groups, floor, tricks } = groupsFor(run, fleet);
  const crew = fleet.map((v) => {
    const { damage, range, speed } = vehicleStats(v),
      [low, high] = targetHeightRange(v);
    const hits = groups.map((g) => {
      const each = damage * (g.armored ? armorDamageFactor(v) : 1);
      return each > 0 && g.height >= low && g.height <= high ? Math.ceil(g.hp / each - 1e-6) : 0;
    });
    return {
      ...FIT.tools[v.kind],
      tool: vehicleTool(v),
      area: sweep(v),
      range,
      speed: speed * terrainSpeedFactor(v, run.arena === 'barn' ? 0.85 : 0.75),
      interval: toolIntervalTicks(v) / 60,
      overdrive: v.upgrades.speed,
      picky: v.targeting !== 'Nearest',
      /** Hits that pop one of each group. */
      hits,
      /** Groups the tool can hurt at all. */
      prey: groups.flatMap((_, i) => (hits[i] ? [i] : [])),
      rate: 0,
    };
  });
  const count = groups.map((g) => g.count);
  const reached = new Set(crew.flatMap((v) => v.prey));
  const work: number[] = [];
  groups.forEach((g, i) => {
    work[i] = reached.has(i) ? 1 + (g.child < 0 ? 0 : g.children * work[g.child]) : 0;
  });
  const left = () => count.reduce((sum, n, i) => sum + n * work[i], 0);
  const total = left();
  if (!total) return { level: 'light', share: 0 };

  let share = 0,
    rate = 0;
  // The first pack needs a moment to float in.
  for (let second = 2; !share && second < SECONDS; second += STEP) {
    const room = Math.min(1, ROOM / count.reduce((sum, n) => sum + n, 0));
    const charge = rate > 0 ? POP_RUSH.charge / rate : Infinity;
    const rushing =
      charge < (POP_RUSH.chainTicks / 60) * POP_RUSH.charge
        ? POP_RUSH.durationTicks / (POP_RUSH.durationTicks + charge * 60)
        : 0;
    const busy = crew.filter((v) => v.prey.some((i) => count[i] > 0));
    const popped = groups.map(() => 0),
      demolished = groups.map(() => 0);
    rate = 0;
    for (const v of busy) {
      let targets = 0,
        hits = 0,
        low = 0;
      for (const i of v.prey) {
        targets += count[i];
        hits += count[i] * v.hits[i];
        if (groups[i].height < 1) low += count[i];
      }
      const near = Math.max(1, targets * room);
      const around = (near / floor) * v.crowd;
      const struck =
        Math.min(v.tool.pierce || Infinity, 1 + v.area * around) +
        Math.PI * v.tool.shockwave ** 2 * around * (low / targets);
      const density = (v.picky ? Math.min(near, FIT.picky) : near) / floor;
      // Chance that no balloon is in range yet.
      const away = Math.exp(-Math.PI * density * v.range ** 2);
      const drive =
        ((0.5 / Math.sqrt(density)) * FIT.drive) / (v.speed * (1 + (POP_RUSH.move - 1) * rushing));
      const overdrive = v.overdrive === 5 ? 2 : v.overdrive === 4 ? 1 + Math.min(1, v.rate * 5) : 1;
      const tempo = v.pace * Math.min(2.6, overdrive * (1 + (POP_RUSH.tool - 1) * rushing));
      const swings = hits / targets / Math.min(near, struck * v.tool.targets);
      // Several vehicles after the last few balloons get in each other's way.
      const company = Math.sqrt(near / (near + busy.length - 1)) / (1 + FIT.tricks * tricks);
      v.rate = company / ((v.interval / tempo) * swings + away * (drive + FIT.settle));
      rate += v.rate;
      for (const i of v.prey) {
        const pops = (STEP * v.rate * count[i]) / targets;
        popped[i] += pops;
        if (v.tool.demolish && groups[i].layered) demolished[i] += pops;
      }
    }
    // Children come first in the list, so nothing pops through two layers in one step.
    groups.forEach(({ child, children }, i) => {
      if (!popped[i]) return;
      const gone = Math.min(count[i], popped[i]);
      count[i] -= gone;
      if (child >= 0) count[child] += gone * children * (1 - demolished[i] / popped[i]);
    });
    if (left() < 0.5) share = SECONDS / (second + STEP);
  }
  share ||= 1 - left() / total;
  return { level: share < FAIR ? 'light' : share < STRONG ? 'fair' : 'strong', share };
}
