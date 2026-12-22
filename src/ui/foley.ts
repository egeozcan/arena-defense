import type { VehicleKind } from '../sim/data';
import { BAND } from './instruments';
import { layers } from './sampler';
import { filter, finish, hz, mix, noise, pluck, puff, struck, sweep } from './synth';

// The workshop shelf: every sound that is not music, from the same samples-in, samples-out pieces.
// Peaks are set here so that a cue carries its own loudness and is played at gain 1.

type Recipe = (sr: number) => Float32Array;
const bell = (sr: number, midi: number, ring = 0.9) =>
  struck(sr, ring, [
    [hz(midi), 1, ring],
    [hz(midi) * 2.756, 0.3, ring * 0.4],
    [hz(midi) * 5.4, 0.1, ring * 0.15],
  ]);
const string = (sr: number, midi: number, seconds = 0.5) =>
  filter(
    pluck(sr, hz(midi), seconds, { ring: 0.7, bright: 0.55, attack: 3200, pick: 0.25 }),
    sr,
    'low',
    4600,
  );
const thump = (sr: number, from: number, to: number, ring: number) =>
  sweep(sr, ring, from, to, ring, 9);
const tock = (sr: number, at: number, ring = 0.05) =>
  struck(sr, ring, [
    [at, 1, ring],
    [at * 1.62, 0.5, ring * 0.6],
    [at * 2.71, 0.25, ring * 0.35],
  ]);
const clank = (sr: number, at: number, ring: number) =>
  struck(sr, ring, [
    [at, 1, ring],
    [at * 1.51, 0.7, ring * 0.7],
    [at * 2.32, 0.5, ring * 0.5],
    [at * 3.43, 0.28, ring * 0.3],
  ]);
/** Many small grains thrown over a stretch of time: gravel, straw, droplets, coins. */
function scatter(
  sr: number,
  seconds: number,
  count: number,
  seed: number,
  grain: (i: number, luck: number) => Float32Array,
  crowd = 1.6,
) {
  const out = new Float32Array(Math.round(sr * seconds));
  const luck = noise(count * 2, seed);
  for (let i = 0; i < count; i++) {
    const t = Math.abs(luck[i * 2]) ** crowd;
    mix(out, grain(i, Math.abs(luck[i * 2 + 1])), sr, t * seconds * 0.85, (1 - t) * 0.8 + 0.2);
  }
  return out;
}

export const POPS = 5;
/** A burst balloon: the crack, the air that was inside, and the rubber that slaps back. */
export const popRecipe =
  (variant: number): Recipe =>
  (sr) => {
    const size = [1, 0.9, 1.12, 0.96, 1.05][variant];
    const slap = (seed: number) =>
      puff(sr, 0.03, seed + variant * 11, { at: 1900 * size, q: 1.1, ring: 0.018 });
    return layers(sr, 0.24, 0.8, [
      [puff(sr, 0.012, 3 + variant, { at: 3400, q: 0.5, rise: 0.0004, ring: 0.009 }), 0, 0.9],
      [thump(sr, 520 * size, 118 * size, 0.13), 0.001, 0.75],
      [puff(sr, 0.16, 7 + variant, { at: [1150 * size, 420], q: 0.7, ring: 0.13 }), 0.002, 1.1],
      [slap(20), 0.014 + variant * 0.002, 0.5],
      [slap(30), 0.029 + variant * 0.003, 0.32],
      [slap(40), 0.041 + variant * 0.002, 0.18],
    ]);
  };

