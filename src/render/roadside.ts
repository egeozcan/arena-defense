import { bale, LOW } from './dressing';
import type { PropKit } from './prop-kit';

// Things that people left standing about: parked cars, goods under tarpaulins, heaps, flowers.

const INK = '#2b3942',
  CHROME = '#c3cccb',
  GLASS = '#31515f',
  GLEAM = '#8fbccb',
  CREAM = '#efe4c8';

function wheels(k: PropKit, long: number, wide: number, r: number) {
  for (const x of [-long / 2, long / 2])
    for (const z of [-1, 1]) {
      k.tube(x, r, (z * wide) / 2, r, r, 0.3, {
        color: INK,
        rx: Math.PI / 2,
        sides: 18,
        made: 'plain',
      });
      k.tube(x, r, z * (wide / 2 + 0.14), r * 0.56, r * 0.5, 0.06, {
        color: CHROME,
        rx: (z * Math.PI) / 2,
        sides: 14,
        made: 'plain',
      });
    }
}
/** Bonnet, cab and windows of a car whose nose points along +x. */
function cab(k: PropKit, x: number, wide: number, h: number, paint: string, roof = paint) {
  const body = { color: paint, made: 'metal' as const };
  k.box(x, h * 0.5 + 0.3, 0, 1.5, h * 0.5, wide, { ...body, bevel: 0.1 });
  k.group(x - 0.12, 0, 0, 0, () => {
    k.prism(
      [
        [-0.68, h * 0.7],
        [0.76, h * 0.7],
        [0.36, h * 1.26],
        [-0.62, h * 1.26],
      ],
      -wide * 0.42,
      wide * 0.42,
      { color: GLASS, made: 'plain' },
    );
    k.box(-0.14, h * 1.3, 0, 1.16, 0.12, wide * 0.9, { color: roof, made: 'plain', bevel: 0.05 });
    for (const z of [-1, 1]) {
      k.beam([0.76, h * 0.7, z * wide * 0.43], [0.36, h * 1.26, z * wide * 0.43], 0.08, body);
      for (const u of [-0.64, -0.02])
        k.box(u, h * 0.98, z * wide * 0.43, 0.09, h * 0.58, 0.07, body);
      k.prism(
        [
          [-0.5, h * 0.76],
          [-0.32, h * 0.76],
          [-0.14, h * 1.18],
          [-0.32, h * 1.18],
        ],
        z * wide * 0.425 - 0.01,
        z * wide * 0.425 + 0.01,
        { color: GLEAM, made: 'plain' },
      );
    }
  });
}
function nose(k: PropKit, x: number, wide: number, h: number, paint: string) {
  k.box(x, h * 0.5 + 0.24, 0, 1.3, h * 0.44, wide * 0.94, {
    color: paint,
    made: 'metal',
    bevel: 0.12,
  });
  k.box(x + 0.68, h * 0.46 + 0.2, 0, 0.08, h * 0.26, wide * 0.6, { color: INK, made: 'plain' });
  k.box(x + 0.72, 0.42, 0, 0.16, 0.2, wide * 1.02, { color: CHROME, made: 'plain', bevel: 0.05 });
  for (const z of [-1, 1])
    k.tube(x + 0.68, h * 0.5 + 0.28, z * wide * 0.38, 0.13, 0.13, 0.08, {
      color: '#fff0be',
      rz: Math.PI / 2,
      sides: 14,
      made: 'plain',
    });
}
/** An old pickup with whatever `load` puts in its bed. */
export function pickup(
  k: PropKit,
  x: number,
  z: number,
  turn: number,
  paint: string,
  load?: () => void,
) {
  k.group(x, LOW, z, turn, () => {
    nose(k, 1.75, 1.7, 1.15, paint);
    cab(k, 0.5, 1.7, 1.15, paint, CREAM);
    k.box(0, 0.44, 0, 4.6, 0.22, 1.5, { color: INK, made: 'plain' });
    k.box(-1.3, 0.62, 0, 2.2, 0.14, 1.7, { color: '#8c6a48', made: 'wood' });
    for (const s of [-0.84, 0.84])
      k.box(-1.3, 0.86, s, 2.2, 0.5, 0.1, { color: paint, made: 'metal', bevel: 0.03 });
    k.box(-2.4, 0.86, 0, 0.1, 0.5, 1.7, { color: paint, made: 'metal', bevel: 0.03 });
    for (const [u, s] of [
      [1.7, 1],
      [-1.35, 1],
      [1.7, -1],
      [-1.35, -1],
    ])
      k.box(u, 0.78, s * 0.86, 1.05, 0.16, 0.2, { color: paint, made: 'metal', bevel: 0.06 });
    wheels(k, 3.05, 1.62, 0.4);
    k.group(-1.3, 0.7, 0, 0, () => load?.());
  });
}
/** A delivery van with a stripe down its side. */
export function van(k: PropKit, x: number, z: number, turn: number, paint: string, stripe: string) {
  k.group(x, LOW, z, turn, () => {
    nose(k, 1.7, 1.8, 1.2, paint);
    cab(k, 0.7, 1.8, 1.25, paint);
    k.box(-1.25, 1.24, 0, 2.7, 1.74, 1.86, { color: paint, made: 'metal', bevel: 0.12 });
    k.box(-1.25, 1, 0, 2.6, 0.26, 1.9, { color: stripe, made: 'plain' });
    for (const s of [-1, 1]) {
      k.tube(-1.5, 1.52, s * 0.95, 0.34, 0.34, 0.03, {
        color: stripe,
        rx: Math.PI / 2,
        sides: 20,
        made: 'plain',
      });
      k.box(-1.5, 1.52, s * 0.97, 0.36, 0.1, 0.02, { color: CREAM, made: 'plain' });
      k.box(-1.5, 1.52, s * 0.97, 0.1, 0.36, 0.02, { color: CREAM, made: 'plain' });
    }
    k.box(-1.25, 2.18, 0, 1.8, 0.1, 0.9, { color: CHROME, made: 'plain', bevel: 0.03 });
    k.box(0, 0.42, 0, 4.7, 0.24, 1.6, { color: INK, made: 'plain' });
    wheels(k, 3.1, 1.74, 0.42);
  });
}
/** A flat lorry that waits by the kerb. */
export function lorry(
  k: PropKit,
  x: number,
  z: number,
  turn: number,
  paint: string,
  load?: () => void,
) {
  k.group(x, LOW, z, turn, () => {
    k.box(2.6, 1.15, 0, 1.5, 1.5, 2, { color: paint, made: 'metal', bevel: 0.14 });
    k.box(2.55, 2.06, 0, 1.3, 0.5, 1.86, { color: CREAM, made: 'plain', bevel: 0.12 });
    k.box(3.34, 1.5, 0, 0.06, 0.62, 1.64, { color: GLASS, made: 'plain' });
    k.box(3.38, 0.78, 0, 0.08, 0.4, 1.3, { color: INK, made: 'plain' });
    k.box(3.4, 0.46, 0, 0.18, 0.24, 2.06, { color: CHROME, made: 'plain', bevel: 0.05 });
    for (const s of [-1, 1]) {
      k.box(2.7, 1.5, s, 0.8, 0.56, 0.04, { color: GLASS, made: 'plain' });
      k.box(3.38, 0.8, s * 0.8, 0.08, 0.22, 0.24, { color: '#fff0be', made: 'plain' });
    }
    k.box(-0.8, 0.66, 0, 5.4, 0.24, 1, { color: INK, made: 'plain' });
    k.box(-0.9, 0.88, 0, 5.3, 0.16, 2.1, { color: '#9b7650', made: 'wood' });
    k.box(1.66, 1.42, 0, 0.12, 1, 2, { color: paint, made: 'metal' });
    for (let i = 0; i < 6; i++)
      for (const s of [-1.04, 1.04])
        k.box(-3.3 + i * 0.95, 0.86, s, 0.12, 0.3, 0.08, { color: CHROME, made: 'plain' });
    for (const u of [2.5, -1.5, -2.6])
      for (const s of [-1, 1]) {
        k.tube(u, 0.48, s * 0.86, 0.48, 0.48, 0.36, {
          color: INK,
          rx: Math.PI / 2,
          sides: 18,
          made: 'plain',
        });
        k.tube(u, 0.48, s * 1.05, 0.26, 0.2, 0.06, {
          color: CHROME,
          rx: (s * Math.PI) / 2,
          sides: 12,
          made: 'plain',
        });
      }
    k.group(-0.9, 0.96, 0, 0, () => load?.());
  });
}

