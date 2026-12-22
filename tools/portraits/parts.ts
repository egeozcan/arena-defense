import { ExtrudeGeometry } from 'three';
import { rounded, type Hero, type Pair, type Vec } from './kit';

/** The colours of the toy fleet, see `src/render/toy-fleet.ts`. */
export const INK = '#27304c',
  RUBBER = '#2d3348',
  STEEL = '#8c9bb3',
  PALE = '#dbe3ec',
  CREAM = '#fff1d6',
  GOLD = '#ffc53d',
  AMBER = '#ff9a1f',
  GLASS = '#2b6386',
  SHINE = '#a5e0f3',
  STRAW = '#f3c65a',
  LENS = '#ffe27a';
export const SIDES = [-1, 1];
const TURN = Math.PI * 2;

/** A chunky wheel about the x axis, with its rim on the outer `side`. */
export function wheel(h: Hero, at: Vec, r: number, width: number, hue: string, steer = 0) {
  const side = Math.sign(at[0]) || 1,
    w = width / 2;
  h.in({ at, turn: [(side * Math.PI) / 2 + steer, 0, 0] }, () => {
    h.one(() => {
      h.turned(
        [0, 0, 0],
        [
          [r * 0.6, -w],
          [r * 0.84, -w],
          [r * 0.95, -w * 0.72],
          [r * 0.97, 0],
          [r * 0.95, w * 0.72],
          [r * 0.84, w],
          [r * 0.6, w],
          [r * 0.58, w * 0.4],
        ],
        RUBBER,
        'matte',
        undefined,
        0.9,
      );
      const count = 13;
      for (let i = 0; i < count * 2; i++) {
        const half = i % 2 ? 1 : -1,
          a = ((i + 0.5) / (count * 2)) * TURN;
        h.in({ turn: [0, 0, -a] }, () =>
          h.box([0, r * 0.985, half * w * 0.5], [r * 0.24, r * 0.17, w * 1.08], '#343c56', {
            round: 0.035,
            turn: [half * 0.42, 0, 0],
            finish: 'matte',
          }),
        );
      }
    });
    h.turned(
      [0, 0, 0],
      [
        [0, w * 0.3],
        [r * 0.2, w * 0.4],
        [r * 0.36, w * 0.56],
        [r * 0.45, w * 0.72],
        [r * 0.52, w * 1.02],
        [r * 0.56, w * 1.12],
        [r * 0.62, w * 1.12],
        [r * 0.66, w * 1.0],
        [r * 0.66, w * 0.8],
      ],
      hue,
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TURN;
      h.ball([Math.sin(a) * r * 0.39, Math.cos(a) * r * 0.39, w * 0.64], r * 0.065, INK);
    }
    h.turned(
      [0, 0, 0],
      [
        [0, w * 1.18],
        [r * 0.13, w * 1.16],
        [r * 0.22, w * 0.98],
        [r * 0.24, w * 0.6],
      ],
      CREAM,
      'paint',
      undefined,
      0.9,
    );
  });
}

