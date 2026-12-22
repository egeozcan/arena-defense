import {
  MODES,
  PATHS,
  VEHICLES,
  upgradeAllowed,
  waveFor,
  type BalloonKind,
  type Run,
} from '../../sim/data';
import { forecast } from '../wave-forecast';

/** One thing a coming round changes, with what to do about it when there is something. */
export interface Ahead {
  round: number;
  /** A balloon kind that turns up for the first time, or what the ground does. */
  news: { type: 'kind'; kind: BalloonKind; count: number } | { type: 'rough' | 'oil' };
  title: string;
  /** What to do or to expect. Never names an upgrade the fleet cannot take. */
  body: string;
}

const HABITS: Record<BalloonKind, { title: string; body: string }> = {
  basic: { title: 'Basic balloons', body: 'Any tool that reaches them will do.' },
  layered: { title: 'Layered balloons', body: 'Each pop sets smaller ones free.' },
  armored: { title: 'Armored balloons', body: 'An excavator breaks armor best.' },
  high: { title: 'High-flyers', body: 'Only a crane or a blower reaches them.' },
  carrier: {
    title: 'Hay carriers',
    body: 'They fly at about 3 m and drop three balloons at ground level.',
  },
};

/** A vehicle that can still get grip on this ground, or null when none can. */
function grippable(run: Run, tier: number) {
  return (
    run.fleet.find((v) => {
      if (v.upgrades.traction >= tier) return false;
      // Walk the path, because tier 2 may be open while tier 3 is closed.
      let step = v;
      while (step.upgrades.traction < tier) {
        if (!upgradeAllowed(step, 'traction')) return false;
        step = {
          ...step,
          upgrades: { ...step.upgrades, traction: step.upgrades.traction + 1 },
        };
      }
      return PATHS.every((p) => p === 'traction' || v.upgrades[p] < 3);
    }) ?? null
  );
}

/** What the next rounds bring that the coming one does not: new balloons first, then the ground. */
export function ahead(run: Run, rounds = 3): Ahead[] {
  const list: Ahead[] = [];
  const met = new Set<BalloonKind>();
  for (let r = 1; r <= run.round; r++)
    for (const s of waveFor(r, run.seed, run.mode)) met.add(s.kind);
  let before = forecast(run);
  const last = run.freeplay ? Infinity : MODES[run.mode].rounds;
  for (let round = run.round + 1; round <= Math.min(last, run.round + rounds); round++) {
    const next = forecast({ ...run, round });
    const wave = waveFor(round, run.seed, run.mode);
    for (const { kind } of [...next.threats].sort((a, b) => b.min - a.min)) {
      if (met.has(kind)) continue;
      const count = wave.filter((s) => s.kind === kind).length;
      if (!count) continue;
      met.add(kind);
      list.push({ round, news: { type: 'kind', kind, count }, ...HABITS[kind] });
    }
    for (const type of ['rough', 'oil'] as const) {
      if (!next[type] || before[type]) continue;
      const tier = type === 'rough' ? 3 : 4;
      const vehicle = grippable(run, tier);
      const help = vehicle
        ? ` Traction tier ${tier} on your ${VEHICLES[vehicle.kind].short.toLowerCase()} helps.`
        : '';
      list.push({
        round,
        news: { type },
        title: type === 'rough' ? 'Rough ground' : 'Oil slicks',
        body: (type === 'rough' ? 'Slower travel.' : 'Weak steering and braking.') + help,
      });
    }
    before = next;
  }
  return list;
}
