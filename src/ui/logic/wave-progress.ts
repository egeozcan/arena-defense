import { waveFor, type BalloonKind, type Run, type Spawn } from '../../sim/data';
import type { Balloon } from '../../sim/engine';

/** Pops needed to finish a balloon with everything it releases. */
export function popsFor(b: Pick<Spawn, 'kind' | 'layer'>) {
  if (b.kind === 'layered') return 2 ** b.layer - 1;
  return b.kind === 'carrier' ? 4 : 1;
}

export interface WaveProgress {
  /** Shares of the whole wave, adding up to 1. */
  done: number;
  field: number;
  coming: number;
  /** Pops left, on the field and still to come. */
  toGo: number;
  /**
   * Balloons in the arena plus those still to float in, a number the player can check by looking.
   * It rises by one when a layered balloon splits in two.
   */
  left: number;
  /** `left` by kind, in the order of the reach chart. */
  kinds: { kind: BalloonKind; count: number }[];
}

/** From the ground up. Every list of balloon kinds uses it, so an icon never changes places. */
export const KIND_ORDER: BalloonKind[] = ['basic', 'layered', 'armored', 'carrier', 'high'];

/**
 * Tracks one wave. Progress never runs backwards, even when a balloon grows a layer back.
 */
export function trackWave(wave: Pick<Spawn, 'kind' | 'layer'>[]) {
  const total = Math.max(
    1,
    wave.reduce((sum, s) => sum + popsFor(s), 0),
  );
  let best = 0;
  return (balloons: Pick<Balloon, 'kind' | 'layer'>[], pending: number): WaveProgress => {
    const field = balloons.reduce((sum, b) => sum + popsFor(b), 0);
    const waiting = pending ? wave.slice(-Math.min(pending, wave.length)) : [];
    const coming = waiting.reduce((sum, s) => sum + popsFor(s), 0);
    const counts = new Map<BalloonKind, number>();
    for (const b of [...balloons, ...waiting]) counts.set(b.kind, (counts.get(b.kind) ?? 0) + 1);
    best = Math.max(best, Math.min(1, 1 - (field + coming) / total));
    const rest = 1 - best,
      open = field + coming || 1;
    return {
      done: best,
      field: rest * (field / open),
      coming: rest * (coming / open),
      toGo: field + coming,
      left: balloons.length + waiting.length,
      kinds: [...counts]
        .map(([kind, count]) => ({ kind, count }))
        .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)),
    };
  };
}

export function trackRun(run: Pick<Run, 'round' | 'seed' | 'mode' | 'contract'>) {
  return trackWave(waveFor(run.round, run.seed, run.mode, run.contract));
}

/** How hard the music should play: by the crowd in the arena, and flat out near the end. */
export function waveIntensity(secondsLeft: number, { field }: Pick<WaveProgress, 'field'>) {
  return secondsLeft <= 30 ? 1 : Math.min(0.8, field * 2.4);
}
