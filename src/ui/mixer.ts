import { getSettings } from './logic/settings';
import { room } from './synth';

export type Bus = 'music' | 'effects' | 'ambience';
interface Mixer {
  master: GainNode;
  buses: Record<Bus, GainNode>;
  /** Music passes here on its way to its bus; a Rush pushes it down for a moment. */
  music: GainNode;
}
const mixers = new WeakMap<BaseAudioContext, Mixer>();

/** Slider positions to gains. Where the sliders start, music sits a little under the effects. */
export function levels(quiet = getSettings().muted, { volume, music, effects } = getSettings()) {
  return {
    master: quiet ? 0 : volume ** 1.6 * 1.4,
    music: (music / 0.6) ** 1.6 * 0.8,
    effects: (effects / 0.8) ** 1.6,
    ambience: (effects / 0.8) ** 1.6 * 1.5,
  };
}

/** Straight up to 0.8, then rounded off, so that nothing leaves above 0.97. */
function ceiling() {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 1024 - 1) * 2,
      over = Math.abs(x) - 0.8;
    curve[i] = over > 0 ? Math.sign(x) * (0.8 + 0.17 * Math.tanh(over / 0.17)) : x;
  }
  return curve;
}

function build(ctx: BaseAudioContext): Mixer {
  const start = levels();
  const gain = (value: number) => {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  };
  const master = gain(start.master);
  // Rumble that small speakers cannot play would only cost headroom.
  const rumble = ctx.createBiquadFilter();
  rumble.type = 'highpass';
  rumble.frequency.value = 48;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 10;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.16;
  // The compressor node adds make-up gain of its own. This takes it out again, and the shaper
  // reads -2..2 from its -1..1 so that a peak above 1 still bends instead of breaking.
  const trim = gain(0.5 * 10 ** (-4.6 / 20));
  const top = ctx.createWaveShaper();
  top.curve = ceiling();
  master.connect(rumble).connect(limiter).connect(trim).connect(top).connect(ctx.destination);

  const buses = {
    music: gain(start.music),
    effects: gain(start.effects),
    ambience: gain(start.ambience),
  };
  for (const bus of Object.values(buses)) bus.connect(master);
  const music = gain(1);
  music.connect(buses.music);

  const reverb = ctx.createConvolver();
  const [left, right] = room(ctx.sampleRate);
  const echo = ctx.createBuffer(2, left.length, ctx.sampleRate);
  echo.getChannelData(0).set(left);
  echo.getChannelData(1).set(right);
  reverb.normalize = false;
  reverb.buffer = echo;
  reverb.connect(master);
  const send = (from: AudioNode, level: number) => from.connect(gain(level)).connect(reverb);
  send(buses.music, 0.2);
  send(buses.effects, 0.09);
  send(buses.ambience, 0.7);
  return { master, buses, music };
}

export function mixer(ctx: BaseAudioContext) {
  let desk = mixers.get(ctx);
  if (!desk) mixers.set(ctx, (desk = build(ctx)));
  return desk;
}
/** Where every effect goes. */
export const output = (ctx: BaseAudioContext) => mixer(ctx).buses.effects;

export function syncVolume(ctx: BaseAudioContext, quiet = getSettings().muted) {
  const { master, buses } = mixer(ctx);
  const target = levels(quiet);
  master.gain.setTargetAtTime(target.master, ctx.currentTime, 0.02);
  for (const bus of ['music', 'effects', 'ambience'] as const)
    buses[bus].gain.setTargetAtTime(target[bus], ctx.currentTime, 0.02);
}

/** Music makes room for something louder, then comes back. */
export function duck(ctx: BaseAudioContext, to = 0.5, seconds = 0.5) {
  const { gain } = mixer(ctx).music,
    now = ctx.currentTime;
  gain.cancelScheduledValues(now);
  gain.setTargetAtTime(to, now, 0.03);
  gain.setTargetAtTime(1, now + seconds, 0.25);
}