/** Rolled straw, lying on its round side, with the winding of its ends. */
export function rollBale(
  k: PropKit,
  x: number,
  y: number,
  z: number,
  r: number,
  long: number,
  turn: number,
) {
  k.group(x, y + r, z, turn, () => {
    k.tube(0, 0, 0, r, r, long, {
      color: '#dcae4c',
      rz: Math.PI / 2,
      sides: 24,
      vary: 0.12,
      made: 'straw',
    });
    for (const s of [-0.27, 0, 0.27])
      k.ring(s * long, 0, 0, r + 0.004, 0.016, { color: CREAM, ry: Math.PI / 2, made: 'plain' });
    for (const s of [-1, 1])
      for (const [t, color] of [
        [0.84, '#b98a34'],
        [0.6, '#dcae4c'],
        [0.34, '#ab7d2c'],
      ] as const)
        k.tube(s * (long / 2 + 0.02 * (1 - t)), 0, 0, r * t, r * t, 0.04, {
          color,
          rz: Math.PI / 2,
          sides: 20,
          made: 'straw',
        });
  });
}

/** A sheet thrown over a stack and tied down, its hem in folds. Fills `w` by `d` up to `h`. */
export function tarpaulin(
  k: PropKit,
  h: number,
  w: number,
  d: number,
  drop: number,
  color: string,
) {
  k.cushion(0, h - 0.04, 0, w + 0.08, 0.22, d + 0.08, {
    color,
    made: 'plain',
    round: 0.09,
    lump: 0.05,
    ties: [-0.24, 0.24],
    tuck: 0.05,
  });
  for (const [turn, long, out] of [
    [0, w, d / 2],
    [Math.PI, w, d / 2],
    [Math.PI / 2, d, w / 2],
    [-Math.PI / 2, d, w / 2],
  ])
    k.group(0, 0, 0, turn, () => {
      const folds = Math.round(long / 0.3);
      for (let i = 0; i < folds; i++) {
        const hang = drop * (0.75 + k.random() * 0.35);
        k.box(
          -long / 2 + ((i + 0.5) * long) / folds,
          h - 0.06 - hang / 2,
          out + 0.03 + (i % 2) * 0.03,
          long / folds + 0.03,
          hang,
          0.05,
          {
            color,
            vary: 0.16,
            made: 'plain',
            bevel: 0.02,
            rx: -0.05,
          },
        );
      }
    });
  for (const s of [-0.24, 0.24]) {
    k.box(s * w, h + 0.06, 0, 0.05, 0.05, d + 0.16, { color: CREAM, made: 'plain' });
    for (const e of [-1, 1])
      k.box(s * w, h - drop * 0.6, e * (d / 2 + 0.1), 0.045, drop * 1.3, 0.045, {
        color: CREAM,
        made: 'plain',
      });
  }
}

