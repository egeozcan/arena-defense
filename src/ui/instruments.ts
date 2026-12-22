import type { Instrument } from './score';
import { filter, finish, hz, mix, noise, pluck, puff, struck, sweep, wind } from './synth';

interface Player {
  /** One note, or one hit, as samples. */
  render(sr: number, midi: number, seconds?: number): Float32Array;
  /** Loudness beside the others at the same written level. */
  gain: number;
  /** Seat on the bandstand: left, middle, right. */
  seat: -1 | 0 | 1;
  /** Seconds a note takes to stop. Missing for drums, which always ring out. */
  release?: number;
}

/** The skin and rim of the instrument, heard under the string. */
function body(x: Float32Array, sr: number, tones: [at: number, q: number, level: number][]) {
  const dry = x.slice();
  for (const [at, q, level] of tones) mix(x, filter(dry.slice(), sr, 'band', at, q), sr, 0, level);
  return x;
}

export const BAND: Record<Instrument, Player> = {
  tuba: {
    render: (sr, midi) =>
      finish(
        wind(sr, hz(midi), 1.3, {
          partials: [0.9, 1, 0.72, 0.42, 0.24, 0.13, 0.07, 0.04],
          attack: 0.022,
          dull: 0.6,
          decay: 0.75,
          scoop: 45,
          breath: 0.05,
        }),
        sr,
        0.9,
        0.2,
        0.004,
      ),
    gain: 0.27,
    seat: 0,
    release: 0.07,
  },
  banjo: {
    render(sr, midi) {
      const f = hz(midi);
      const x = pluck(sr, f, 0.9, {
        ring: 1.25 * (220 / f) ** 0.35,
        bright: 0.72,
        attack: 5200,
        pick: 0.14,
      });
      body(x, sr, [
        [330, 1.6, 0.8],
        [780, 1.4, 0.7],
      ]);
      filter(x, sr, 'high', 150);
      filter(x, sr, 'low', 6200);
      const skin = puff(sr, 0.05, midi, { at: 520, q: 1.2, ring: 0.035 });
      return finish(mix(x, skin, sr, 0, 0.5), sr, 0.9, 0.15);
    },
    gain: 0.5,
    seat: 1,
    release: 0.09,
  },
  ukulele: {
    render(sr, midi) {
      const f = hz(midi);
      const x = pluck(sr, f, 1.1, {
        ring: 1.1 * (300 / f) ** 0.3,
        bright: 0.5,
        attack: 2600,
        pick: 0.27,
      });
      body(x, sr, [
        [280, 1.2, 0.9],
        [560, 1.2, 0.5],
      ]);
      return finish(filter(filter(x, sr, 'high', 130), sr, 'low', 4200), sr, 0.9, 0.2, 0.0015);
    },
    gain: 0.53,
    seat: -1,
    release: 0.14,
  },
  accordion: {
    render: (sr, midi, seconds = 2.1) =>
      finish(
        wind(sr, hz(midi), seconds, {
          partials: [1, 0.62, 0.7, 0.4, 0.36, 0.22, 0.2, 0.12, 0.09, 0.06, 0.04],
          attack: 0.045,
          dull: 0.3,
          voices: [-5, 6],
          breath: 0.012,
        }),
        sr,
        0.8,
        0.1,
        0.006,
      ),
    gain: 0.5,
    seat: 1,
    release: 0.09,
  },
  clarinet: {
    render: (sr, midi, seconds = 2.1) =>
      finish(
        wind(sr, hz(midi), seconds, {
          partials: [1, 0.06, 0.52, 0.09, 0.3, 0.1, 0.15, 0.07, 0.08, 0.04, 0.04],
          attack: 0.03,
          dull: 0.45,
          vibrato: 9,
          scoop: 18,
          breath: 0.03,
        }),
        sr,
        0.8,
        0.1,
        0.006,
      ),
    gain: 0.25,
    seat: -1,
    release: 0.07,
  },
  cornet: {
    render: (sr, midi, seconds = 2.1) =>
      finish(
        wind(sr, hz(midi), seconds, {
          partials: [0.75, 1, 0.9, 0.66, 0.44, 0.3, 0.19, 0.12, 0.07, 0.04],
          attack: 0.028,
          dull: 0.75,
          voices: [-2, 3],
          vibrato: 12,
          scoop: 40,
          breath: 0.03,
        }),
        sr,
        0.8,
        0.1,
        0.004,
      ),
    gain: 0.46,
    seat: 0,
    release: 0.06,
  },
  glockenspiel: {
    render: (sr, midi) =>
      finish(
        struck(sr, 1.2, [
          [hz(midi), 1, 1.3],
          [hz(midi) * 2.756, 0.24, 0.45],
          [hz(midi) * 5.4, 0.07, 0.14],
        ]),
        sr,
        0.8,
        0.3,
      ),
    gain: 0.34,
    seat: -1,
    release: 0.4,
  },
  drum: {
    render: (sr) =>
      finish(
        mix(
          filter(sweep(sr, 0.34, 135, 62, 0.33, 12), sr, 'high', 45),
          puff(sr, 0.03, 5, { at: 1500, ring: 0.025 }),
          sr,
          0,
          0.35,
        ),
        sr,
        0.9,
        0.05,
      ),
    gain: 0.6,
    seat: 0,
  },
  brush: {
    render: (sr) =>
      finish(
        mix(
          puff(sr, 0.2, 21, { at: [3300, 2300], q: 0.6, rise: 0.016, ring: 0.2 }),
          sweep(sr, 0.08, 230, 180, 0.07),
          sr,
          0.01,
          0.16,
        ),
        sr,
        0.8,
        0.05,
        0.003,
      ),
    gain: 0.6,
    seat: 1,
  },
  snare: {
    render(sr) {
      const wires = filter(noise(Math.round(sr * 0.19), 8), sr, 'band', 2700, 0.55);
      for (let i = 0; i < wires.length; i++) wires[i] *= 0.001 ** (i / sr / 0.17);
      return finish(mix(wires, sweep(sr, 0.12, 290, 195, 0.11), sr, 0, 0.5), sr, 0.9, 0.04);
    },
    gain: 0.6,
    seat: 0,
  },
  block: {
    render: (sr, midi) =>
      finish(
        struck(sr, 0.12, [
          [midi > 60 ? 1180 : 820, 1, 0.06],
          [midi > 60 ? 1930 : 1390, 0.45, 0.035],
          [midi > 60 ? 3300 : 2700, 0.14, 0.015],
        ]),
        sr,
        0.85,
      ),
    gain: 0.55,
    seat: -1,
  },
  shaker: {
    render: (sr) =>
      finish(
        puff(sr, 0.075, 31, { at: 5200, q: 1.1, rise: 0.014, ring: 0.055 }),
        sr,
        0.7,
        0.02,
        0.004,
      ),
    gain: 0.55,
    seat: 1,
  },
  // Its loudest partial is a D, the note that every other chord of the score shares.
  anvil: {
    render: (sr) =>
      finish(
        mix(
          struck(sr, 0.8, [
            [1175, 1, 0.6],
            [1762, 0.5, 0.42],
            [2894, 0.42, 0.3],
            [4420, 0.2, 0.16],
          ]),
          puff(sr, 0.03, 3, { at: 3000, ring: 0.02 }),
          sr,
          0,
          0.7,
        ),
        sr,
        0.8,
        0.2,
      ),
    gain: 0.45,
    seat: 1,
  },
  spanner: {
    render(sr) {
      const out = new Float32Array(Math.round(sr * 0.2));
      [0, 0.021, 0.04].forEach((at, i) =>
        mix(
          out,
          struck(sr, 0.1, [
            [2090 + i * 60, 1, 0.05],
            [3370, 0.5, 0.035],
            [940, 0.5, 0.03],
          ]),
          sr,
          at,
          0.55 + i * 0.22,
        ),
      );
      return finish(out, sr, 0.8, 0.05);
    },
    gain: 0.55,
    seat: -1,
  },
  cymbal: {
    render: (sr) =>
      finish(
        mix(
          puff(sr, 1.5, 41, { at: [6200, 3800], q: 0.5, rise: 0.004, ring: 1.5 }),
          struck(sr, 1.2, [
            [3130, 0.05, 1],
            [4270, 0.05, 0.9],
            [5310, 0.04, 0.8],
          ]),
          sr,
        ),
        sr,
        0.8,
        0.4,
      ),
    gain: 0.45,
    seat: 1,
  },
};
