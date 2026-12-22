import { useSyncExternalStore } from 'react';

export interface Settings {
  /** Loudness of the whole game, 0 to 1. Music and effects are set below it. */
  volume: number;
  music: number;
  effects: number;
  muted: boolean;
  text: 100 | 115 | 130;
  motion: 'system' | 'full' | 'reduced';
  shake: boolean;
  /** The camera leans towards the fight. */
  follow: boolean;
  graphics: 'high' | 'low';
  /** Show the grid while a vehicle is being placed. */
  grid: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  volume: 0.8,
  music: 0.6,
  effects: 0.8,
  muted: false,
  text: 100,
  motion: 'system',
  shake: true,
  follow: true,
  graphics: 'high',
  grid: true,
};
const share = (value: unknown, fallback: number) =>
  typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback;
const KEY = 'balloon-arena-settings-v1';

export function parseSettings(serialized: string | null): Settings {
  try {
    const raw = JSON.parse(serialized || 'null');
    if (typeof raw !== 'object' || !raw) return DEFAULT_SETTINGS;
    return {
      volume: share(raw.volume, DEFAULT_SETTINGS.volume),
      music: share(raw.music, DEFAULT_SETTINGS.music),
      effects: share(raw.effects, DEFAULT_SETTINGS.effects),
      muted: raw.muted === true,
      text: raw.text === 115 || raw.text === 130 ? raw.text : 100,
      motion: raw.motion === 'full' || raw.motion === 'reduced' ? raw.motion : 'system',
      shake: raw.shake !== false,
      follow: raw.follow !== false,
      graphics: raw.graphics === 'low' ? 'low' : 'high',
      grid: raw.grid !== false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const browser = typeof window !== 'undefined';
function read() {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_SETTINGS;
  }
}
let current = browser ? read() : DEFAULT_SETTINGS;
const listeners = new Set<() => void>();
const systemMotion = browser ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

export function reducedMotion(settings = current) {
  return settings.motion === 'reduced' || (settings.motion === 'system' && !!systemMotion?.matches);
}
/** Mirror the settings onto <html>, where the stylesheets read them. */
export function applySettings() {
  const root = document.documentElement;
  root.style.setProperty('--text', String(current.text / 100));
  root.dataset.motion = reducedMotion() ? 'reduced' : 'full';
}
export function getSettings() {
  return current;
}
export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private windows can refuse storage. The choice still holds for this visit.
  }
  applySettings();
  listeners.forEach((l) => l());
}
systemMotion?.addEventListener('change', () => {
  applySettings();
  listeners.forEach((l) => l());
});
export function useSettings() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getSettings,
    getSettings,
  );
}
