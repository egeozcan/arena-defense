import type { ArenaKind } from '../sim/data';
import { mixer } from './mixer';
import { layers, sample, strike, warm } from './sampler';
import { filter, hz, mix, noise, puff, random, struck, sweep } from './synth';

export type Place = ArenaKind | 'garage';
type Recipe = (sr: number) => Float32Array;

const BED = 7;
/** Seconds of air that swell and settle, and end as they began. */
function air(
  sr: number,
  seed: number,
  parts: [at: number, q: number, level: number, swells: number, depth: number][],
) {
  const length = Math.round(sr * BED),
    out = new Float32Array(length);
  parts.forEach(([at, q, level, swells, depth], n) => {
    const x = filter(noise(length, seed + n), sr, 'band', at, q, true);
    let swell = 0;
    for (let i = 0; i < length; i++) {
      if (i % 64 === 0) {
        const t = (2 * Math.PI * i) / length;
        swell = 0.6 * Math.sin(t * swells + n) + 0.4 * Math.sin(t * (swells * 2 + 1) + seed);
      }
      out[i] += x[i] * level * (1 - depth * (0.5 + 0.5 * swell));
    }
  });
  return out;
}

const chirp = (sr: number, seconds: number, from: number, to: number) => {
  const x = sweep(sr, seconds, from, to, seconds * 4, 2);
  for (let i = 0; i < x.length; i++) x[i] *= Math.sin((Math.PI * i) / x.length) ** 1.5;
  return x;
};
const sparrow =
  (seed: number): Recipe =>
  (sr) => {
    const luck = random(seed);
    const count = 3 + Math.floor(luck() * 4);
    return layers(
      sr,
      1.2,
      0.5,
      Array.from({ length: count }, (_, i): [Float32Array, number, number] => [
        chirp(sr, 0.05 + luck() * 0.03, 4300 + luck() * 500, 2900 + luck() * 400),
        i * (0.13 + luck() * 0.03),
        0.6 + luck() * 0.4,
      ]),
    );
  };
const titmouse: Recipe = (sr) =>
  layers(
    sr,
    1.3,
    0.5,
    [0, 1, 2, 3, 4, 5].map((i) => [
      chirp(sr, 0.12, i % 2 ? 3136 : 3951, i % 2 ? 3100 : 3900),
      i * 0.17,
      i % 2 ? 0.8 : 1,
    ]),
  );
/** Two notes of the score's own chord, from far off. */
const cuckoo: Recipe = (sr) => {
  const call = (midi: number, seconds: number) =>
    mix(
      chirp(sr, seconds, hz(midi) * 1.01, hz(midi)),
      chirp(sr, seconds, hz(midi) * 2, hz(midi) * 2),
      sr,
      0,
      0.12,
    );
  const pair = [0, 1.15, 2.3].flatMap((at): [Float32Array, number, number][] => [
    [call(71, 0.24), at, 1],
    [call(67, 0.34), at + 0.36, 0.9],
  ]);
  return layers(sr, 3.2, 0.5, pair);
};
const cow: Recipe = (sr) => {
  const seconds = 1.9,
    x = new Float32Array(Math.round(sr * seconds));
  let phase = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / x.length;
    phase += (118 + 46 * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 2) / sr;
    phase -= Math.floor(phase);
    x[i] = (phase * 2 - 1) * Math.sin(Math.PI * t) ** 0.7;
  }
  const mouth = filter(x.slice(), sr, 'band', 330, 2.5);
  mix(mouth, filter(x, sr, 'band', 760, 3), sr, 0, 0.5);
  return layers(sr, seconds, 0.5, [[filter(mouth, sr, 'low', 950), 0, 1]]);
};
/** Dry wood that sticks and slips as the mill turns. */
const creak: Recipe = (sr) => {
  const out: [Float32Array, number, number][] = [];
  let at = 0;
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    at += 0.027 - 0.014 * Math.sin(Math.PI * t);
    out.push([
      struck(sr, 0.03, [
        [620 + 260 * Math.sin(Math.PI * t), 1, 0.026],
        [1490 + 300 * t, 0.4, 0.016],
      ]),
      at,
      Math.sin(Math.PI * t),
    ]);
  }
  return layers(sr, 1.3, 0.5, out);
};
/** Somebody backs a lorry up two streets away. */
const reversing: Recipe = (sr) => {
  const beep = sweep(sr, 0.34, 1175, 1175, 8);
  for (let i = 0; i < beep.length; i++)
    beep[i] *= Math.min(1, i / sr / 0.012, (beep.length - i) / sr / 0.02);
  return layers(
    sr,
    4.4,
    0.5,
    [0, 1, 2, 3, 4, 5].map((i) => [beep, i * 0.7, 1 - i * 0.07]),
  );
};
const girder: Recipe = (sr) =>
  layers(sr, 1.4, 0.5, [
    [
      struck(sr, 1.4, [
        [294, 0.8, 1.1],
        [523, 1, 0.8],
        [871, 0.6, 0.6],
        [1420, 0.35, 0.35],
      ]),
      0,
      1,
    ],
    [struck(sr, 0.5, [[610, 1, 0.3]]), 0.21, 0.35],
    [puff(sr, 0.04, 6, { at: 900, ring: 0.03 }), 0, 0.6],
  ]);