/** A pair of crawler tracks, link by link. */
export function tracks(h: Hero, hue: string, half = 1.0, r = 0.47, width = 0.66, x = 0.9) {
  const straight = half * 2,
    round = Math.PI * r,
    length = straight * 2 + round * 2,
    count = Math.round(length / 0.25);
  const along = (s: number): [number, number, number] => {
    if (s < straight) return [r * 2, -half + s, 0];
    if ((s -= straight) < round)
      return [r + Math.cos(s / r) * r, half + Math.sin(s / r) * r, s / r];
    if ((s -= round) < straight) return [0, half - s, Math.PI];
    const a = Math.PI + (s - straight) / r;
    return [r + Math.cos(a) * r, -half + Math.sin(a) * r, a];
  };
  for (const side of SIDES) {
    h.one(() => {
      const loop: Pair[] = [];
      for (let i = 0; i < 48; i++) {
        const [y, z, a] = along((i / 48) * length);
        loop.push([z - Math.sin(a) * 0.08, y - Math.cos(a) * 0.08]);
      }
      h.plate(side * x, width * 0.86, loop, '#20263e', { round: 0, bevel: 0.03, finish: 'matte' });
      for (let i = 0; i < count; i++) {
        const [y, z, a] = along(((i + 0.5) / count) * length);
        h.in({ at: [side * x, y, z], turn: [0, a, 0] }, () => {
          h.box([0, -0.03, 0], [width, 0.12, 0.215], RUBBER, { round: 0.03, finish: 'matte' });
          h.box([0, 0.045, 0], [width * 0.98, 0.09, 0.09], '#414a6b', {
            round: 0.03,
            finish: 'matte',
          });
        });
      }
    });
    const face = side * (x + width * 0.43);
    const out = (d: number) => face + side * d;
    h.box([out(0.02), r, 0], [0.1, r * 0.62, straight * 0.94], STEEL, { round: 0.045 });
    for (const z of [-half, half]) {
      h.rod([out(-0.1), r, z], [out(0.09), r, z], r * 0.66, PALE);
      h.rod([out(0), r, z], [out(0.14), r, z], r * 0.36, hue);
      h.rod([out(0), r, z], [out(0.18), r, z], r * 0.15, CREAM);
    }
    for (const z of [-0.36, 0.36]) {
      h.rod([out(0), r, z * half], [out(0.11), r, z * half], r * 0.3, PALE);
      h.rod([out(0), r, z * half], [out(0.15), r, z * half], r * 0.13, INK);
    }
  }
  h.box([0, r + 0.12, 0], [x * 1.5, 0.42, straight * 0.95], INK);
}

/** A round lamp that looks along z. */
export function lamp(h: Hero, at: Vec, r: number, turn?: Vec) {
  h.in({ at, turn }, () => {
    h.rod([0, 0, -r * 0.8], [0, 0, r * 0.25], r * 1.28, INK);
    h.turned(
      [0, 0, 0],
      [
        [0, r * 0.52],
        [r * 0.55, r * 0.46],
        [r * 0.9, r * 0.28],
        [r, 0],
      ],
      LENS,
      'glow',
      undefined,
      1.5,
    );
  });
}

export function beacon(h: Hero, at: Vec, size = 1) {
  h.in({ at, scale: size }, () => {
    h.rod([0, 0, 0], [0, 0.1, 0], 0.23, INK);
    h.one(() => {
      h.rod([0, 0.08, 0], [0, 0.25, 0], 0.17, AMBER, 'glow');
      h.ball([0, 0.24, 0], 0.17, AMBER, 'glow', [1, 0.75, 1]);
    });
  });
}

/** Louvres in a dark frame on a face that looks along z. */
export function grille(h: Hero, at: Vec, [w, t]: Pair, bars: number, turn?: Vec, hue = STEEL) {
  h.in({ at, turn }, () => {
    h.box([0, 0, 0], [w, t, 0.1], INK, { round: 0.045 });
    h.one(() => {
      const step = (t - 0.12) / bars;
      for (let i = 0; i < bars; i++)
        h.box([0, (i - (bars - 1) / 2) * step, 0.045], [w - 0.16, step * 0.5, 0.07], hue, {
          round: 0.025,
          turn: [0, 0.35, 0],
        });
    });
  });
}

/** Slanted ink bars on a strip that looks along z. */
export function hazard(h: Hero, at: Vec, [w, t]: Pair, turn?: Vec, hue = GOLD, bar = t * 0.75) {
  h.in({ at, turn }, () =>
    h.one(() => {
      h.box([0, 0, 0], [w, t, 0.05], hue, { round: 0.02 });
      if (h.plain) return;
      const count = Math.max(2, Math.floor((w - t * 0.6) / (bar * 2)));
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * bar * 2,
          s = t * 0.42,
          b = bar / 2;
        const shape = rounded(
          [
            [x - b - s * 0.6, -s],
            [x + b - s * 0.6, -s],
            [x + b + s * 0.6, s],
            [x - b + s * 0.6, s],
          ],
          0.01,
        );
        h.add(new ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: false }), INK, 'matte', {
          at: [0, 0, 0.024],
        });
      }
    }),
  );
}

