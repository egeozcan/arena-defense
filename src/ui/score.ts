// The music as written: chords, tunes and grooves, without any sound. Everything is in G, in 4/4,
// and the tempos stand 4 : 5 : 6, so one scene can hand over to the next on a bar line.

export type Instrument =
  | 'tuba'
  | 'banjo'
  | 'ukulele'
  | 'accordion'
  | 'clarinet'
  | 'cornet'
  | 'glockenspiel'
  | 'drum'
  | 'brush'
  | 'snare'
  | 'block'
  | 'shaker'
  | 'anvil'
  | 'spanner'
  | 'cymbal';
export type SceneName = 'title' | 'prepare' | 'combat' | 'garage';
export type StingerName = 'wave' | 'cleared' | 'victory' | 'defeat';

export interface Note {
  /** Start and length in eighths, counted from the start of the bar. */
  at: number;
  length: number;
  by: Instrument;
  /** MIDI notes. Drums use 60, or another number for a second size of the same thing. */
  notes: number[];
  level: number;
}
interface Layer {
  /** Share of intensity from which, and up to which, the part plays. */
  from: number;
  to: number;
  /** Plays during a Rush only. */
  rush: boolean;
  /** Plays on every nth time round only. */
  pass: [turn: number, of: number] | null;
}
export type Part = Layer & { by: Instrument; bars: Note[][] };
export interface Scene {
  bpm: number;
  /** Where the second eighth of a beat falls: 0.5 is even, 0.67 is a full shuffle. */
  swing: number;
  chords: string[];
  parts: Part[];
}

export const BAR = 8;
export const barSeconds = (bpm: number) => (4 * 60) / bpm;
export const KEY = [7, 9, 11, 0, 2, 4, 6];
/** Five notes of the key that sit well over every chord used here. Chains climb them. */
export const PENTATONIC = [62, 64, 67, 69, 71, 74, 76, 79, 81, 83, 86];

const PITCH: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  o: [0, 3, 6, 9],
};
const pitchClass = (name: string) =>
  PITCH[name[0].toLowerCase()] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0);