export const UI = {
  hover: (sr) => layers(sr, 0.04, 0.05, [[tock(sr, 1480, 0.03), 0, 1]]),
  press: (sr) =>
    layers(sr, 0.12, 0.3, [
      [puff(sr, 0.012, 2, { at: 2600, ring: 0.008 }), 0, 0.6],
      [tock(sr, 640, 0.045), 0.002, 0.7],
      [thump(sr, 210, 120, 0.09), 0.004, 0.8],
    ]),
  back: (sr) =>
    layers(sr, 0.16, 0.26, [
      [tock(sr, 520, 0.05), 0, 0.7],
      [tock(sr, 390, 0.06), 0.055, 0.8],
      [thump(sr, 170, 95, 0.09), 0.055, 0.7],
    ]),
  open: (sr) =>
    layers(sr, 0.6, 0.32, [
      [puff(sr, 0.16, 9, { at: [900, 2400], rise: 0.09, ring: 0.07 }), 0, 0.5],
      [tock(sr, 560, 0.05), 0.09, 0.5],
      [string(sr, 67), 0.09, 0.8],
      [string(sr, 74), 0.15, 0.9],
    ]),
  /** Two short tuba notes shaking their head. */
  refuse: (sr) => {
    const low = (midi: number) => finish(BAND.tuba.render(sr, midi).slice(0, sr * 0.13), sr, 1);
    return layers(sr, 0.36, 0.42, [
      [low(50), 0, 0.9],
      [low(47), 0.15, 1],
      [tock(sr, 300, 0.05), 0, 0.5],
      [tock(sr, 270, 0.05), 0.15, 0.5],
    ]);
  },
  /** A till: the drawer, the bell, small change. */
  buy: (sr) =>
    layers(sr, 0.95, 0.42, [
      [tock(sr, 900, 0.04), 0, 0.6],
      [clank(sr, 620, 0.12), 0.05, 0.35],
      [thump(sr, 190, 85, 0.14), 0.055, 0.8],
      [bell(sr, 86, 0.8), 0.09, 0.42],
      [bell(sr, 91, 0.8), 0.135, 0.36],
      [scatter(sr, 0.4, 9, 6, (_, l) => bell(sr, 96 + Math.round(l * 7), 0.14)), 0.2, 0.09],
    ]),
  /** Tyres on the floor: the weight, the springs, some dirt. */
  place: (sr) =>
    layers(sr, 0.5, 0.55, [
      [thump(sr, 150, 58, 0.24), 0, 1],
      [puff(sr, 0.12, 12, { at: 420, q: 0.7, ring: 0.1 }), 0, 0.8],
      [thump(sr, 120, 64, 0.14), 0.13, 0.35],
      [clank(sr, 480, 0.1), 0.012, 0.16],
      [
        scatter(sr, 0.34, 26, 3, (i) => puff(sr, 0.02, i, { at: 1500 + i * 60, ring: 0.014 })),
        0.02,
        0.4,
      ],
    ]),
  /** Three clicks of the ratchet, then the badge is stamped on. */
  install: (sr) =>
    layers(sr, 0.95, 0.5, [
      ...[0, 0.055, 0.11].map((at, i): [Float32Array, number, number] => [
        tock(sr, 1350 + i * 120, 0.035),
        at,
        0.4,
      ]),
      [thump(sr, 175, 62, 0.2), 0.2, 1],
      [puff(sr, 0.05, 4, { at: 900, ring: 0.04 }), 0.2, 0.9],
      [clank(sr, 1175, 0.5), 0.202, 0.26],
      [bell(sr, 79, 0.6), 0.27, 0.2],
      [bell(sr, 83, 0.6), 0.32, 0.2],
      [bell(sr, 86, 0.6), 0.37, 0.22],
    ]),
  count: (sr) =>
    layers(sr, 0.3, 0.36, [
      [tock(sr, 820, 0.07), 0, 0.9],
      [string(sr, 62, 0.28), 0, 0.7],
      [thump(sr, 160, 90, 0.1), 0, 0.5],
    ]),
  /** A small horn, two notes at once, and off they go. */
  go: (sr) => {
    const toot = (midi: number) => finish(BAND.cornet.render(sr, midi, 0.34), sr, 1, 0.09);
    return layers(sr, 0.5, 0.42, [
      [toot(67), 0, 0.5],
      [toot(71), 0, 0.45],
      [thump(sr, 170, 60, 0.2), 0, 0.8],
      [BAND.cymbal.render(sr, 60), 0, 0.22],
    ]);
  },
  /** A mantel clock, for each of the last ten seconds. */
  tick: (sr) =>
    layers(sr, 0.12, 0.34, [
      [tock(sr, 1175, 0.05), 0, 1],
      [tock(sr, 2350, 0.02), 0, 0.4],
      [thump(sr, 240, 150, 0.06), 0, 0.5],
    ]),
  /** Thirty seconds left. */
  alert: (sr) =>
    layers(sr, 0.8, 0.34, [
      [bell(sr, 81, 0.6), 0, 0.8],
      [bell(sr, 81, 0.6), 0.16, 0.9],
      [tock(sr, 1175, 0.05), 0, 0.5],
      [tock(sr, 1175, 0.05), 0.16, 0.5],
    ]),
  coin: (sr) =>
    layers(sr, 0.3, 0.16, [
      [bell(sr, 91, 0.22), 0, 0.8],
      [bell(sr, 95, 0.28), 0.045, 1],
    ]),
  /** Money counting up: coins that fall faster and climb, then the total rings. */
  roll: (sr) => {
    const coins = Array.from({ length: 15 }, (_, i): [Float32Array, number, number] => [
      bell(sr, [86, 88, 91, 93, 95][Math.floor(i / 3)], 0.13),
      0.62 * (1 - (1 - i / 15) ** 1.5),
      0.22 + i * 0.018,
    ]);
    return layers(sr, 1.4, 0.3, [
      ...coins,
      [bell(sr, 91, 0.7), 0.66, 0.6],
      [bell(sr, 98, 0.7), 0.7, 0.5],
      [thump(sr, 190, 90, 0.12), 0.66, 0.5],
    ]);
  },
  /** The whole band falls in on a G while the anvil lands. */
  rush: (sr) => {
    const brass = (midi: number) => finish(BAND.cornet.render(sr, midi, 0.75), sr, 1, 0.25);
    return layers(sr, 1.3, 0.62, [
      [puff(sr, 0.24, 14, { at: [500, 3600], rise: 0.2, ring: 0.05 }), 0, 0.8],
      [thump(sr, 190, 56, 0.4), 0.17, 1],
      [BAND.anvil.render(sr, 60), 0.17, 0.5],
      [BAND.anvil.render(sr, 60), 0.4, 0.3],
      [BAND.cymbal.render(sr, 60), 0.17, 0.4],
      [brass(62), 0.17, 0.3],
      [brass(67), 0.18, 0.34],
      [brass(71), 0.215, 0.34],
      [brass(74), 0.25, 0.36],
      [brass(79), 0.285, 0.38],
    ]);
  },
} satisfies Record<string, Recipe>;

