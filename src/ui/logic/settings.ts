import { useSyncExternalStore } from 'react';
import { prefersLowGraphics } from './hardware';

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

export function defaultSettings(lowGraphics = false): Settings {
  return lowGraphics ? { ...DEFAULT_SETTINGS, graphics: 'low' } : DEFAULT_SETTINGS;
}

export function parseSettings(
  serialized: string | null,
  fallback: Settings = DEFAULT_SETTINGS,
): Settings {
  try {
    const raw = JSON.parse(serialized || 'null');
    if (typeof raw !== 'object' || !raw) return fallback;
    return {
      volume: share(raw.volume, fallback.volume),
      music: share(raw.music, fallback.music),
      effects: share(raw.effects, fallback.effects),
      muted: raw.muted === true,
      text: raw.text === 115 || raw.text === 130 ? raw.text : fallback.text,
      motion: raw.motion === 'full' || raw.motion === 'reduced' ? raw.motion : fallback.motion,
      shake: raw.shake !== false,
      follow: raw.follow !== false,
      graphics:
        raw.graphics === 'low' || raw.graphics === 'high' ? raw.graphics : fallback.graphics,
      grid: raw.grid !== false,
    };
  } catch {
    return fallback;
  }
}

const browser = typeof window !== 'undefined';
let graphicsExplicit = false;
function read() {
  const fallback = defaultSettings(prefersLowGraphics());
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.graphics === 'high' || parsed.graphics === 'low'))
        graphicsExplicit = true;
    }
    return parseSettings(raw, fallback);
  } catch {
    return fallback;
  }
}
let current = browser ? read() : DEFAULT_SETTINGS;

/** True when the player already saved a graphics choice (manually or from a prompt). */
export function hasSavedGraphics() {
  return graphicsExplicit;
}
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
  if (patch.graphics) graphicsExplicit = true;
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