/** Pitch classes of a chord, the root first. */
export function chordTones(name: string) {
  const [, root, quality] = /^([A-G][#b]?)(.*)$/.exec(name)!;
  return QUALITY[quality].map((step) => (pitchClass(root) + step + 12) % 12);
}
/** The chord under a moment of a bar. A bar holds one chord, or two of half a bar each. */
export function chordAt(bar: string, at: number) {
  const chords = bar.split(' ');
  return chords[Math.min(chords.length - 1, Math.floor((at / BAR) * chords.length))];
}

/** Reads `d4/1 b4/2 -/5 | …`: pitch, octave and length in eighths; a dash is a rest. */
export function tune(by: Instrument, level: number, text: string, shift = 0): Note[][] {
  return text.split('|').map((bar) => {
    let at = 0;
    const notes: Note[] = [];
    for (const word of bar.trim().split(/\s+/)) {
      const [name, size] = word.split('/');
      const length = Number(size);
      if (name !== '-') {
        const midi = pitchClass(name) + 12 * (Number(name.at(-1)) + 1) + shift;
        // The beat leans a little on one and three, as a player would.
        const lean = at === 0 ? 1.1 : at === 4 ? 1.04 : at % 2 ? 0.88 : 0.96;
        notes.push({ at, length, by, notes: [midi], level: level * lean });
      }
      at += length;
    }
    if (Math.abs(at - BAR) > 1e-9) throw new Error(`A bar of ${at} eighths: ${bar.trim()}`);
    return notes;
  });
}

/** Lowest note of a pitch class at or above `from`. */
const above = (from: number, pc: number) => from + ((((pc - from) % 12) + 12) % 12);
/** Notes of a chord stacked upwards from `from`. */
function voicing(chord: string, from: number, count: number) {
  const tones = chordTones(chord)
    .map((pc) => above(from, pc))
    .sort((a, b) => a - b);
  return Array.from(
    { length: count },
    (_, i) => tones[i % tones.length] + 12 * Math.floor(i / tones.length),
  );
}

type Groove = (bar: string, next: string, index: number) => Omit<Note, 'by'>[];
const BASS = 36;

/** Tuba: root and fifth on one and three, walking up to the next chord at the end of a phrase. */
const oompah: Groove = (bar, next, index) => {
  const first = chordAt(bar, 0),
    second = chordAt(bar, 4);
  const root = above(BASS, chordTones(first)[0]);
  const fifth = above(BASS, chordTones(second)[first === second ? 2 : 0]);
  const notes = [
    { at: 0, length: 1.7, notes: [root], level: 1 },
    { at: 4, length: 1.5, notes: [fifth], level: 0.86 },
  ];
  if (index % 4 === 3) notes.push({ at: 6, length: 1.4, notes: [step(next)], level: 0.8 });
  return notes;
};
/** The note of the key just under the root of the coming chord. */
function step(next: string) {
  const root = above(BASS, chordTones(chordAt(next, 0))[0]);
  let note = root - 1;
  while (!KEY.includes(note % 12)) note--;
  return note < BASS ? note + 12 : note;
}
/** Tuba in quarters, for the garage. */
const walk: Groove = (bar, next) =>
  [0, 2, 4, 6].map((at) => {
    const tones = chordTones(chordAt(bar, at));
    const split = bar.includes(' ');
    const note = at === 6 ? step(next) : above(BASS, tones[split ? (at === 2 ? 1 : 0) : at / 2]);
    return { at, length: 1.6, notes: [note], level: at % 4 ? 0.82 : 1 };
  });
/** The other two beats of the bar for the tuba, once time runs short. */
const press: Groove = (bar) =>
  [2, 6].map((at) => ({
    at,
    length: 1.1,
    notes: [above(BASS, chordTones(chordAt(bar, at))[0]) + 12],
    level: 0.9,
  }));
/** Tuba in eighths, low and high, for a Rush. */
const pump: Groove = (bar) =>
  [1, 3, 5, 7].map((at) => ({
    at,
    length: 0.7,
    notes: [above(BASS, chordTones(chordAt(bar, at))[0]) + 12],
    level: 0.8,
  }));
const hits =
  (times: number[], from: number, count: number, length: number): Groove =>
  (bar) =>
    times.map((at, i) => ({
      at,
      length,
      notes: voicing(chordAt(bar, at), from, count),
      level: i % 2 ? 0.85 : 1,
    }));
/** Notes of the chord one by one, in an order that repeats against the beat. */
const roll =
  (order: number[], from: number, size: number): Groove =>
  (bar, _next, index) =>
    Array.from({ length: BAR / size }, (_, i) => {
      const at = i * size;
      const pick = order[(i + (index % 2) * 3) % order.length];
      return {
        at,
        length: size * 1.6,
        notes: [voicing(chordAt(bar, at), from, 5)[pick]],
        level: at % 2 ? 0.74 : 1,
      };
    });
/** One bar per word in sixteenths: x strong, o soft. The words repeat, the last ends a phrase. */
const beat =
  (words: string, note = 60): Groove =>
  (_bar, _next, index) => {
    const bars = words.split(' ');
    return [...bars[index % bars.length]].flatMap((c, i) =>
      c === '.' ? [] : [{ at: i / 2, length: 0.5, notes: [note], level: c === 'x' ? 1 : 0.55 }],
    );
  };

function scene(
  bpm: number,
  swing: number,
  chart: string,
  parts: (Partial<Layer> & { by: Instrument; level: number; play: Groove | string })[],
): Scene {
  const chords = chart.split('|').map((c) => c.trim());
  return {
    bpm,
    swing,
    chords,
    parts: parts.map(({ by, level, play, from = 0, to = 2, rush = false, pass = null }) => ({
      by,
      from,
      to,
      rush,
      pass,
      bars:
        typeof play === 'string'
          ? tune(by, level, play)
          : chords.map((bar, i) =>
              play(bar, chords[(i + 1) % chords.length], i).map((n) => ({
                ...n,
                by,
                level: n.level * level,
              })),
            ),
    })),
  };
}

// The tune of the game climbs a sixth and drifts down again, as a balloon does.
const title = scene(
  92,
  0.58,
  `G | G | C | D7 | G | Em | C D7 | A7 D7 |
   G | G | C | D7 | G | E7 | Am D7 | G |
   C | C#o | G | E7 | A7 | A7 | D7 | D7 |
   G | G | C | Cm | G | E7 | A7 D7 | G D7`,
  [
    { by: 'tuba', level: 0.8, play: oompah },
    { by: 'ukulele', level: 0.5, play: hits([2, 6, 7], 60, 4, 1.4) },
    { by: 'brush', level: 0.4, play: beat('o...x...o...x.o. o...x...o.o.x...') },
    { by: 'block', level: 0.36, play: beat('........ ......o. ........ ....o.x.') },
    {
      by: 'accordion',
      level: 0.62,
      play: `d4/1 b4/2 a4/1 b4/2 g4/2 | d4/1 b4/2 a4/1 d5/4 | e4/1 c5/2 b4/1 c5/2 a4/2 | f#4/1 c5/2 b4/1 a4/4 |
        d4/1 b4/2 a4/1 b4/2 d5/2 | e5/3 d5/1 b4/2 g4/2 | c5/2 e5/2 d5/1 c5/1 a4/2 | a4/2 c#5/2 d5/1 c5/1 a4/2 |
        d4/1 b4/2 a4/1 b4/2 g4/2 | d4/1 b4/2 d5/1 g5/4 | e5/1 g5/2 e5/1 c5/2 e5/2 | d5/1 c5/2 b4/1 a4/4 |
        d4/1 b4/2 a4/1 b4/2 d5/2 | e5/3 d5/1 b4/2 g#4/2 | a4/1 c5/2 e5/1 d5/1 c5/1 a4/1 f#4/1 | g4/3 d5/1 g4/2 -/2 |
        g4/4 e4/4 | g4/4 e4/4 | b4/4 d4/4 | b4/4 g#4/4 | g4/4 e4/4 | c#5/4 g4/4 | f#4/4 a4/4 | c5/4 a4/2 -/2 |
        d4/1 b4/2 a4/1 b4/2 g4/2 | d4/1 b4/2 a4/1 d5/4 | e5/1 g5/2 f#5/1 g5/2 e5/2 | eb5/1 g5/2 eb5/1 c5/4 |
        d5/1 b4/2 a4/1 b4/2 d5/2 | e5/2 d5/1 b4/1 g#4/2 b4/2 | c#5/2 e5/1 c#5/1 d5/1 c5/1 a4/1 f#4/1 | g4/3 b4/1 a4/2 -/2`,
    },
    {
      by: 'clarinet',
      level: 0.42,
      play: `-/8 | -/8 | -/8 | -/8 | -/8 | -/8 | -/8 | -/4 d4/1 e4/1 f#4/2 |
        b3/4 d4/4 | d4/4 b3/4 | c4/4 e4/4 | f#4/4 d4/2 c4/2 | b3/4 d4/4 | g#3/4 b3/4 | c4/4 c4/2 a3/2 | b3/6 -/2 |
        e5/2 g5/2 e5/2 c5/2 | e5/2 g5/1 e5/1 c#5/2 a#4/2 | d5/3 b4/1 g4/2 b4/2 | d5/2 b4/2 g#4/2 b4/2 |
        c#5/3 b4/1 a4/2 c#5/2 | e5/2 g5/2 e5/2 c#5/2 | d5/2 f#5/2 a5/2 f#5/1 e5/1 | d5/1 c5/1 b4/1 a4/1 f#4/2 -/2 |
        b3/4 d4/4 | d4/4 b3/4 | c4/4 e4/4 | eb4/4 g4/4 | d4/4 g4/4 | g#4/4 e4/4 | g4/4 f#4/2 d4/2 | d4/4 f#4/2 -/2`,
    },
    {
      by: 'glockenspiel',
      level: 0.3,
      play: `-/8 | -/8 | -/8 | -/4 d6/1 a5/1 f#5/2 | -/8 | -/8 | -/8 | -/8 |
        -/8 | -/8 | -/8 | -/4 f#5/1 a5/1 d6/2 | -/8 | -/8 | -/8 | -/4 b5/1 d6/1 g6/2 |
        c6/4 g5/4 | e6/4 c#6/4 | d6/4 b5/4 | g#5/4 e6/4 | a5/4 e6/4 | c#6/4 g5/4 | d6/4 a5/4 | -/4 f#5/1 a5/1 d6/2 |
        -/8 | -/8 | -/4 e6/1 c6/1 g5/2 | -/4 g6/1 eb6/1 c6/2 | -/8 | -/8 | -/8 | -/4 d6/1 a5/1 f#5/2`,
    },
  ],
);

const prepare = scene(
  115,
  0.54,
  `G | Em | C | D7 | G | Em | Am | D7 | C | G | Am | Em | C | Cm | G E7 | Am D7`,
  [
    { by: 'tuba', level: 0.62, play: (...a) => oompah(...a).filter((n) => n.at !== 4 || a[2] % 2) },
    { by: 'ukulele', level: 0.5, play: roll([0, 2, 3, 1, 3, 2], 55, 1) },
    { by: 'brush', level: 0.3, play: beat('....o.......o... ....o.......o.o.') },
    { by: 'block', level: 0.36, play: beat('x..o..x......... ................') },
    { by: 'block', level: 0.32, play: beat('................ ........o.o.x...', 67) },
    {
      by: 'clarinet',
      level: 0.56,
      pass: [0, 2],
      play: `d4/1 b4/2 a4/1 g4/4 | -/4 e4/1 g4/1 b4/2 | c5/3 b4/1 g4/4 | -/4 f#4/1 a4/1 c5/2 |
        b4/1 d5/2 b4/1 g4/4 | -/4 g4/1 b4/1 e5/2 | e5/3 d5/1 c5/2 a4/2 | a4/1 f#4/1 d4/2 -/4 |
        e4/1 c5/2 b4/1 c5/4 | d4/1 b4/2 a4/1 b4/4 | c4/1 a4/2 g4/1 a4/2 c5/2 | b4/3 g4/1 e4/4 |
        -/2 e5/2 c5/1 d5/1 e5/2 | eb5/3 d5/1 c5/4 | b4/2 d5/2 e5/1 d5/1 b4/2 | c5/1 a4/1 e4/2 f#4/1 a4/1 d4/2`,
    },
    {
      by: 'accordion',
      level: 0.46,
      pass: [1, 2],
      play: `g4/3 b4/1 d5/4 | -/2 b4/1 g4/1 e4/4 | e4/1 g4/2 c5/1 e5/4 | -/2 d5/1 c5/1 a4/4 |
        b4/3 g4/1 d4/4 | -/2 e4/1 g4/1 b4/4 | c5/2 b4/1 a4/1 e5/4 | d5/1 c5/1 a4/1 f#4/1 d4/2 -/2 |
        g4/3 e4/1 c5/4 | b4/1 d5/2 b4/1 g4/4 | e5/1 c5/2 a4/1 e4/4 | g4/1 b4/2 g4/1 e4/4 |
        c5/2 e5/2 g5/3 -/1 | g5/1 eb5/2 d5/1 c5/4 | b4/1 a4/1 g4/2 g#4/1 b4/1 e5/2 | e5/1 c5/1 a4/2 c5/1 a4/1 f#4/2`,
    },
    {
      by: 'glockenspiel',
      level: 0.24,
      pass: [1, 2],
      play: `-/8 | -/4 -/1 e6/1 b5/2 | -/8 | -/4 -/1 d6/1 f#5/2 | -/8 | -/4 -/1 b5/1 g5/2 | -/8 | -/8 |
        -/4 -/1 e6/1 g5/2 | -/8 | -/4 -/1 c6/1 e6/2 | -/8 | -/8 | -/4 -/1 eb6/1 g5/2 | -/8 | -/8`,
    },
  ],
);

const garage = scene(
  92,
  0.65,
  `G | G | C | G | E7 | A7 | D7 | G D7 | G | G7 | C | C#o | G E7 | A7 D7 | G | D7`,
  [
    { by: 'tuba', level: 0.8, play: walk },
    { by: 'ukulele', level: 0.42, play: hits([2, 6], 60, 4, 0.9) },
    { by: 'drum', level: 0.5, play: beat('x.......x..o....') },
    { by: 'brush', level: 0.42, play: beat('..o.x.o...o.x.o. ..o.x.o...o.x..o') },
    { by: 'anvil', level: 0.34, play: beat('............x... ............x.o.') },
    {
      by: 'spanner',
      level: 0.34,
      play: beat(
        '................ ......o.o....... ................ ..........oox... ................ ..o.o........... ................ ........o.o.x...',
      ),
    },
    {
      by: 'clarinet',
      level: 0.6,
      pass: [0, 2],
      play: `-/2 d4/1 g4/1 b4/2 a#4/1 b4/1 | d5/3 b4/1 g4/4 | -/2 e4/1 g4/1 c5/2 b4/1 c5/1 | d5/1 c5/1 b4/1 g4/1 d4/4 |
        -/2 g#4/1 b4/1 d5/3 b4/1 | c#5/3 a4/1 e4/4 | f#4/1 a4/1 c5/1 a4/1 d5/2 c5/2 | b4/2 g4/2 f#4/1 a4/1 d4/2 |
        d5/2 b4/1 d5/1 g5/3 d5/1 | f5/3 d5/1 b4/4 | e5/2 c5/1 e5/1 g5/3 e5/1 | e5/1 g5/1 e5/1 c#5/1 a#4/4 |
        d5/3 b4/1 g#4/2 b4/2 | a4/1 c#5/1 e5/2 d5/1 c5/1 a4/2 | g4/2 -/1 d4/1 g4/2 -/2 | -/8`,
    },
    {
      by: 'banjo',
      level: 0.72,
      pass: [1, 2],
      play: `g4/1 b4/1 d5/1 b4/1 g4/2 d4/2 | -/4 d5/1 b4/1 g4/2 | c5/1 e5/1 g5/1 e5/1 c5/2 g4/2 | -/4 b4/1 a4/1 g4/2 |
        b4/1 g#4/1 e4/1 g#4/1 b4/2 d5/2 | e5/1 c#5/1 a4/2 c#5/2 e5/2 | d5/1 c5/1 a4/1 f#4/1 a4/2 c5/2 | b4/4 a4/2 f#4/2 |
        b4/1 d5/1 b4/1 g4/1 b4/2 d5/2 | f5/2 d5/1 f5/1 d5/2 b4/2 | c5/1 e5/1 c5/1 g4/1 c5/2 e5/2 | g5/2 e5/1 c#5/1 a#4/2 g4/2 |
        b4/1 d5/1 g5/2 e5/1 d5/1 b4/2 | c#5/1 b4/1 a4/2 f#4/1 a4/1 c5/2 | b4/1 g4/1 d4/2 g4/2 -/2 | -/8`,
    },
    {
      by: 'accordion',
      level: 0.3,
      pass: [1, 2],
      play: `b3/4 d4/4 | d4/4 b3/4 | c4/4 e4/4 | d4/4 b3/4 | g#3/4 b3/4 | c#4/4 e4/4 | f#4/4 d4/4 | d4/4 f#4/4 |
        d4/4 b3/4 | f4/4 d4/4 | e4/4 g4/4 | g4/4 e4/4 | d4/4 g#4/4 | g4/4 f#4/4 | g4/4 d4/2 -/2 | -/8`,
    },
  ],
);

/** Levels of intensity at which the busy layer and the last thirty seconds come in. */
export const BUSY = 0.4;
export const HURRY = 0.85;
const combatTune = (first: string) => `${first}
        e5/3 f#5/1 g5/4 | e5/1 b4/1 g4/1 b4/1 e5/4 | d#5/3 e5/1 f#5/4 | d#5/1 b4/1 f#4/1 a4/1 b4/4 |
        c5/2 e5/2 g5/2 e5/2 | d5/2 b4/2 g4/2 b4/2 | a4/1 c#5/1 e5/1 c#5/1 g5/2 e5/2 | f#5/1 d5/1 a4/1 d5/1 f#5/2 -/2 |
        e5/2 g5/1 e5/1 c5/2 e5/2 | e5/2 g5/1 e5/1 c#5/2 a#4/2 | b4/1 d5/1 g5/1 d5/1 b4/2 d5/2 | d5/1 b4/1 g#4/1 b4/1 e5/4 |
        e5/1 c#5/1 a4/1 c#5/1 e5/2 g5/2 | f#5/1 d5/1 c5/1 a4/1 f#4/2 a4/2 | g4/1 b4/1 d5/1 g5/1 b5/2 g5/2 | -/2 d5/1 d5/1 d5/2 -/2`;
const theme =
  combatTune(`d4/1 b4/1 b4/1 a4/1 b4/1 g4/1 d4/2 | d4/1 b4/1 b4/1 a4/1 d5/4 | e4/1 c5/1 c5/1 b4/1 c5/1 g4/1 e4/2 | e4/1 c5/1 c5/1 d5/1 e5/4 |
        d5/1 c5/1 a4/1 f#4/1 a4/2 c5/2 | f#5/1 e5/1 d5/1 c5/1 a4/2 f#4/2 | g4/1 b4/1 d5/1 b4/1 g5/2 d5/2 | a4/2 d5/1 c5/1 a4/4 |
        d4/1 b4/1 b4/1 a4/1 b4/1 g4/1 d4/2 | d4/1 b4/1 b4/1 d5/1 g5/4 | e5/1 g5/1 g5/1 e5/1 c5/2 e5/2 | e5/1 g5/1 e5/1 c#5/1 a4/2 c#5/2 |
        d5/2 a4/1 d5/1 f#5/2 d5/2 | c5/1 b4/1 a4/1 g4/1 f#4/2 a4/2 | g4/2 d5/1 b4/1 g4/4 | f#4/1 b4/1 d#5/1 b4/1 f#5/4 |`);
const answer =
  combatTune(`g5/1 d5/1 b4/1 d5/1 g5/2 b4/2 | d5/2 b4/1 a4/1 g4/4 | g5/1 e5/1 c5/1 e5/1 g5/2 c5/2 | e5/2 c5/1 b4/1 g4/4 |
        a4/1 a4/1 d5/2 f#5/2 d5/2 | c5/1 c5/1 a4/2 d5/4 | b4/1 g4/1 b4/1 d5/1 g5/3 d5/1 | c5/1 a4/1 f#4/1 a4/1 d4/4 |
        g5/1 d5/1 b4/1 d5/1 g5/2 b4/2 | d5/1 e5/1 d5/1 b4/1 d5/4 | c5/1 e5/1 g5/1 e5/1 c5/3 e5/1 | c#5/1 e5/1 g5/1 e5/1 c#5/2 a4/2 |
        a4/1 d5/1 f#5/1 d5/1 a5/2 f#5/2 | d5/1 c5/1 a4/1 c5/1 f#4/2 a4/2 | b4/1 d5/1 b4/1 g4/1 d4/4 | d#5/1 f#5/1 b5/2 a5/2 f#5/2 |`);

const combat = scene(
  138,
  0.5,
  `G | G | C | C | D7 | D7 | G | D7 | G | G | C | A7 | D7 | D7 | G | B7 |
   Em | Em | B7 | B7 | C | G | A7 | D7 | C | C#o | G | E7 | A7 | D7 | G | D7`,
  [
    { by: 'tuba', level: 0.8, play: oompah },
    { by: 'banjo', level: 0.5, play: roll([0, 2, 4, 1, 3, 4], 55, 1) },
    { by: 'brush', level: 0.36, play: beat('..o.x.o...o.x.o. ..o.x.o...o.x.oo') },
    { by: 'block', level: 0.36, play: beat('................ x..x..x.........') },
    {
      by: 'clarinet',
      level: 0.38,
      to: HURRY,
      play: `d4/4 b3/4 | d4/6 -/2 | e4/4 c4/4 | e4/6 -/2 | f#4/4 d4/4 | c4/6 -/2 | b3/4 d4/4 | c4/4 a3/4 |
        b3/4 d4/4 | g4/6 -/2 | g4/4 e4/4 | g4/4 c#4/4 | f#4/4 d4/4 | a3/4 c4/4 | b3/6 -/2 | d#4/4 f#4/4 |
        g4/4 e4/4 | g4/6 -/2 | f#4/4 d#4/4 | a4/6 -/2 | g4/4 e4/4 | d4/4 b3/4 | c#4/4 e4/4 | f#4/6 -/2 |
        e4/4 g4/4 | g4/4 e4/4 | d4/4 g4/4 | g#4/4 e4/4 | g4/4 e4/4 | f#4/4 c4/4 | b3/4 d4/4 | a3/4 -/4`,
    },
    { by: 'cornet', level: 0.6, from: BUSY, pass: [0, 3], play: theme },
    { by: 'accordion', level: 0.62, from: BUSY, pass: [1, 3], play: answer },
    { by: 'clarinet', level: 0.6, from: BUSY, pass: [2, 3], play: theme },
    { by: 'drum', level: 0.6, from: BUSY, play: beat('x.......x....... x.......x.....o.') },
    {
      by: 'snare',
      level: 0.34,
      from: BUSY,
      play: beat('....x..o....x... ....x..o....x.oo ....x..o....x... ....x..o..o.xoxo'),
    },
    { by: 'ukulele', level: 0.36, from: BUSY, play: hits([2, 6], 60, 4, 0.7) },
    { by: 'block', level: 0.4, from: HURRY, play: beat('x...x...x...x...', 67) },
    { by: 'block', level: 0.34, from: HURRY, play: beat('..x...x...x...x.') },
    { by: 'tuba', level: 0.7, from: HURRY, play: press },
    { by: 'shaker', level: 0.3, from: HURRY, play: beat('xoooxoooxoooxooo') },
    { by: 'banjo', level: 0.55, from: HURRY, play: roll([2, 4, 3, 4], 67, 0.5) },
    { by: 'anvil', level: 0.4, rush: true, play: beat('....x.......x... ....x.......x.o.') },
    { by: 'cornet', level: 0.5, rush: true, play: hits([0, 1.5, 3, 5, 6.5], 64, 3, 0.8) },
    { by: 'tuba', level: 0.6, rush: true, play: pump },
    { by: 'spanner', level: 0.3, rush: true, play: beat('..o...o...o...o.') },
  ],
);

export const SCENES: Record<SceneName, Scene> = { title, prepare, combat, garage };

export interface Stinger {
  bpm: number;
  chords: string[];
  bars: Note[][];
  /** Eighths after which the next scene starts. */
  length: number;
}
function stinger(bpm: number, chart: string, length: number, parts: Note[][][]): Stinger {
  const chords = chart.split('|').map((c) => c.trim());
  return { bpm, chords, length, bars: chords.map((_, i) => parts.flatMap((p) => p[i] ?? [])) };
}
/** The same line for a second player: the next note of the chord underneath. */
function below(line: Note[][], chart: string, by: Instrument, level: number) {
  const chords = chart.split('|').map((c) => c.trim());
  return line.map((bar, i) =>
    bar.map((n) => {
      const tones = chordTones(chordAt(chords[i], n.at));
      let note = n.notes[0] - 3;
      while (!tones.includes(note % 12)) note--;
      return { ...n, by, notes: [note], level: n.level * level };
    }),
  );
}

const waveCall = tune('cornet', 0.7, 'd5/1 d5/1 g5/1 b5/1 -/4');
const clearedChart = 'C D7 | G';
const clearedCall = tune('cornet', 0.7, 'c5/1 e5/1 g5/2 f#5/1 a5/1 f#5/2 | g5/6 -/2');
const victoryChart = 'G | C Cm | G D7 | G';
const victoryCall = tune(
  'cornet',
  0.7,
  'd4/1 b4/2 a4/1 b4/2 d5/2 | e5/2 g5/2 eb5/2 g5/2 | d5/1 g5/1 b5/2 a5/1 f#5/1 d5/2 | g5/6 -/2',
);
const defeatChart = 'Cm | G D7 | G';
const defeatCall = tune(
  'clarinet',
  0.7,
  'eb5/2 d5/1 c5/1 g4/4 | b4/2 a4/1 g4/1 f#4/3 -/1 | g4/3 d4/1 g3/4',
);

export const STINGERS: Record<StingerName, Stinger> = {
  // Half a bar at 120 is one second, the length of the countdown, so the wave begins on the beat.
  wave: stinger(120, 'G', 4, [
    waveCall,
    below(waveCall, 'G', 'cornet', 0.75),
    tune('tuba', 0.8, 'd2/2 d2/1 d2/1 -/4'),
    tune('snare', 0.24, 'c4/.5 c4/.5 c4/.5 c4/.5 -/6'),
    tune('snare', 0.44, '-/2 c4/.5 c4/.5 c4/.5 c4/.5 -/4'),
  ]),
  cleared: stinger(138, clearedChart, 16, [
    clearedCall,
    below(clearedCall, clearedChart, 'cornet', 0.8),
    tune('tuba', 0.85, 'c2/2 c2/2 d2/2 d2/2 | g2/5 -/3'),
    tune('glockenspiel', 0.42, '-/8 | g5/1 b5/1 d6/1 g6/3 -/2'),
    tune('snare', 0.4, 'c4/1 c4/1 c4/2 c4/1 c4/1 c4/.5 c4/.5 c4/1 | c4/8'),
    tune('drum', 0.7, 'c4/4 c4/4 | c4/8'),
    tune('cymbal', 0.4, '-/8 | c4/8'),
  ]),
  victory: stinger(138, victoryChart, 32, [
    victoryCall,
    below(victoryCall, victoryChart, 'cornet', 0.8),
    tune('accordion', 0.4, 'g4/4 d4/4 | c5/4 c5/4 | b4/4 c5/4 | b4/6 -/2'),
    tune(
      'tuba',
      0.85,
      'g2/2 d2/2 g2/2 b2/2 | c2/2 g2/2 c2/2 g2/2 | d2/2 g2/2 d2/2 f#2/2 | g2/2 d2/2 g2/2 -/2',
    ),
    tune('glockenspiel', 0.42, '-/8 | -/8 | -/8 | g5/1 b5/1 d6/1 g6/1 b6/2 -/2'),
    tune(
      'snare',
      0.4,
      'c4/2 c4/1 c4/1 c4/2 c4/2 | c4/2 c4/1 c4/1 c4/2 c4/2 | c4/1 c4/1 c4/1 c4/1 c4/.5 c4/.5 c4/.5 c4/.5 c4/.5 c4/.5 c4/.5 c4/.5 | c4/8',
    ),
    tune('drum', 0.7, 'c4/4 c4/4 | c4/4 c4/4 | c4/4 c4/4 | c4/4 c4/4'),
    tune('cymbal', 0.42, 'c4/8 | -/8 | -/8 | c4/8'),
  ]),
  defeat: stinger(92, defeatChart, 24, [
    defeatCall,
    tune('accordion', 0.36, 'c4/4 eb4/4 | d4/4 c4/3 -/1 | b3/6 -/2'),
    tune('tuba', 0.8, 'c2/3 -/1 g2/3 -/1 | g2/3 -/1 d2/3 -/1 | g2/2 d2/2 g2/2 -/2'),
    tune('brush', 0.4, '-/2 c4/2 -/2 c4/2 | -/2 c4/2 -/2 c4/2 | -/2 c4/2 -/4'),
  ]),
};

/** Straight eighths to the time a shuffling player would strike them. */
export function swung(at: number, swing: number) {
  const beatStart = Math.floor(at / 2 + 1e-9) * 2,
    inside = at - beatStart;
  return beatStart + (inside < 1 ? inside * 2 * swing : 2 * swing + (inside - 1) * (2 - 2 * swing));
}

export function plays(part: Part, intensity: number, rush: boolean, pass: number) {
  if (part.rush) return rush;
  return (
    intensity >= part.from &&
    intensity < part.to &&
    (!part.pass || pass % part.pass[1] === part.pass[0])
  );
}