/** Versions of each tool and impact, so that the same one is not heard twice in a row. */
export const TAKES = 3;
export type Material = 'armor' | 'rubber' | 'straw' | 'crumble' | 'concrete' | 'solid';
const straw = (sr: number, seconds: number, seed: number) =>
  scatter(sr, seconds, Math.round(seconds * 150), seed, (i, l) =>
    puff(sr, 0.014, seed + i, { at: 1700 + l * 2600, q: 1, ring: 0.01 }),
  );

/** One stroke of each tool, `seed` choosing between takes. */
export const TOOLS: Record<VehicleKind, (sr: number, seed: number) => Float32Array> = {
  // The ram, the bale leaving, straw behind it.
  baler: (sr, seed) =>
    layers(sr, 0.4, 0.44, [
      [puff(sr, 0.06, seed, { at: [2200, 900], rise: 0.03, ring: 0.03 }), 0, 0.5],
      [thump(sr, 210, 72, 0.2), 0.035, 1],
      [puff(sr, 0.12, seed + 1, { at: 520, ring: 0.1 }), 0.035, 0.9],
      [clank(sr, 390, 0.09), 0.035, 0.25],
      [straw(sr, 0.26, seed), 0.06, 0.35],
    ]),
  // The drum turns over and a lump of concrete lets go.
  mixer: (sr, seed) =>
    layers(sr, 0.42, 0.42, [
      [thump(sr, 105, 175, 0.16), 0, 0.7],
      [puff(sr, 0.3, seed, { at: [330, 760], q: 1.6, rise: 0.07, ring: 0.2 }), 0, 1.5],
      [
        scatter(sr, 0.3, 12, seed, (_, l) => sweep(sr, 0.05, 260 + l * 320, 520 + l * 500, 0.045)),
        0.03,
        0.22,
      ],
      [clank(sr, 240, 0.12), 0.012, 0.2],
    ]),
  // A valve and a cone of drops.
  sprayer: (sr, seed) =>
    layers(sr, 0.34, 0.2, [
      [tock(sr, 1100, 0.02), 0, 0.4],
      [puff(sr, 0.3, seed, { at: [3000, 4300], q: 0.7, rise: 0.02, ring: 0.27 }), 0.004, 1],
      [
        scatter(sr, 0.3, 22, seed, (_, l) => sweep(sr, 0.02, 1700 + l * 1500, 1200, 0.018)),
        0.03,
        0.14,
      ],
    ]),
  // A gust that opens and closes.
  blower: (sr, seed) =>
    layers(sr, 0.5, 0.36, [
      [puff(sr, 0.48, seed, { at: [380, 1100], q: 0.9, rise: 0.1, ring: 0.36 }), 0, 1.4],
      [puff(sr, 0.45, seed + 5, { at: [900, 520], q: 3, rise: 0.08, ring: 0.3 }), 0, 0.8],
      [thump(sr, 130, 88, 0.18), 0.02, 0.35],
    ]),
  // Four blades of the reel through dry stalks.
  harvester: (sr, seed) =>
    layers(sr, 0.2, 0.24, [
      ...[0, 0.028, 0.055, 0.082].map((at, i): [Float32Array, number, number] => [
        tock(sr, 520 + ((seed + i) % 3) * 70, 0.03),
        at,
        0.5,
      ]),
      [puff(sr, 0.15, seed, { at: [2600, 1700], rise: 0.02, ring: 0.12 }), 0, 0.7],
      [straw(sr, 0.14, seed), 0.01, 0.3],
    ]),
  // The blade scrapes, then takes the weight.
  bulldozer: (sr, seed) =>
    layers(sr, 0.4, 0.46, [
      [puff(sr, 0.26, seed, { at: [1400, 620], q: 1.1, rise: 0.03, ring: 0.2 }), 0, 0.9],
      [thump(sr, 125, 60, 0.26), 0.05, 1],
      [clank(sr, 310, 0.16), 0.05, 0.36],
      [
        scatter(sr, 0.28, 18, seed, (i) => puff(sr, 0.02, i, { at: 800 + i * 50, ring: 0.016 })),
        0.08,
        0.5,
      ],
    ]),
  // Oil in the cylinder, then the bucket bites.
  excavator: (sr, seed) =>
    layers(sr, 0.44, 0.44, [
      [filter(sweep(sr, 0.2, 330, 480, 0.3, 2), sr, 'low', 900), 0, 0.14],
      [puff(sr, 0.14, seed, { at: [700, 1200], q: 2, rise: 0.08, ring: 0.05 }), 0, 0.6],
      [thump(sr, 165, 62, 0.22), 0.11, 1],
      [clank(sr, 520, 0.22), 0.11, 0.4],
      [
        scatter(sr, 0.24, 16, seed, (i) => puff(sr, 0.02, i, { at: 700 + i * 70, ring: 0.016 })),
        0.13,
        0.5,
      ],
    ]),
  // The cable runs out and the hook rings.
  crane: (sr, seed) =>
    layers(sr, 0.55, 0.3, [
      ...[0, 0.022, 0.044, 0.066].map((at): [Float32Array, number, number] => [
        tock(sr, 1700, 0.016),
        at,
        0.22,
      ]),
      [puff(sr, 0.12, seed, { at: [1300, 2200], q: 1.4, rise: 0.05, ring: 0.05 }), 0, 0.4],
      [clank(sr, 784, 0.42), 0.09, 0.6],
      [thump(sr, 190, 90, 0.12), 0.09, 0.8],
    ]),
};

