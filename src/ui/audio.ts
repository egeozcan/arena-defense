import type { BalloonKind, VehicleKind } from '../sim/data';
import { ENGINES, ENGINE_OF, IMPACTS, POPS, UI, popRecipe, tracks } from './foley';
import { BAND } from './instruments';
import { duck, output } from './mixer';
import { sample, strike } from './sampler';
import { PENTATONIC } from './score';
import { VEHICLES } from '../sim/data';

export function createEngineSound(ctx: BaseAudioContext, kind: VehicleKind) {
  const type = ENGINE_OF[kind],
    { revs, muffle, loop } = ENGINES[type];
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = muffle[0];
  const run = (name: string, recipe: typeof loop, to: AudioNode) => {
    const source = ctx.createBufferSource(),
      volume = ctx.createGain();
    source.buffer = sample(ctx, name, recipe);
    source.loop = true;
    volume.gain.value = 0;
    source.connect(volume).connect(to);
    source.start();
    return { source, volume };
  };
  const engine = run(`engine:${type}`, loop, filter);
  const links = type === 'crawler' ? run('tracks', tracks, filter) : null;
  filter.connect(output(ctx));
  let stopped = false;
  return {
    update(speed: number, working: boolean) {
      if (stopped) return;
      const now = ctx.currentTime,
        rev = Math.min(1.5, speed / VEHICLES[kind].speed),
        load = working ? 0.16 : 0;
      // The engine labours a little under the tool: more noise, hardly more speed.
      engine.source.playbackRate.setTargetAtTime(1 + rev * revs + load * 0.3, now, 0.18);
      engine.volume.gain.setTargetAtTime(0.34 + rev * 0.2 + load * 0.6, now, 0.12);
      filter.frequency.setTargetAtTime(
        muffle[0] + (muffle[1] - muffle[0]) * Math.min(1, rev + load * 2),
        now,
        0.15,
      );
      if (!links) return;
      links.source.playbackRate.setTargetAtTime(Math.max(0.3, rev * 1.3), now, 0.15);
      links.volume.gain.setTargetAtTime(Math.min(1, rev * 3) * 0.22, now, 0.1);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      const parts = links ? [engine, links] : [engine];
      for (const { source, volume } of parts) {
        volume.gain.cancelScheduledValues(ctx.currentTime);
        volume.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        source.stop(ctx.currentTime + 0.4);
      }
      engine.source.onended = () => filter.disconnect();
    },
  };
}

/** Bigger balloons burst lower. */
const PITCH: Record<BalloonKind, number> = {
  basic: 1,
  layered: 0.93,
  armored: 0.84,
  high: 1.24,
  carrier: 0.68,
};
const MOST_POPS = 9;
const sounding = new WeakMap<BaseAudioContext, { ends: number[]; chimed: number; count: number }>();

/** Up to four balloons of one snapshot, a few hundredths apart, and one step of the chain. */
export function playPop(ctx: BaseAudioContext, popped: { kind: BalloonKind }[], streak: number) {
  const now = ctx.currentTime;
  const state = sounding.get(ctx) ?? { ends: [], chimed: -1, count: 0 };
  sounding.set(ctx, state);
  state.ends = state.ends.filter((end) => end > now);
  const heard = popped.slice(-4);
  heard.forEach(({ kind }, i) => {
    if (state.ends.length >= MOST_POPS) return;
    const take = state.count++ % POPS;
    const wobble = Math.sin(state.count * 2.7);
    const at = now + i * (0.021 + 0.008 * wobble);
    // A crowd stays about as loud as a handful, because each voice in it steps back.
    const gain = (0.62 * (1 + 0.12 * wobble)) / Math.sqrt(1 + state.ends.length * 0.55);
    strike(ctx, sample(ctx, `pop:${take}`, popRecipe(take)), {
      to: output(ctx),
      at,
      gain,
      rate: PITCH[kind] * (1 + 0.07 * Math.sin(state.count * 4.1)),
      pan: 0.3 * Math.sin(state.count * 1.9),
    });
    if (kind === 'armored')
      strike(
        ctx,
        sample(ctx, 'hit:armor:0', (sr) => IMPACTS.armor(sr, 0)),
        {
          to: output(ctx),
          at,
          gain: gain * 0.6,
        },
      );
    state.ends.push(at + 0.24);
  });
  if (streak < 2 || now - state.chimed < 0.07) return;
  state.chimed = now;
  // Ten pops climb to the Rush. After it the chain dances about the top of the scale.
  const step = streak <= 10 ? streak - 1 : 6 + ((streak * 2) % 5);
  for (const [by, up, gain] of [
    ['ukulele', 0, 0.26],
    ['glockenspiel', 12, 0.05],
  ] as const) {
    const midi = PENTATONIC[step] + up;
    strike(
      ctx,
      sample(ctx, `${by}:${midi}`, (sr) => BAND[by].render(sr, midi)),
      {
        to: output(ctx),
        at: now + 0.012,
        gain: gain * (0.8 + Math.min(streak, 10) * 0.04),
        length: 0.3,
        release: 0.25,
      },
    );
  }
}

export function playRush(ctx: BaseAudioContext) {
  duck(ctx, 0.35, 0.75);
  strike(ctx, sample(ctx, 'ui:rush', UI.rush), { to: output(ctx), gain: 1 });
}