const passing: Recipe = (sr) =>
  layers(sr, 5, 0.5, [
    [puff(sr, 5, 17, { at: [260, 170], q: 0.8, rise: 2.1, ring: 4 }), 0, 1],
    [puff(sr, 5, 18, { at: [900, 480], q: 0.7, rise: 2.2, ring: 2.6 }), 0, 0.35],
  ]);
const filing: Recipe = (sr) =>
  layers(
    sr,
    2.1,
    0.5,
    [0, 0.42, 0.86, 1.27].map((at, i) => [
      puff(sr, 0.3, 60 + i, { at: [1700, 2400], q: 1.3, rise: 0.12, ring: 0.16 }),
      at,
      1,
    ]),
  );
const tapping: Recipe = (sr) =>
  layers(
    sr,
    1.5,
    0.5,
    [0, 0.23, 0.46, 0.8].map((at, i) => [
      struck(sr, 0.4, [
        [1175, 1, 0.3],
        [1980, 0.6, 0.2],
        [3020, 0.3, 0.12],
      ]),
      at,
      0.7 + (i % 2) * 0.3,
    ]),
  );
const valve: Recipe = (sr) =>
  layers(sr, 0.9, 0.5, [[puff(sr, 0.9, 71, { at: [3400, 1800], rise: 0.02, ring: 0.7 }), 0, 1]]);

