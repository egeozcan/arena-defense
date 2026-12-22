import { useEffect, useRef } from 'react';
import type { ArenaKind } from '../../sim/data';
import { useSettings } from '../logic/settings';
import { waveIntensity, type WaveProgress } from '../logic/wave-progress';
import type { SceneName, StingerName } from '../score';
import type { SimView } from '../sim-client';
import { currentContext, playUi, syncSound } from '../sound';
import { music, setPlace, startSoundtrack } from '../soundtrack';
import type { Phase } from './useGame';

const SCENE: Record<Phase, SceneName> = {
  setup: 'prepare',
  countdown: 'combat',
  round: 'combat',
  // The result is short, so the garage band already warms up under it.
  summary: 'garage',
  garage: 'garage',
  victory: 'title',
  over: 'prepare',
};
const STINGER: Partial<Record<Phase, StingerName>> = {
  countdown: 'wave',
  victory: 'victory',
  over: 'defeat',
};

/** Music, ambience and the clock, following the state of the game. */
export function useSoundtrack(game: {
  screen: 'title' | 'game';
  phase: Phase;
  arena: ArenaKind;
  paused: boolean;
  sim: SimView | null;
  progress: WaveProgress;
}) {
  const { screen, phase, arena, paused, sim, progress } = game;
  const { muted, volume, music: score, effects } = useSettings();
  const wave = phase === 'round' ? sim : null;
  const clock = useRef(Infinity);
  useEffect(syncSound, [muted, volume, score, effects]);
  useEffect(startSoundtrack, []);
  useEffect(() => {
    const cue = phase === 'summary' && sim?.summary?.cleared ? 'cleared' : STINGER[phase];
    if (screen === 'game' && cue) music.stinger(cue);
    if (phase === 'summary' && sim?.summary?.earned) {
      const money = setTimeout(playUi, 1300, 'roll');
      return () => clearTimeout(money);
    }
  }, [screen, phase]);

  useEffect(() => {
    music.setScene(screen === 'title' ? 'title' : SCENE[phase]);
    setPlace(screen === 'game' && phase === 'garage' ? 'garage' : arena);
    music.setPaused(paused);
    music.setRush(!!wave?.rhythm.active(wave.tick));
    music.setIntensity(wave ? waveIntensity(wave.secondsLeft, progress) : 0);
  });

  const left = wave ? Math.ceil(wave.secondsLeft) : Infinity;
  useEffect(() => {
    const before = clock.current;
    clock.current = left;
    if (left >= before || !left) return;
    if (left <= 10) playUi('tick');
    else if (left <= 30 && before > 30) playUi('alert');
  }, [left]);

  useEffect(() => {
    let last: Element | null = null;
    function hover(e: PointerEvent) {
      const key = e.target instanceof Element ? e.target.closest('button:not(:disabled)') : null;
      if (key && key !== last && e.pointerType === 'mouse' && currentContext()) playUi('hover');
      last = key;
    }
    document.addEventListener('pointerover', hover);
    return () => document.removeEventListener('pointerover', hover);
  }, []);
}