/** A hen that found the highest place in the yard. */
export function hen(k: PropKit, x: number, y: number, z: number, turn: number, color = '#f3ead6') {
  k.group(x, y, z, turn, () => {
    const part = { color, made: 'plain' as const, detail: 2 };
    k.ball(0, 0.24, 0, 0.2, { ...part, flat: 0.86 });
    k.ball(-0.17, 0.33, 0, 0.12, { ...part, vary: 0.1 });
    k.ball(0.15, 0.4, 0, 0.1, part);
    k.ball(0.2, 0.55, 0, 0.085, part);
    k.box(0.2, 0.66, 0, 0.1, 0.07, 0.03, { color: '#d63f2c', made: 'plain' });
    k.box(0.3, 0.54, 0, 0.09, 0.04, 0.04, { color: '#f0a92c', made: 'plain' });
    for (const s of [-1, 1]) {
      k.ball(-0.02, 0.26, s * 0.16, 0.11, { ...part, vary: 0.2, flat: 0.8 });
      k.box(0.02, 0.05, s * 0.06, 0.03, 0.12, 0.03, { color: '#f0a92c', made: 'plain' });
    }
  });
}

const PETALS = ['#fff3dd', '#ffd84d', '#f28bb0', '#ef5b4c', '#a78bea'];
/** A drift of wild flowers, mostly of one colour. */
export function flowers(k: PropKit, x: number, z: number, r: number, count: number, tone: number) {
  for (let i = 0; i < count; i++) {
    const a = k.random() * 6.28,
      out = Math.sqrt(k.random()) * r,
      h = 0.16 + k.random() * 0.2,
      s = 0.075 + k.random() * 0.06;
    const color = PETALS[(k.random() < 0.8 ? tone : Math.floor(k.random() * 5)) % 5];
    const [px, pz] = [x + Math.cos(a) * out, z + Math.sin(a) * out * 0.7];
    k.tube(px, LOW + h, pz, s, s * 0.5, 0.05, { color, sides: 5, made: 'plain', ry: a });
    k.tube(px, LOW + h + 0.03, pz, s * 0.4, s * 0.4, 0.04, {
      color: tone === 1 ? '#a8641e' : '#f0b530',
      sides: 5,
      made: 'plain',
    });
  }
}

