import { newRun, type Run } from '../../sim/data';
import { parseSavedRun } from '../save';

const SAVE_KEY = 'balloon-arena-defense-v1';

export function loadRun(): Run {
  try {
    return parseSavedRun(localStorage.getItem(SAVE_KEY));
  } catch {
    return newRun();
  }
}
/** False when the browser refuses to store it. */
export function saveRun(run: Run) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(run));
    return true;
  } catch {
    return false;
  }
}

const WAVE_KEY = 'balloon-arena-wave-v1';
let wave: number | null = null;
try {
  wave = Number(localStorage.getItem(WAVE_KEY)) || null;
} catch {
  // No storage, no memory of it.
}
/** Remember across visits that the wave of a round is under way. */
export function markWave(round: number | null) {
  wave = round;
  try {
    if (round === null) localStorage.removeItem(WAVE_KEY);
    else localStorage.setItem(WAVE_KEY, String(round));
  } catch {
    // It still holds for this visit.
  }
}
export const openWave = () => wave;

/** True once per browser. Without storage it is never the first time, so nothing can nag. */
export function firstTime(key: string) {
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}
