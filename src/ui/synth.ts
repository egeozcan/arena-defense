// Sound as arithmetic: every function here returns samples and touches no audio node, so an
// instrument is worked out once, kept in a buffer and costs nothing to play again.

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** The same noise every time, so that a sound measured once stays as measured. */
export function random(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

type FilterKind = 'low' | 'high' | 'band';
/** Second-order filter, in place. A looped sound runs through twice so that its ends meet. */
export function filter(
  x: Float32Array,
  sr: number,
  kind: FilterKind,
  at: number,
  q = 0.7,
  loop = false,
) {
  const w = (2 * Math.PI * Math.min(at, sr * 0.45)) / sr,
    cos = Math.cos(w),
    alpha = Math.sin(w) / (2 * q),
    a0 = 1 + alpha;
  const [b0, b1, b2] =
    kind === 'low'
      ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
      : kind === 'high'
        ? [(1 + cos) / 2, -1 - cos, (1 + cos) / 2]
        : [alpha, 0, -alpha];
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  const source = loop ? x.slice() : x;
  for (let pass = loop ? 0 : 1; pass < 2; pass++)
    for (let i = 0; i < x.length; i++) {
      const v = source[i];
      const y = (b0 * v + b1 * x1 + b2 * x2 + 2 * cos * y1 - (1 - alpha) * y2) / a0;
      x2 = x1;
      x1 = v;
      y2 = y1;
      y1 = y;
      x[i] = y;
    }
  return x;
}

export function noise(length: number, seed: number) {
  const next = random(seed),
    out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = next() * 2 - 1;
  return out;
}

/** Adds `from` into `to`, starting at a time in seconds. */
export function mix(to: Float32Array, from: Float32Array, sr: number, at = 0, level = 1) {
  const start = Math.round(at * sr);
  for (let i = Math.max(0, -start); i < from.length && start + i < to.length; i++)
    to[start + i] += from[i] * level;
  return to;
}

/** Scales to a peak, without offset, and closes both ends at zero. */
export function finish(x: Float32Array, sr: number, peak: number, fadeOut = 0.02, fadeIn = 0.0008) {
  let mean = 0;
  for (const v of x) mean += v / x.length;
  const rise = Math.max(1, Math.round(fadeIn * sr)),
    fall = Math.max(1, Math.round(fadeOut * sr));
  let top = 1e-9;
  for (let i = 0; i < x.length; i++) {
    x[i] = (x[i] - mean) * Math.min(1, i / rise, (x.length - 1 - i) / fall);
    top = Math.max(top, Math.abs(x[i]));
  }
  for (let i = 0; i < x.length; i++) x[i] *= peak / top;
  return x;
}

/** Karplus-Strong: a burst of noise runs round a delay line as long as one period of the note. */
export function pluck(
  sr: number,
  freq: number,
  seconds: number,
  { ring, bright, attack, pick }: { ring: number; bright: number; attack: number; pick: number },
) {
  const out = new Float32Array(Math.round(sr * seconds));
  const period = sr / freq,
    w = (2 * Math.PI * freq) / sr;
  const damp = 1 - bright;
  const lag = Math.atan2(damp * Math.sin(w), 1 - damp * Math.cos(w)) / w;
  const whole = Math.floor(period - lag - 0.3),
    rest = period - lag - whole,
    allpass = (1 - rest) / (1 + rest);
  const burst = filter(noise(Math.ceil(period), Math.round(freq * 7)), sr, 'low', attack, 0.6);
  const comb = Math.round(period * pick);
  const gain = 0.001 ** (period / (sr * ring));
  let low = 0,
    lastIn = 0,
    lastOut = 0;
  for (let i = 0; i < out.length; i++) {
    const back = i >= whole ? out[i - whole] : 0;
    low += bright * (back - low);
    lastOut = allpass * (low - lastOut) + lastIn;
    lastIn = low;
    out[i] =
      (i < burst.length ? burst[i] : 0) -
      (i >= comb && i - comb < burst.length ? burst[i - comb] * 0.8 : 0) +
      lastOut * gain;
  }
  return out;
}

const SINE = 4096;
const sine = Float32Array.from({ length: SINE }, (_, i) => Math.sin((2 * Math.PI * i) / SINE));

interface Wind {
  /** Level of each harmonic, the fundamental first. */
  partials: number[];
  /** Seconds to full tone. */
  attack: number;
  /** How much duller the tone is at its start and end. */
  dull: number;
  /** Players in cents off the note. */
  voices?: number[];
  vibrato?: number;
  breath?: number;
  /** Seconds the note takes to fall by half, for an instrument that is struck or puffed. */
  decay?: number;
  /** Cents the note starts below its pitch. */
  scoop?: number;
}
/** A blown or bowed tone, harmonic by harmonic, whose upper harmonics arrive after the lower. */
export function wind(sr: number, freq: number, seconds: number, spec: Wind) {
  const { partials, attack, dull, voices = [0], vibrato = 0, breath = 0, decay, scoop = 0 } = spec;
  const out = new Float32Array(Math.round(sr * seconds));
  const count = partials.filter((_, k) => freq * (k + 1) < 7500).length;
  const level = new Float32Array(count);
  const next = random(Math.round(freq * 13));
  voices.forEach((cents, voice) => {
    let phase = next();
    for (let i = 0; i < out.length; i++) {
      const t = i / sr;
      if (i % 64 === 0) {
        const open = 1 - Math.exp(-t / attack);
        for (let k = 0; k < count; k++)
          level[k] = (partials[k] * open * Math.exp(-k * dull * (1 - open * open))) / voices.length;
      }
      const bend =
        cents -
        scoop * Math.exp(-t / 0.03) +
        vibrato * Math.min(1, Math.max(0, (t - 0.18) / 0.3)) * Math.sin(t * 33.5 + voice * 2);
      phase += (freq * (1 + bend * 0.000578)) / sr;
      phase -= Math.floor(phase);
      let sum = 0;
      for (let k = 0; k < count; k++) sum += level[k] * sine[(phase * (k + 1) * SINE) & (SINE - 1)];
      out[i] += decay ? sum * 0.5 ** (t / decay) : sum;
    }
  });
  if (breath) {
    const air = filter(
      noise(out.length, Math.round(freq)),
      sr,
      'band',
      Math.min(2600, freq * 5),
      0.8,
    );
    for (let i = 0; i < out.length; i++)
      out[i] +=
        air[i] * breath * (0.35 + Math.exp(-i / sr / 0.05)) * (decay ? 0.5 ** (i / sr / decay) : 1);
  }
  return out;
}

/** Struck metal, wood or glass: a few decaying partials that are not in tune with each other. */
export function struck(
  sr: number,
  seconds: number,
  modes: [freq: number, level: number, ring: number][],
) {
  const out = new Float32Array(Math.round(sr * seconds));
  for (const [freq, level, ring] of modes) {
    if (freq > sr * 0.42) continue;
    const w = (2 * Math.PI * freq) / sr,
      fall = 0.001 ** (1 / (ring * sr));
    let amp = level;
    for (let i = 0; i < out.length; i++, amp *= fall) out[i] += Math.sin(w * i) * amp;
  }
  return out;
}

/** A tone that slides between two pitches while it dies away. */
export function sweep(
  sr: number,
  seconds: number,
  from: number,
  to: number,
  ring: number,
  bend = 3,
) {
  const out = new Float32Array(Math.round(sr * seconds));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    phase += (to + (from - to) * Math.exp((-t * bend) / seconds)) / sr;
    out[i] = Math.sin(2 * Math.PI * phase) * 0.001 ** (t / ring);
  }
  return out;
}