/** Tipped sand or gravel with a shovel in it, and what rolled down lying round its foot. */
export function heap(k: PropKit, x: number, z: number, s: number, color: string, stones = false) {
  k.mound(x, LOW, z, 2.3 * s, 1.75 * s, { color, made: 'stone', lump: stones ? 0.2 : 0.1 });
  k.mound(x + 1.7 * s, LOW, z + 0.8 * s, 1.4 * s, 0.85 * s, { color, made: 'stone', vary: 0.12 });
  for (let i = 0; i < 16; i++) {
    const a = k.random() * 6.28,
      out = (1.7 + k.random() * 1.1) * s;
    k.ball(
      x + Math.cos(a) * out,
      LOW + 0.05,
      z + Math.sin(a) * out,
      (0.07 + k.random() * 0.13) * (stones ? 1.6 : 1),
      {
        color,
        vary: 0.3,
        flat: 0.7,
        made: 'stone',
      },
    );
  }
  k.group(
    x - 0.5 * s,
    LOW + 1.1 * s,
    z + 0.7 * s,
    0.6,
    () => {
      k.box(0, 0.6, 0, 0.07, 1.3, 0.07, { color: '#b98a55', made: 'wood' });
      k.box(0, 1.26, 0, 0.3, 0.07, 0.07, { color: '#b98a55', made: 'wood' });
      k.box(0, -0.1, 0.02, 0.34, 0.36, 0.05, { color: '#7d8a92', made: 'metal', bevel: 0.02 });
    },
    0.35,
    0.2,
  );
}

export function baleLoad(k: PropKit) {
  bale(k, -0.5, 0, 0, 0.9, 0.62, 1.4);
  bale(k, 0.5, 0, 0, 0.9, 0.62, 1.4);
  bale(k, 0, 0.6, 0, 1, 0.6, 1.3, 0.1);
}