interface Bed {
  loop: Recipe;
  gain: number;
  /** Things that happen now and then: a sound, its level and the seconds between two of them. */
  events: [name: string, recipe: Recipe, gain: number, every: [number, number]][];
}
export const BEDS: Record<Place, Bed> = {
  barn: {
    loop: (sr) =>
      air(sr, 5, [
        [260, 0.5, 0.5, 1, 0.7],
        [1100, 0.5, 0.2, 2, 0.8],
        [3200, 0.8, 0.05, 1, 0.8],
      ]),
    gain: 0.1,
    events: [
      ['sparrow', sparrow(2), 0.035, [5, 13]],
      ['sparrow2', sparrow(9), 0.03, [7, 19]],
      ['titmouse', titmouse, 0.025, [13, 31]],
      ['cuckoo', cuckoo, 0.035, [38, 80]],
      ['cow', cow, 0.07, [35, 75]],
      ['creak', creak, 0.03, [17, 34]],
    ],
  },
  yard: {
    loop: (sr) =>
      air(sr, 15, [
        [130, 0.6, 0.9, 1, 0.45],
        [420, 0.5, 0.26, 2, 0.6],
        [1500, 0.5, 0.08, 1, 0.8],
      ]),
    gain: 0.1,
    events: [
      ['passing', passing, 0.09, [11, 24]],
      ['reversing', reversing, 0.018, [34, 70]],
      ['girder', girder, 0.04, [14, 33]],
      ['sparrow', sparrow(2), 0.014, [21, 45]],
    ],
  },
  garage: {
    // The lamps hum on a G, like everybody else.
    loop: (sr) => {
      const out = air(sr, 25, [
        [220, 0.5, 0.3, 1, 0.3],
        [900, 0.5, 0.06, 2, 0.4],
      ]);
      for (const [turns, level] of [
        [98, 0.05],
        [196, 0.03],
        [294, 0.012],
      ])
        for (let i = 0; i < out.length; i++)
          out[i] += Math.sin((2 * Math.PI * turns * BED * i) / out.length) * level;
      return out;
    },
    gain: 0.09,
    events: [
      ['tapping', tapping, 0.018, [16, 36]],
      ['filing', filing, 0.02, [19, 41]],
      ['valve', valve, 0.014, [27, 60]],
    ],
  },
};

/** Works out the air of every place before it is needed. */
export function airOut(ctx: BaseAudioContext) {
  warm(
    ctx,
    Object.entries(BEDS).map(([place, { loop }]) => [`air:${place}`, loop]),
  );
}

/** The air of one place at a time, with small things happening in it. */
export class Ambience {
  private place: Place | null = null;
  private out: GainNode | null = null;
  private loops: AudioBufferSourceNode[] = [];
  private due: number[] = [];
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly luck: () => number = Math.random,
  ) {}

  setPlace(place: Place | null) {
    if (place === this.place) return;
    const now = this.ctx.currentTime;
    this.place = place;
    this.out?.gain.cancelScheduledValues(now);
    this.out?.gain.setTargetAtTime(0, now, 0.25);
    const old = this.out;
    this.out = null;
    if (old) {
      const timer = this.ctx.createConstantSource();
      timer.onended = () => old.disconnect();
      timer.start();
      timer.stop(now + 2.5);
      for (const source of this.loops) source.stop(now + 2.4);
    }
    this.loops = [];
    if (!place) return;
    const { loop, gain, events } = BEDS[place];
    const out = (this.out = this.ctx.createGain());
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, now, 0.5);
    out.connect(mixer(this.ctx).buses.ambience);
    // The same air on both sides, half a loop apart, is wide without a second recording.
    for (const pan of [-0.8, 0.8]) {
      const source = this.ctx.createBufferSource(),
        side = this.ctx.createStereoPanner(),
        level = this.ctx.createGain();
      source.buffer = sample(this.ctx, `air:${place}`, loop);
      source.loop = true;
      side.pan.value = pan;
      level.gain.value = gain;
      source.connect(level).connect(side).connect(out);
      source.start(now, pan > 0 ? BED / 2 : 0);
      this.loops.push(source);
    }
    warm(
      this.ctx,
      events.map(([name, recipe]) => [`far:${name}`, recipe]),
    );
    this.due = events.map(([, , , [least, most]]) => now + least * 0.4 + this.luck() * most * 0.6);
  }

  advance() {
    const { place, out, ctx } = this;
    if (!place || !out) return;
    BEDS[place].events.forEach(([name, recipe, gain, [least, most]], i) => {
      if (ctx.currentTime < this.due[i]) return;
      this.due[i] = ctx.currentTime + least + this.luck() * (most - least);
      strike(ctx, sample(ctx, `far:${name}`, recipe), {
        to: out,
        gain: gain * (0.7 + this.luck() * 0.5),
        rate: 0.96 + this.luck() * 0.08,
        pan: this.luck() * 1.5 - 0.75,
      });
    });
  }
}