/** Streaks of sky on a pane that looks along z. */
function streaks(h: Hero, w: number, t: number, flip = 1) {
  for (const [at, wide] of [
    [-0.2, 0.2],
    [0.07, 0.08],
  ]) {
    const [x, b, s, y] = [at * w * flip, (wide * w) / 2, 0.16 * w * flip, t * 0.41];
    const corners: Pair[] = [
      [x - b - s, -y],
      [x + b - s, -y],
      [x + b + s, y],
      [x - b + s, y],
    ];
    h.add(
      new ExtrudeGeometry(rounded(corners, 0.03), { depth: 0.004, bevelEnabled: false }),
      SHINE,
      'glow',
    );
  }
}

export interface CabPlan {
  width?: number;
  pane?: number;
  deep?: number;
  sill?: number;
  mirror?: boolean;
}

/** The cab all eight share: painted posts, big dark panes and the cream roof. */
export function cab(
  h: Hero,
  at: Vec,
  hue: string,
  { width: w = 1.36, pane: t = 0.86, deep: d = 1.2, sill = 0.36, mirror = true }: CabPlan = {},
) {
  h.in({ at }, () => {
    const mid = sill + t / 2,
      top = sill + t;
    h.box([0, sill / 2, 0], [w + 0.04, sill, d + 0.04], hue, { round: 0.1 });
    h.one(() => {
      h.box([0, mid, 0], [w - 0.13, t + 0.1, d - 0.13], GLASS, { round: 0.05, finish: 'glass' });
      if (h.plain) return;
      h.in({ at: [0, mid, d / 2 - 0.06] }, () => streaks(h, w - 0.3, t));
      for (const side of SIDES)
        h.in({ at: [side * (w / 2 - 0.06), mid, 0], turn: [(side * Math.PI) / 2, 0, 0] }, () =>
          streaks(h, d - 0.3, t),
        );
    });
    h.one(() => {
      for (const side of SIDES)
        for (const z of [-1, 1])
          h.box([side * (w / 2 - 0.075), mid, z * (d / 2 - 0.075)], [0.17, t + 0.12, 0.17], hue, {
            round: 0.06,
          });
      h.box([0, top - 0.02, 0], [w, 0.14, d], hue, { round: 0.05 });
    });
    h.box([0, top + 0.15, 0], [w + 0.34, 0.27, d + 0.36], CREAM, { round: 0.125 });
    h.box([0, top + 0.29, -0.02], [w - 0.16, 0.13, d - 0.2], CREAM, { round: 0.06 });
    beacon(h, [w * 0.1, top + 0.34, -d * 0.1], 1.2);
    if (h.plain) return;
    for (const side of SIDES) lamp(h, [side * w * 0.33, top + 0.14, d / 2 + 0.18], 0.095);
    // Wiper and door handle.
    h.rod(
      [w * 0.05, sill + 0.04, d / 2 + 0.0],
      [w * 0.3, sill + t * 0.5, d / 2 + 0.01],
      0.022,
      INK,
    );
    h.box([w / 2 + 0.04, sill - 0.08, d * 0.24], [0.07, 0.08, 0.24], CREAM, { round: 0.03 });
    if (mirror)
      for (const side of SIDES) {
        h.pipe(
          [
            [side * (w / 2), sill + t * 0.35, d / 2 - 0.02],
            [side * (w / 2 + 0.26), sill + t * 0.45, d / 2 + 0.1],
          ],
          0.035,
          INK,
        );
        h.box([side * (w / 2 + 0.27), sill + t * 0.55, d / 2 + 0.1], [0.2, 0.36, 0.1], INK, {
          round: 0.045,
        });
      }
  });
}

/** A bright stack with a dark collar. */
export function stack(h: Hero, at: Vec, tall: number, r = 0.1) {
  h.in({ at }, () => {
    h.rod([0, 0, 0], [0, tall * 0.62, 0], r * 1.35, INK);
    h.rod([0, tall * 0.5, 0], [0, tall, 0], r, PALE, 'metal');
    h.rod([0, tall - 0.02, 0], [0, tall + 0.03, 0], r * 1.12, INK);
  });
}

/** A ram: a painted sleeve and a bright piston. */
export function ram(h: Hero, from: Vec, to: Vec, r: number, sleeve = 0.5, hue = INK) {
  const at = (s: number): Vec => [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * s) as Vec;
  h.rod(from, at(sleeve), r, hue);
  h.rod(at(sleeve - 0.05), at(sleeve + 0.03), r * 1.18, GOLD);
  h.rod(at(sleeve), to, r * 0.62, PALE, 'metal');
}
