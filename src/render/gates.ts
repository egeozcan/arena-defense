import {
  balloonHeightRange,
  waveFor,
  type Arena,
  type BalloonKind,
  type Run,
  type Spawn,
} from '../sim/data';
import { roundPlan } from '../sim/strategy';

export interface GatePlan {
  gate: 0 | 1;
  /** Middle of the lane the packs enter through, kept clear of hay and piles. */
  z: number;
  preview: { spawn: Spawn; height: number }[];
}
const PREVIEW = 7;
const order: BalloonKind[] = ['armored', 'basic', 'layered', 'carrier', 'high'];

/** The gates this round's wave uses, each with a small, truthful sample of its balloons. */
export function gatePlans(run: Run, arena: Arena): GatePlan[] {
  const plan = roundPlan(run);
  const wave = waveFor(run.round, run.seed, run.mode, run.contract);
  return ([0, 1] as const).flatMap((gate) => {
    const spawns = wave.filter((s) => (s.gate ?? 0) === gate);
    if (!spawns.length) return [];
    const lane = spawns.reduce((sum, s) => sum + (s.lane ?? 0.5), 0) / spawns.length;
    const [near, far] = gate === 0 ? [0, 7] : [arena.width - 7, arena.width];
    const clear = (z: number) =>
      z > 3 &&
      z < arena.depth - 3 &&
      !arena.obstacles.some(
        (o) =>
          !o.loose &&
          o.x + o.w / 2 > near &&
          o.x - o.w / 2 < far &&
          Math.abs(o.z - z) < o.d / 2 + 1.5,
      );
    const wanted = lane * arena.depth;
    const z =
      Array.from({ length: arena.depth * 2 }, (_, i) => i / 2)
        .filter(clear)
        .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0] ?? wanted;

    // Scale preview cluster count proportionally when one gate carries an asymmetric flank share.
    const share = spawns.length / Math.max(1, wave.length);
    const cap =
      share < 0.35
        ? Math.min(PREVIEW, Math.max(2, Math.round(PREVIEW * 2 * share)))
        : PREVIEW;
    // One of every kind first (and of every armored variant), then more of the common ones.
    const groups = new Map<string, Spawn[]>();
    for (const s of spawns) {
      const key = `${s.kind}|${s.armor}`;
      groups.set(key, [...(groups.get(key) ?? []), s]);
    }
    const ranked = [...groups.values()].sort((a, b) => b.length - a.length).slice(0, cap);
    const slots = ranked.map(() => 1);
    for (let left = cap - ranked.length; left > 0; left--) {
      let best = 0;
      ranked.forEach((group, i) => {
        if (group.length / slots[i] > ranked[best].length / slots[best]) best = i;
      });
      if (slots[best] < ranked[best].length) slots[best]++;
    }
    const preview = ranked
      .flatMap((group, i) => group.slice(0, slots[i]))
      .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
      .map((spawn, i) => {
        const [min, max] = balloonHeightRange(
          spawn.kind,
          run.round,
          arena,
          plan.conditions,
          run.mode,
        );
        return { spawn, height: min + (max - min) * ((i * 0.38) % 1) };
      });
    return [{ gate, z, preview }];
  });
}
