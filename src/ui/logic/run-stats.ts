import type { OwnedVehicle, Run, VehicleKind } from '../../sim/data';
import type { Summary } from '../../sim/engine';

/**
 * Totals for the end screens. They live beside the save, not in it, so the save format stays the
 * same and an old save simply starts counting now.
 */
export interface RunStats {
  /** Which run these belong to. */
  run: string;
  /** Highest round counted, so replaying a round does not count it twice. */
  round: number;
  pops: number;
  rushes: number;
  bestStreak: number;
  vehicles: Record<number, { kind: VehicleKind; pops: number }>;
}
const KEY = 'balloon-arena-run-stats-v1';
const identity = (run: Pick<Run, 'seed' | 'arena' | 'mode'>) =>
  `${run.seed}-${run.arena}-${run.mode}`;

export function emptyStats(run: Pick<Run, 'seed' | 'arena' | 'mode'>): RunStats {
  return { run: identity(run), round: 0, pops: 0, rushes: 0, bestStreak: 0, vehicles: {} };
}

export function countRound(
  stats: RunStats,
  run: Pick<Run, 'seed' | 'arena' | 'mode' | 'round'>,
  summary: Pick<Summary, 'pops' | 'rushes' | 'bestStreak'>,
  vehicles: (Pick<OwnedVehicle, 'id' | 'kind'> & { pops: number })[],
): RunStats {
  const base = stats.run === identity(run) ? stats : emptyStats(run);
  if (run.round <= base.round) return base;
  const next = { ...base.vehicles };
  for (const v of vehicles) next[v.id] = { kind: v.kind, pops: (next[v.id]?.pops ?? 0) + v.pops };
  return {
    run: base.run,
    round: run.round,
    pops: base.pops + summary.pops,
    rushes: base.rushes + summary.rushes,
    bestStreak: Math.max(base.bestStreak, summary.bestStreak),
    vehicles: next,
  };
}

export function bestVehicle(stats: RunStats) {
  const [best] = Object.entries(stats.vehicles).sort((a, b) => b[1].pops - a[1].pops);
  return best ? { id: Number(best[0]), ...best[1] } : null;
}

export function loadStats(run: Pick<Run, 'seed' | 'arena' | 'mode'>): RunStats {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as RunStats | null;
    if (raw && raw.run === identity(run) && typeof raw.pops === 'number' && raw.vehicles)
      return raw;
  } catch {
    // Unreadable totals are not worth an error. Start over.
  }
  return emptyStats(run);
}
export function saveStats(stats: RunStats) {
  try {
    localStorage.setItem(KEY, JSON.stringify(stats));
  } catch {
    // Totals are decoration; the run itself is saved elsewhere.
  }
}