export const IMPACTS: Record<Material, (sr: number, seed: number) => Float32Array> = {
  armor: (sr, seed) =>
    layers(sr, 0.4, 0.26, [
      [clank(sr, 1320 + seed * 45, 0.34), 0, 0.7],
      [puff(sr, 0.02, seed, { at: 3000, ring: 0.014 }), 0, 0.8],
      [thump(sr, 300, 170, 0.07), 0, 0.5],
    ]),
  // It gives, and springs back without bursting.
  rubber: (sr, seed) =>
    layers(sr, 0.2, 0.26, [
      [sweep(sr, 0.17, 240, 410, 0.15, 5), 0, 0.8],
      [thump(sr, 330, 140, 0.08), 0, 0.7],
      [puff(sr, 0.04, seed, { at: 1100, ring: 0.03 }), 0, 0.5],
    ]),
  straw: (sr, seed) =>
    layers(sr, 0.28, 0.22, [
      [straw(sr, 0.25, seed), 0, 0.8],
      [thump(sr, 150, 80, 0.12), 0, 0.6],
      [puff(sr, 0.14, seed, { at: 700, ring: 0.11 }), 0, 0.6],
    ]),
  crumble: (sr, seed) =>
    layers(sr, 0.3, 0.2, [
      [
        scatter(sr, 0.27, 24, seed, (i, l) => tock(sr, 500 + l * 900, 0.018 + (i % 3) * 0.004)),
        0,
        0.6,
      ],
      [puff(sr, 0.16, seed, { at: 900, ring: 0.13 }), 0, 0.7],
    ]),
  concrete: (sr, seed) =>
    layers(sr, 0.34, 0.4, [
      [thump(sr, 180, 66, 0.2), 0, 1],
      [puff(sr, 0.2, seed, { at: [1300, 380], q: 1, ring: 0.15 }), 0, 1.2],
      [
        scatter(sr, 0.24, 10, seed, (_, l) => sweep(sr, 0.03, 700 + l * 500, 300, 0.026)),
        0.03,
        0.2,
      ],
    ]),
  solid: (sr, seed) =>
    layers(sr, 0.26, 0.36, [
      [thump(sr, 220, 88, 0.15), 0, 1],
      [tock(sr, 430 + seed * 20, 0.07), 0, 0.5],
      [puff(sr, 0.05, seed, { at: 1400, ring: 0.035 }), 0, 0.6],
    ]),
};