/** Filtered noise that swells for `rise` seconds and dies away over `ring`. */
export function puff(
  sr: number,
  seconds: number,
  seed: number,
  {
    at,
    q = 0.8,
    rise = 0.002,
    ring,
  }: { at: number | [number, number]; q?: number; rise?: number; ring: number },
) {
  const length = Math.round(sr * seconds);
  const [from, to] = typeof at === 'number' ? [at, at] : at;
  let out = filter(noise(length, seed), sr, 'band', from, q);
  if (from !== to) {
    const end = filter(noise(length, seed), sr, 'band', to, q);
    out = out.map((v, i) => {
      const t = i / length;
      return v * Math.sqrt(1 - t) + end[i] * Math.sqrt(t);
    });
  }
  for (let i = 0; i < length; i++) {
    const t = i / sr;
    out[i] *= Math.min(1, t / rise) * 0.001 ** (Math.max(0, t - rise) / ring);
  }
  return out;
}

/** A small workshop: a few early echoes, then a tail that loses its treble first. */
export function room(sr: number, seconds = 1.15) {
  return [1, 2].map((side) => {
    const length = Math.round(sr * seconds);
    const out = new Float32Array(length);
    const tail = noise(length, side * 977);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      low += (0.5 * (1 - t) ** 2 + 0.05) * (tail[i] - low);
      out[i] = low * Math.min(1, i / sr / 0.018) * Math.exp(-5.5 * t) * (1 - t);
    }
    for (const [ms, level] of [
      [11, 0.5],
      [17, 0.42],
      [26, 0.36],
      [37, 0.25],
      [52, 0.18],
    ])
      out[Math.round(((ms + side * 2.3) / 1000) * sr)] += level * (side === 1 ? 1 : -1) * 1.2;
    filter(out, sr, 'high', 180);
    let energy = 0;
    for (const v of out) energy += v * v;
    return out.map((v) => v / Math.sqrt(energy));
  });
}
