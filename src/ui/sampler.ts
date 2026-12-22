import { finish, mix } from './synth';

type Render = (sampleRate: number) => Float32Array;
const stores = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
const queues = new WeakMap<BaseAudioContext, [string, Render][]>();

/** A sound worked out once and kept for as long as the page lives. */
export function sample(ctx: BaseAudioContext, name: string, render: Render) {
  let store = stores.get(ctx);
  if (!store) stores.set(ctx, (store = new Map()));
  let buffer = store.get(name);
  if (!buffer) {
    const samples = render(ctx.sampleRate);
    buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    store.set(name, buffer);
  }
  return buffer;
}

export const isReady = (ctx: BaseAudioContext, name: string) => !!stores.get(ctx)?.has(name);

/** Works out sounds ahead of their first use, one at a time between frames. */
export function warm(ctx: BaseAudioContext, sounds: [string, Render][]) {
  const waiting = queues.get(ctx);
  if (waiting) return void waiting.push(...sounds);
  const queue = [...sounds];
  queues.set(ctx, queue);
  const next = () => {
    const sound = queue.shift();
    if (!sound) return void queues.delete(ctx);
    sample(ctx, ...sound);
    setTimeout(next, 8);
  };
  setTimeout(next, 8);
}

export interface Strike {
  to: AudioNode;
  at?: number;
  gain: number;
  rate?: number;
  pan?: number;
  /** Let go after this many seconds, over `release`. Without it the sound rings out. */
  length?: number;
  release?: number;
}
export function strike(ctx: BaseAudioContext, buffer: AudioBuffer, how: Strike) {
  const { to, at = ctx.currentTime, gain, rate = 1, pan = 0, length, release = 0.05 } = how;
  const source = ctx.createBufferSource(),
    level = ctx.createGain();
  const stereo = pan ? ctx.createStereoPanner() : null;
  source.buffer = buffer;
  source.playbackRate.value = rate;
  level.gain.value = gain;
  if (stereo) {
    stereo.pan.value = pan;
    source.connect(level).connect(stereo).connect(to);
  } else source.connect(level).connect(to);
  source.start(at);
  if (length !== undefined) {
    level.gain.setValueAtTime(gain, at + length);
    level.gain.linearRampToValueAtTime(0, at + length + release);
    source.stop(at + length + release);
  }
  source.onended = () => {
    source.disconnect();
    level.disconnect();
    stereo?.disconnect();
  };
  return source;
}

/** Several sounds laid over each other at given times, as one. */
export function layers(
  sr: number,
  seconds: number,
  peak: number,
  parts: [sound: Float32Array, at: number, level: number][],
) {
  const out = new Float32Array(Math.round(sr * seconds));
  for (const [sound, at, level] of parts) mix(out, sound, sr, at, level);
  return finish(out, sr, peak, Math.min(0.05, seconds / 4));
}