type EngineClass = 'tractor' | 'crawler' | 'truck' | 'fan';
export interface Engine {
  /** How much faster it turns at full speed. */
  revs: number;
  /** Low-pass at rest and at full speed. */
  muffle: [number, number];
  loop: Recipe;
}
/** One second or so of running engine whose end meets its start. */
function engineLoop(
  strokes: number,
  /** Strokes a second at rest. */
  hzAt: number,
  { knock, growl, hiss, uneven }: { knock: number; growl: number; hiss: number; uneven: number },
): Recipe {
  return (sr) => {
    const step = Math.round(sr / hzAt),
      length = step * strokes;
    const out = new Float32Array(length);
    const ring = (sound: Float32Array, at: number, level: number) => {
      for (let i = 0; i < sound.length; i++) out[(at + i) % length] += sound[i] * level;
    };
    for (let s = 0; s < strokes; s++) {
      const push = 1 - uneven * (s % 4 === 0 ? 0 : s % 2 ? 1 : 0.5);
      ring(thump(sr, 170, 74, 0.075), s * step, push * 0.7);
      ring(puff(sr, 0.05, 50 + (s % 4), { at: growl, q: 1, ring: 0.045 }), s * step, push * 3);
      ring(tock(sr, 940 + (s % 4) * 60, 0.02), s * step + Math.round(step * 0.4), knock);
    }
    const air = filter(noise(length, 77), sr, 'band', 1500, 0.6, true);
    for (let i = 0; i < length; i++) out[i] += air[i] * hiss;
    filter(out, sr, 'high', 55, 0.7, true);
    let mean = 0,
      top = 0;
    for (const v of out) mean += v / length;
    for (const v of out) top = Math.max(top, Math.abs(v - mean));
    return out.map((v) => ((v - mean) / top) * 0.5);
  };
}
export const ENGINES: Record<EngineClass, Engine> = {
  tractor: {
    revs: 1.1,
    muffle: [750, 2300],
    loop: engineLoop(20, 17, { knock: 0.3, growl: 520, hiss: 0.05, uneven: 0.35 }),
  },
  crawler: {
    revs: 0.9,
    muffle: [620, 1900],
    loop: engineLoop(16, 13, { knock: 0.4, growl: 430, hiss: 0.05, uneven: 0.25 }),
  },
  truck: {
    revs: 1,
    muffle: [700, 2100],
    loop: engineLoop(24, 22, { knock: 0.22, growl: 470, hiss: 0.07, uneven: 0.18 }),
  },
  fan: {
    revs: 1.3,
    muffle: [900, 2800],
    loop: engineLoop(28, 27, { knock: 0.14, growl: 760, hiss: 0.2, uneven: 0.12 }),
  },
};
export const ENGINE_OF: Record<VehicleKind, EngineClass> = {
  harvester: 'tractor',
  baler: 'tractor',
  sprayer: 'tractor',
  excavator: 'crawler',
  bulldozer: 'crawler',
  crane: 'truck',
  mixer: 'truck',
  blower: 'fan',
};
/** Track links over the rollers, for crawlers on the move. */
export const tracks: Recipe = (sr) => {
  const length = Math.round(sr * 0.9),
    out = new Float32Array(length);
  for (let i = 0; i < 10; i++) {
    const hit = clank(sr, 430 + (i % 3) * 38, 0.06);
    for (let n = 0; n < hit.length; n++)
      out[(Math.round((i * length) / 10) + n) % length] += hit[n] * (i % 2 ? 0.7 : 1);
  }
  filter(out, sr, 'low', 2400, 0.7, true);
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  return out.map((v) => (v / top) * 0.5);
};
