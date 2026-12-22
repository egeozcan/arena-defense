import { Ambience, type Place } from './ambience';
import { getSettings } from './logic/settings';
import { Band, rehearsed } from './music';
import type { SceneName, StingerName } from './score';
import { audioContext, currentContext } from './sound';

let band: Band | null = null;
let air: Ambience | null = null;
/** What should be heard. It can be set at any time, also before the browser allows sound. */
const wanted = {
  scene: null as SceneName | null,
  place: null as Place | null,
  intensity: 0,
  rush: false,
  paused: false,
};

function follow() {
  const ctx = currentContext();
  if (ctx?.state !== 'running') return;
  if (!band && !(wanted.scene && rehearsed(ctx, wanted.scene))) return;
  band ??= new Band(ctx);
  air ??= new Ambience(ctx);
  band.setPaused(wanted.paused);
  band.setScene(wanted.scene);
  band.setIntensity(wanted.intensity);
  band.setRush(wanted.rush);
  band.advance();
  air.setPlace(wanted.paused ? null : wanted.place);
  air.advance();
}

/** The game's music. Scenes change on the next bar line; a stinger plays at once. */
export const music = {
  setScene: (scene: SceneName | null) => void (wanted.scene = scene),
  /** 0 is calm, 1 the last seconds of a wave. */
  setIntensity: (value: number) => void (wanted.intensity = value),
  setRush: (on: boolean) => void (wanted.rush = on),
  setPaused: (paused: boolean) => void (wanted.paused = paused),
  stinger: (name: StingerName) => void band?.stinger(name),
};
export const setPlace = (place: Place | null) => void (wanted.place = place);

/** Keeps the band and the air going. The first click or key press starts the sound. */
export function startSoundtrack() {
  let timer: ReturnType<typeof setInterval> | undefined;
  const wake = () => {
    if (audioContext() || getSettings().muted) timer ??= setInterval(follow, 90);
  };
  window.addEventListener('pointerup', wake);
  window.addEventListener('keydown', wake);
  return () => {
    clearInterval(timer);
    window.removeEventListener('pointerup', wake);
    window.removeEventListener('keydown', wake);
    music.setScene(null);
    setPlace(null);
    follow();
  };
}
