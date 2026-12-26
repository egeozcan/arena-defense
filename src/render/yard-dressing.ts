import type { PropKit } from './prop-kit';
import { risingTower } from './buildings';
import { gateSpan } from './floor-paint';
import {
  along,
  bush,
  LOW,
  pine,
  rock,
  tree,
  type Builder,
  type Dress,
  type Dressing,
} from './dressing';
import { SITE_SIDE } from './trackside';
import { flowers, heap, lorry, pickup, van } from './roadside';

const STEEL = '#5d6b74',
  PALE = '#8f9ca2',
  INK = '#343c43',
  AMBER = '#f0a92c',
  CONCRETE = '#b5ab98';

/** A strip of warning tape: slanted bars on the face of a beam, both ways round. */
function tape(k: PropKit, x: number, y: number, z: number, w: number, h: number, depth: number) {
  k.box(x, y, z, w, h, depth, { color: AMBER, bevel: 0.03 });
  const count = Math.max(1, Math.round(w / 0.9));
  for (let i = 0; i < count; i++)
    for (const s of [-1, 1]) {
      const u = x - w / 2 + ((i + 0.5) * w) / count,
        half = h * 0.5;
      const bar: [number, number][] = [
        [u - 0.22 - half * 0.5, y - half],
        [u + 0.22 - half * 0.5, y - half],
        [u + 0.22 + half * 0.5, y + half],
        [u - 0.22 + half * 0.5, y + half],
      ];
      const face = z + (s * depth) / 2;
      k.prism(bar, face - 0.012, face + 0.012, { color: INK });
    }
}
/** A post in rings of yellow and black. */
function striped(k: PropKit, x: number, z: number, h: number, thick: number) {
  const rings = Math.round(h / 0.52);
  for (let i = 0; i < rings; i++)
    k.box(x, ((i + 0.5) * h) / rings, z, thick, h / rings, thick, {
      color: i % 2 ? INK : AMBER,
      bevel: 0.05,
    });
}
function cone(k: PropKit, x: number, y: number, z: number, s = 1) {
  k.box(x, y + 0.04 * s, z, 0.56 * s, 0.08 * s, 0.56 * s, { color: INK });
  k.tube(x, y + 0.42 * s, z, 0.05 * s, 0.21 * s, 0.72 * s, { color: '#d97a35', sides: 10 });
  k.tube(x, y + 0.44 * s, z, 0.105 * s, 0.155 * s, 0.17 * s, { color: '#efe8d5', sides: 10 });
}
type Livery = (k: PropKit, length: number, face: number, s: number) => void;
const MILK = '#efe4c8';
/** The shipping lines of this harbour, each with a mark that can be told from across the yard. */
const LINES: Livery[] = [
  // Slanted bars and a word.
  (k, length, face, s) => {
    k.box(-length * 0.12, 1.45, face, length * 0.5, 0.62, 0.03, { color: MILK, made: 'painted' });
    for (let i = 0; i < 3; i++)
      k.box(-length * 0.3 + i * 0.36, 1.45, face + s * 0.02, 0.2, 0.62, 0.03, {
        color: i % 2 ? MILK : INK,
        rz: -0.5,
        made: 'plain',
      });
    for (let i = 0; i < 4; i++)
      k.box(-length * 0.06 + i * 0.32, 1.45, face + s * 0.02, 0.2, i % 2 ? 0.2 : 0.34, 0.03, {
        color: INK,
        made: 'plain',
      });
  },
  // A duck in a round window.
  (k, length, face, s) => {
    const flat = { rx: Math.PI / 2, sides: 24, made: 'plain' as const },
      x = -length * 0.14;
    k.tube(x, 1.32, face, 0.82, 0.82, 0.05, { color: MILK, ...flat });
    k.tube(x, 1.32, face + s * 0.02, 0.7, 0.7, 0.05, { color: '#2c5a6e', ...flat });
    k.tube(x - 0.1, 1.14, face + s * 0.04, 0.4, 0.4, 0.05, { color: '#ffd04a', ...flat });
    k.tube(x + 0.14, 1.58, face + s * 0.045, 0.26, 0.26, 0.05, { color: '#ffd04a', ...flat });
    k.box(x + 0.44, 1.54, face + s * 0.045, 0.26, 0.12, 0.05, { color: '#f08a2c', made: 'plain' });
    k.box(x + 0.2, 1.64, face + s * 0.07, 0.07, 0.07, 0.04, { color: INK, made: 'plain' });
  },
  // Two broad bands from end to end.
  (k, length, face) => {
    k.box(0, 0.86, face, length * 0.94, 0.42, 0.03, { color: MILK, made: 'painted' });
    k.box(0, 0.46, face, length * 0.94, 0.2, 0.03, { color: '#f2b53e', made: 'painted' });
    k.box(-length * 0.34, 1.8, face, 0.9, 0.5, 0.03, { color: MILK, made: 'painted' });
  },
  // Sold twice, painted over: two doors were patched with whatever was there.
  (k, length, face, s) => {
    k.box(-length * 0.26, 1.2, face, 1.3, 1.5, 0.03, { color: '#8b8f8a', made: 'painted' });
    k.box(length * 0.08, 0.8, face, 0.9, 0.8, 0.03, { color: '#a5583a', made: 'metal' });
    for (const [x, y] of [
      [-0.3, 1.5],
      [0, 1.72],
      [0.34, 1.4],
    ])
      k.box(length * 0.1 + x, y, face + s * 0.01, 0.12, 0.5, 0.03, {
        color: MILK,
        rz: x * 0.6,
        made: 'plain',
      });
  },
];
function container(
  k: PropKit,
  x: number,
  y: number,
  z: number,
  length: number,
  color: string,
  turn = 0,
) {
  k.group(x, y, z, turn, () => {
    k.box(0, 1.25, 0, length, 2.4, 2.3, { color });
    const ribs = Math.round(length / 0.42);
    for (const s of [-1, 1])
      for (let i = 0; i < ribs; i++)
        k.box(-length / 2 + ((i + 0.5) * length) / ribs, 1.25, s * 1.17, 0.2, 2.1, 0.07, {
          color,
          vary: 0.12,
        });
    for (const u of [-1, 1])
      for (const v of [-1, 1])
        k.box((u * length) / 2, 1.25, v * 1.13, 0.16, 2.5, 0.16, { color: PALE });
    for (const v of [-1, 1])
      for (const e of [0.1, 2.45]) k.box(0, e, v * 1.15, length, 0.14, 0.13, { color: PALE });
    for (const v of [-0.55, 0.55]) {
      k.box(length / 2 + 0.03, 1.25, v, 0.06, 2.1, 0.98, { color, vary: 0.2 });
      k.box(length / 2 + 0.08, 1.25, v * 0.4, 0.05, 2.1, 0.05, { color: '#d9ddd8' });
    }
    for (let i = 0; i < length - 0.6; i += 0.6)
      k.box(-length / 2 + 0.5 + i, 2.5, 0, 0.3, 0.05, 2.1, { color, vary: 0.1 });
    const line = LINES[Math.floor(k.random() * LINES.length)];
    // The mark of the line it sails for, its number, and a plate by the doors.
    for (const s of [-1, 1]) {
      line(k, length, s * 1.23, s);
      for (let i = 0; i < 6; i++)
        k.box(length * 0.28 + i * 0.17, 2.1, s * 1.23, 0.1, 0.16, 0.03, {
          color: '#efe4c8',
          made: 'plain',
        });
      k.box(length * 0.36, 0.7, s * 1.23, 0.62, 0.42, 0.03, { color: AMBER, made: 'painted' });
    }
  });
}
function floodlight({ solid: k, glow }: Dress, x: number, z: number, h: number) {
  k.box(x, 0.05, z, 0.8, 0.5, 0.8, { color: CONCRETE, bevel: 0.08 });
  k.box(x, h / 2, z, 0.2, h, 0.2, { color: STEEL });
  k.box(x, h, z + 0.1, 1.9, 0.14, 0.14, { color: STEEL });
  for (const s of [-0.62, 0, 0.62])
    k.group(
      x + s,
      h + 0.26,
      z + 0.2,
      0,
      () => {
        k.box(0, 0, 0, 0.52, 0.42, 0.28, { color: INK, bevel: 0.05 });
        glow.group(
          x + s,
          h + 0.26,
          z + 0.2,
          0,
          () => glow.box(0, 0, 0.15, 0.42, 0.32, 0.03, { color: '#fff0c0' }),
          0.5,
        );
      },
      0.5,
    );
}

/** Wire mesh drawn as a few strands and diagonals between posts. */
function mesh(k: PropKit, from: number, to: number, h: number, rich: boolean) {
  const bays = Math.max(1, Math.round((to - from) / 3)),
    bay = (to - from) / bays;
  for (let i = 0; i <= bays; i++)
    k.box(from + i * bay, h / 2, -0.2, 0.13, h, 0.13, { color: STEEL });
  k.box((from + to) / 2, h, -0.2, to - from, 0.09, 0.09, { color: PALE });
  k.box((from + to) / 2, 0.42, -0.2, to - from, 0.06, 0.06, { color: PALE });
  if (!rich || h < 1.5) return;
  for (let i = 0; i < bays; i++)
    for (let j = 0; j < 4; j++) {
      const u = from + i * bay + (j * bay) / 4;
      k.beam([u, 0.42, -0.2], [u + bay / 4, h, -0.2], 0.022, { color: PALE });
      k.beam([u + bay / 4, 0.42, -0.2], [u, h, -0.2], 0.022, { color: PALE });
    }
}

function wall(k: PropKit, w: number, h: number) {
  k.grime = [-0.1, 0.8, 0.4];
  const bays = Math.round(w / 4);
  for (let i = 0; i < bays; i++) {
    const x = ((i + 0.5) * w) / bays;
    k.box(x, h / 2, -0.32, w / bays - 0.07, h, 0.4, { color: CONCRETE, bevel: 0.04, vary: 0.1 });
    k.box(x - w / bays / 2, h / 2, -0.2, 0.34, h + 0.1, 0.44, { color: '#a69c8a', bevel: 0.05 });
    k.box(x, 0.12, -0.12, w / bays, 0.34, 0.3, { color: '#968c7b', bevel: 0.08 });
  }
  k.grime = null;
  k.box(w / 2, h + 0.06, -0.32, w + 0.4, 0.16, 0.6, { color: '#cfc4ad', bevel: 0.04 });
}

const northTall: Builder = (d) => {
  const { solid: k, arena, rich } = d;
  const w = arena.width;
  wall(k, w, 1.9);
  for (let i = 0; i < 5; i++) tape(k, 9 + i * 11.5, 1.45, -0.1, 3.4, 0.36, 0.06);
  mesh(k, 0, w, 3, false);
  for (const x of [6, 25, 44, 60]) floodlight(d, x, -0.9, 5.2);
  container(k, 34, LOW + 2.56, -3.4, 6, '#b8432f');
  // The landmark of the yard: a house that grows a floor whenever nobody looks.
  k.group(44.6, LOW, -13.4, 0, () => risingTower(k, 10.8, 7.2, 3, '#e0813a'));
  if (!rich) return;
  // Pipes, a hose reel and notice boards against the wall.
  for (let i = 0; i < 3; i++)
    k.tube(16.5, 0.28 + i * 0.3, 0.12, 0.13, 0.13, 5.4, {
      color: ['#6d8b95', '#b98a4a', '#8a9296'][i],
      rz: Math.PI / 2,
      sides: 8,
    });
  for (const s of [14.4, 18.6]) k.box(s, 0.55, 0.12, 0.12, 1.1, 0.4, { color: INK });
  for (const [x, color] of [
    [22.4, '#e6dcc0'],
    [41.4, '#d8b04a'],
    [54.5, '#e6dcc0'],
  ] as const) {
    k.box(x, 1.25, -0.06, 1.3, 0.86, 0.08, { color: INK, bevel: 0.02 });
    k.box(x, 1.25, -0.01, 1.14, 0.7, 0.06, { color });
    k.box(x, 1.38, 0.03, 0.8, 0.1, 0.02, { color: INK });
    k.box(x - 0.1, 1.16, 0.03, 0.6, 0.07, 0.02, { color: '#8a8267' });
  }
  k.ring(47.8, 1, 0.12, 0.42, 0.14, { color: '#b8603f' });
  k.tube(47.8, 1, 0.08, 0.2, 0.2, 0.3, { color: STEEL, rx: Math.PI / 2 });
};
const northLow: Builder = ({ solid: k, arena }) => {
  wall(k, arena.width, 0.7);
};

function gate(d: Dress, length: number, tall: boolean) {
  const { solid: k, glow, rich } = d;
  const [from, to] = gateSpan(length);
  const middle = (from + to) / 2;
  mesh(k, 0.2, 6.6, tall ? 2.3 : 0.9, rich);
  mesh(k, length - 6.6, length - 0.2, tall ? 2.3 : 0.9, rich);
  // Bollards mark the open bays beside the gate.
  for (const x of [8.4, 10.6, 12.8, length - 8.4, length - 10.6, length - 12.8])
    striped(k, x, -0.3, 0.95, 0.24);
  const h = tall ? 4.6 : 2.4;
  for (const side of [-1, 1]) {
    const x = side < 0 ? from : to;
    k.grime = [-0.2, 0.9, 0.35];
    k.box(x, 0.24, -0.3, 1.15, 0.9, 1.15, { color: CONCRETE, bevel: 0.16 });
    k.grime = null;
    k.group(0, 0.6, 0, 0, () => striped(k, x, -0.3, h - 0.6, 0.5));
    k.box(x, h + 0.06, -0.3, 0.7, 0.14, 0.7, { color: STEEL, bevel: 0.04 });
    // Beacons.
    glow.tube(x, h + 0.34, -0.3, 0.13, 0.18, 0.36, { color: '#ffb648', sides: 10 });
    k.tube(x, h + 0.55, -0.3, 0.1, 0.15, 0.08, { color: STEEL, sides: 10 });
    // Barrier arm, raised.
    k.group(x + side * 0.9, 0, -0.5, 0, () => {
      k.box(0, 0.5, 0, 0.6, 1.2, 0.5, { color: '#c0593a', bevel: 0.07 });
      const arm = tall ? 4.2 : 2.6;
      k.group(
        0,
        0.95,
        0.3,
        0,
        () => {
          for (let i = 0; i < arm / 0.6; i++)
            k.box(0, 0.3 + i * 0.6, 0, 0.17, 0.6, 0.1, { color: i % 2 ? '#c0593a' : '#ece5d2' });
          k.box(0, -0.45, 0, 0.3, 0.5, 0.16, { color: INK });
        },
        0,
        side * -0.16,
      );
    });
  }
  if (!tall) return;
  // A lattice girder across, with the way in marked on a board.
  const span = to - from;
  for (const y of [4.5, 5.1])
    for (const z of [-0.45, -0.1])
      k.box(middle, y, z, span + 0.4, 0.13, 0.13, { color: '#7d8a90' });
  const webs = Math.round(span / 0.95);
  for (let i = 0; i < webs; i++) {
    const a = from + (i * span) / webs,
      b = from + ((i + 1) * span) / webs;
    for (const z of [-0.1])
      k.beam([a, i % 2 ? 5.1 : 4.5, z], [b, i % 2 ? 4.5 : 5.1, z], 0.07, { color: '#95a1a5' });
  }
  k.box(middle, 5.75, -0.1, 3.7, 1, 0.14, { color: INK, bevel: 0.05 });
  k.box(middle, 5.75, -0.03, 3.44, 0.74, 0.08, { color: AMBER, bevel: 0.03 });
  k.tube(middle, 5.8, 0.03, 0.27, 0.27, 0.05, { color: INK, rx: Math.PI / 2, sides: 16 });
  k.box(middle, 5.48, 0.03, 0.1, 0.1, 0.05, { color: INK, rz: 0.78 });
  for (const s of [-1, 1])
    for (const e of [0.65, 1.05, 1.45])
      for (const v of [-1, 1])
        k.box(middle + s * e, 5.75 + v * 0.11, 0.02, 0.12, 0.33, 0.04, {
          color: INK,
          rz: s * v * 0.8,
        });
  for (const s of [-1, 1])
    k.group(
      middle + s * 4.2,
      5.4,
      0,
      0,
      () => {
        k.box(0, 0, 0, 0.6, 0.4, 0.3, { color: INK, bevel: 0.05 });
        glow.group(
          middle + s * 4.2,
          5.4,
          0,
          0,
          () => glow.box(0, 0, 0.16, 0.48, 0.3, 0.03, { color: '#fff0c0' }),
          0.5,
        );
      },
      0.5,
    );
}

/** Concrete raft in a steel frame. */
function steelEdge({ solid: k, arena }: Dress) {
  const { width: w, depth: d } = arena;
  k.box(w / 2, -0.52, d / 2, w + 0.4, 0.94, d + 0.4, { color: '#7c827f' });
  const beam = { color: STEEL, bevel: 0.05, vary: 0.08 };
  const lay = (length: number, put: (u: number, size: number, stripe: boolean) => void) => {
    const count = Math.round(length / 4);
    for (let i = 0; i < count; i++) put(((i + 0.5) * length) / count, length / count, i % 4 === 1);
  };
  k.grime = [LOW, 0, 0.35];
  for (const [z, s] of [
    [-0.24, -1],
    [d + 0.24, 1],
  ])
    lay(w, (u, size, stripe) => {
      k.box(u, 0.02, z, size - 0.05, 0.2, 0.42, beam);
      k.box(u, -0.42, z, size - 0.05, 0.6, 0.12, { color: '#6a777e', vary: 0.1 });
      k.box(u, -0.78, z, size, 0.16, 0.44, beam);
      for (const e of [-0.33, 0, 0.33])
        k.box(u + e * size, -0.42, z + s * 0.1, 0.12, 0.6, 0.18, { color: STEEL });
      if (stripe && s > 0) tape(k, u, -0.1, z + 0.2, size - 0.3, 0.3, 0.06);
    });
  for (const [x, s] of [
    [-0.24, -1],
    [w + 0.24, 1],
  ])
    lay(d, (u, size) => {
      k.box(x, -0.02, u, 0.42, 0.14, size - 0.05, beam);
      k.box(x, -0.42, u, 0.12, 0.6, size - 0.05, { color: '#6a777e', vary: 0.1 });
      k.box(x, -0.78, u, 0.44, 0.16, size, beam);
      for (const e of [-0.33, 0, 0.33])
        k.box(x + s * 0.1, -0.42, u + e * size, 0.18, 0.6, 0.12, { color: STEEL });
    });
  k.grime = null;
  const [from, to] = gateSpan(d);
  for (const s of [-1, 1])
    k.group(
      s < 0 ? -2 : w + 2,
      -0.46,
      (from + to) / 2,
      0,
      () => {
        k.box(0, 0, 0, 3.6, 0.14, to - from - 1, { color: '#9aa09e' });
        for (let i = 0; i < 7; i++)
          k.box(-1.5 + i * 0.5, 0.08, 0, 0.09, 0.04, to - from - 1.4, { color: '#7c8587' });
        for (const e of [-1, 1])
          k.box(0, 0.08, e * ((to - from) / 2 - 0.45), 3.6, 0.12, 0.22, { color: AMBER });
      },
      0,
      s * -0.24,
    );
}

function office({ solid: k, glow }: Dress, x: number, z: number) {
  k.group(x, LOW, z, 0, () => {
    k.box(0, 1.55, 0, 7.4, 2.5, 3, { color: '#d9d4c0', bevel: 0.06 });
    k.box(0, 0.2, 0, 7.6, 0.3, 3.2, { color: STEEL });
    for (let i = 0; i < 6; i++)
      k.box(-3.2 + i * 1.28, 2.96, 0, 1.24, 0.16, 3.6, { color: '#4f7f86', vary: 0.12 });
    for (const u of [-2.3, 1.9]) {
      k.box(u, 1.75, 1.52, 1.6, 1, 0.08, { color: '#4f7f86', bevel: 0.02 });
      k.box(u, 1.75, 1.57, 1.36, 0.78, 0.04, { color: '#38505c' });
      k.box(u - 0.35, 1.9, 1.6, 0.5, 0.3, 0.02, { color: '#8fb0b8' });
    }
    k.box(-0.2, 1.4, 1.54, 0.95, 2, 0.08, { color: '#c0593a', bevel: 0.02 });
    glow.group(x, LOW, z, 0, () =>
      glow.box(-0.2, 2.6, 1.62, 0.4, 0.14, 0.14, { color: '#ffe6a8' }),
    );
    k.box(-0.2, 0.2, 2, 1.4, 0.3, 0.9, { color: PALE });
    k.box(2.4, 3.3, -0.6, 1.2, 0.6, 0.9, { color: '#b9bfbc', bevel: 0.05 });
    k.tube(2.4, 3.64, -0.6, 0.36, 0.36, 0.08, { color: INK, sides: 16, made: 'plain' });
    // A board over the door, a rail on the step, a flag, a dish and a butt for rain.
    k.box(-0.2, 3.34, 1.6, 3.2, 0.62, 0.12, { color: INK, bevel: 0.03, made: 'metal' });
    k.box(-0.2, 3.34, 1.68, 3, 0.44, 0.06, { color: AMBER, made: 'painted' });
    for (let i = 0; i < 5; i++)
      k.box(-1.2 + i * 0.5, 3.34, 1.72, 0.3, i % 2 ? 0.2 : 0.28, 0.03, {
        color: INK,
        made: 'plain',
      });
    for (const u of [-0.85, 0.45]) {
      k.box(u, 0.7, 2.4, 0.06, 0.9, 0.06, { color: AMBER, made: 'plain' });
      k.box(u, 1.12, 2, 0.06, 0.06, 0.86, { color: AMBER, made: 'plain' });
    }
    k.tube(-3.4, 3.4, -1.2, 0.04, 0.05, 6, { color: PALE, sides: 8, made: 'plain' });
    for (let i = 0; i < 4; i++)
      k.box(
        -3.02 + i * 0.36,
        5.95 + Math.sin(i * 1.4) * 0.05,
        -1.2 + Math.sin(i * 1.6) * 0.09,
        0.38,
        0.8,
        0.04,
        { color: i % 2 ? '#d9482f' : '#e2553a', made: 'plain', ry: Math.cos(i * 1.6) * 0.35 },
      );
    k.group(-1.6, 3.3, 0.4, 0.8, () => {
      k.tube(0, 0.1, 0, 0.04, 0.06, 0.5, { color: STEEL, sides: 8, made: 'plain' });
      k.tube(0, 0.44, 0.1, 0.42, 0.1, 0.16, {
        color: '#e4dfd0',
        sides: 18,
        rx: 0.9,
        made: 'plain',
      });
    });
    k.tube(4.1, 0.65, 1, 0.42, 0.42, 1.2, { color: '#2f8597', sides: 16, made: 'plain' });
    for (const h of [0.3, 0.65, 1])
      k.tube(4.1, h, 1, 0.44, 0.44, 0.05, { color: INK, sides: 16, made: 'plain' });
  });
}
/** Tower crane: the landmark that says building site from any side. */
function towerCrane(k: PropKit, x: number, z: number, turn: number) {
  k.group(x, LOW, z, turn, () => {
    k.box(0, 0.35, 0, 3.4, 0.7, 3.4, { color: CONCRETE, bevel: 0.12 });
    const h = 8.6;
    for (const u of [-0.6, 0.6])
      for (const v of [-0.6, 0.6]) k.box(u, h / 2 + 0.6, v, 0.16, h, 0.16, { color: AMBER });
    for (let y = 1; y < h; y += 1.25) {
      for (const s of [-0.6, 0.6]) {
        k.box(0, y, s, 1.3, 0.09, 0.09, { color: '#c8952f' });
        k.box(s, y, 0, 0.09, 0.09, 1.3, { color: '#c8952f' });
        k.beam([-0.6, y, s], [0.6, y + 1.2, s], 0.07, { color: '#c8952f' });
        k.beam([s, y, 0.6], [s, y + 1.2, -0.6], 0.07, { color: '#c8952f' });
      }
    }
    k.box(0, h + 0.75, 0, 1.6, 0.3, 1.6, { color: STEEL });
    k.box(0.9, h + 1.5, 0.7, 1.2, 1.3, 1, { color: '#e2dcc6', bevel: 0.07 });
    k.box(1.52, h + 1.6, 0.7, 0.04, 0.8, 0.8, { color: '#41606c' });
    const y = h + 1.2;
    for (const v of [-0.45, 0.45]) k.box(4.6, y, v, 13, 0.14, 0.14, { color: AMBER });
    k.box(4.8, y + 1, 0, 11.4, 0.12, 0.12, { color: AMBER });
    for (let i = 0; i < 12; i++)
      k.beam([-0.8 + i, y, i % 2 ? 0.45 : -0.45], [0.2 + i, y + 1, 0], 0.07, { color: '#c8952f' });
    k.box(-2.8, y - 0.35, 0, 1.5, 1.1, 1.2, { color: '#8a908d', bevel: 0.08 });
    k.box(0, y + 1.2, 0, 0.24, 2.6, 0.24, { color: AMBER });
    k.beam([0, y + 2.4, 0], [9, y + 1, 0], 0.05, { color: INK });
    k.beam([0, y + 2.4, 0], [-2.8, y + 0.1, 0], 0.05, { color: INK });
    k.box(8, y - 0.2, 0, 0.8, 0.3, 1, { color: STEEL });
    k.box(8, y - 2, 0, 0.05, 3.4, 0.05, { color: INK });
    k.box(8, y - 3.9, 0, 0.5, 0.6, 0.3, { color: '#c0593a', bevel: 0.06 });
    k.ring(8, y - 4.4, 0, 0.24, 0.07, { color: STEEL, arc: 4.4 });
  });
}
/** Low granite along both sides of the road, that every wheel gets over. */
function kerbs(k: PropKit, w: number, road: number, oily: (x: number, z: number) => boolean) {
  for (const side of [-1, 1])
    for (let x = 0; x < w; x += 1.28) {
      // A stone has gone here and there, and another has sunk.
      const luck = k.random();
      if (oily(x + 0.64, road + side * 3.06)) continue;
      k.box(x + 0.64, luck < 0.16 ? 0.03 : 0.055, road + side * 3.08, 1.25, 0.15, 0.36, {
        color: luck > 0.7 ? '#c3b7a2' : '#b3a792',
        bevel: 0.035,
        vary: 0.16,
        made: 'stone',
      });
    }
  // Sand blows up against the outer face and stays there, higher in some places than in others.
  for (const side of [-1, 1]) {
    const line: [number, number][] = [];
    for (let x = -0.2; x <= w + 0.2; x += 0.34) line.push([side * (x - w / 2) + w / 2, 0]);
    k.bank(
      line.map(([x]) => [x, road + side * 3.24]),
      [0.62, 0.06],
      (x) =>
        oily(x, road + side * 3.06)
          ? 0
          : 0.035 + 0.05 * Math.max(0, Math.sin(x * 0.7 + side) + 0.6 * Math.sin(x * 1.9)),
      { color: '#c6a676', made: 'stone' },
    );
  }
}
/** The sand is driveable ground. Keep its relief below the running gear and
 * the ground plane used by low balloons, including at the corners. */
function sandbank(k: PropKit, w: number, d: number) {
  const [half, deep] = [w * 0.12, d * 0.21],
    [cx, cz] = [w * 0.5, d * 0.79 + 0.5];
  const line: [number, number][] = [];
  for (let i = 0; i <= 150; i++) {
    const a = Math.PI * (0.76 + (i / 150) * 1.48),
      [c, s] = [Math.cos(a), Math.sin(a)],
      r = (Math.abs(c) ** 6 + Math.abs(s) ** 6) ** (-1 / 6);
    const wave =
      1 +
      0.06 * Math.sin(i * 0.19 + 1) +
      0.03 * Math.sin(i * 0.43) +
      0.012 * Math.sin(i * 0.97 + 2);
    line.push([cx + c * r * (half + 0.05) * wave, cz + s * r * (deep + 0.45) * wave]);
  }
  const crossed = [cx - half + 3, cx - half + 13];
  k.bank(
    line,
    [1.5, 0.75],
    (x, z) => {
      const wheel = z < cz - deep + 1 ? Math.min(...crossed.map((at) => Math.abs(x - at))) : 9;
      // It runs out low at both ends, where the bed meets the edge of the yard.
      const end = 0.34 + 0.66 * Math.min(1, Math.max(0, (cz + deep * 0.8 - z) / 4));
      const heave = 0.15 + 0.05 * Math.sin(x * 1.3 + z * 0.9) + 0.03 * Math.sin(x * 3.1 - z * 2.3);
      const gap = Math.min(1, Math.max(0, (wheel - 0.7) / 1.8));
      return heave * end * gap * gap * (3 - 2 * gap);
    },
    { color: '#d9b27a', made: 'stone' },
  );
  // What the blade has pushed together stands in the corners that no wheel needs.
  for (const [x, z, r, h] of [
    [cx - half * 0.66, cz + deep * 0.6, 2.3, 0.32],
    [cx - half * 0.26, cz + deep * 0.76, 1.5, 0.19],
    [cx + half * 0.74, cz + deep * 0.7, 1.7, 0.27],
  ])
    k.mound(x, 0, z, r, h, { color: '#d9b27a', made: 'stone', lump: 0.05 });
}

const always: Builder = (d) => {
  const { solid: k, arena, rich } = d;
  const { width: w, depth: z } = arena;
  steelEdge(d);
  office(d, 11.5, -4.4);
  container(k, 31.4, LOW, -3.4, 6, '#2f8597');
  container(k, 38, LOW, -3.5, 6, '#dd7a2c');
  container(k, 58.6, LOW, -3.4, 6, '#2f8597');
  container(k, w + 5.6, LOW, z - 5.4, 6, '#b8432f', Math.PI / 2);
  towerCrane(k, w + 5.4, 6.4, 2.75);
  heap(k, 50.6, -5.2, 1.15, '#d9b06c');
  heap(k, -6.4, z - 5, 1.2, '#a9a193', true);
  heap(k, -8, 6.4, 1, '#d9b06c');
  // On the road and beside it.
  van(k, 47, z + 7.4, 0, '#e9e2d0', '#1f8391');
  lorry(k, 14, z + 4.95, Math.PI, '#c9502f', () => {
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3 - (i > 3 ? 1 : 0); j++)
        k.box(-1.9 + i * 0.95, 0.16 + j * 0.32, 0, 0.88, 0.3, 1.7, {
          color: '#b5573c',
          vary: 0.2,
          bevel: 0.03,
          made: 'stone',
        });
  });
  pickup(k, 21.4, -4.6, 0.35, '#2f8597', () => {
    for (const [x, color] of [
      [-0.5, '#e8702f'],
      [0.2, '#e8702f'],
    ] as const)
      k.tube(x, 0.4, 0.2, 0.05, 0.22, 0.7, { color, sides: 10, made: 'plain' });
    k.box(0.5, 0.25, -0.35, 0.7, 0.4, 0.5, { color: '#d9a13a', made: 'metal', bevel: 0.04 });
  });
  for (const [x, y, s] of [
    [-11.5, z + 2, 1.2],
    [-12.5, 13, 1],
    [6, z + 11.6, 1.1],
    [30, z + 12.6, 1.2],
    [52, z + 11.4, 1],
    [w + 11.6, 15.4, 1.2],
    [w + 11, z + 1, 1.1],
    [22, -11.6, 1.2],
    [-6, -9, 1.1],
    [w + 9, -8.6, 1.2],
  ])
    (rich ? pine : tree)(k, x, y, s);
  // Birches come up by themselves wherever nobody has built for a while; poplars were planted.
  for (const [x, y, s, kind] of [
    [w + 8.4, 13.2, 1.05, 4],
    [w + 9.8, 11.8, 0.85, 4],
    [27.4, z + 11.4, 1, 4],
    [-9.6, z + 3.4, 0.9, 4],
    [40, z + 12.4, 1.05, 3],
    [42.2, z + 12.6, 0.95, 3],
    [44.4, z + 12.4, 1.1, 3],
    [-10.4, 21.6, 1, 3],
    [-10.8, 23.8, 1.1, 3],
  ])
    tree(k, x, y, s, kind);
  if (!rich) return;
  for (const [x, y, s] of [
    [-13.6, z + 4, 0.85],
    [8.6, z + 12.6, 0.8],
    [32.6, z + 13, 0.85],
    [24.4, -12.6, 0.9],
    [w + 13.6, 17, 0.9],
    [-8, -10, 0.8],
  ])
    pine(k, x, y, s);
  for (const x of [-1.6, w + 1.6]) for (const s of [15, 33]) cone(k, x, LOW, s, 1.15);
  kerbs(k, w, z * 0.47, (x, y) =>
    (arena.surfaces ?? []).some(
      (s) => Math.abs(x - s.x) < s.w / 2 + 0.2 && Math.abs(y - s.z) < s.d / 2 + 0.1,
    ),
  );
  sandbank(k, w, z);
  // A stop for the wheels at the head of every bay.
  for (const x of [12, 20, 28, 44, 52])
    for (let i = 0; i < 4; i++)
      k.box(x - 1.65 + i * 1.1, 0.1, 2.62, 1.08, 0.2, 0.3, {
        color: i % 2 ? '#5a6070' : '#f2b53e',
        bevel: 0.07,
        made: 'stone',
      });
  for (let i = 0; i < 7; i++) cone(k, 7 + i * 8.4, LOW, z + 2.6, 1.1);
  // Precast rings and pipes waiting beside the road.
  for (const [x, y, h] of [
    [16, z + 2.2, 0],
    [18, z + 2.2, 0],
    [17, z + 2.2, 0.85],
  ])
    k.group(x, LOW + 0.5 + h, y, 0, () => {
      k.tube(0, 0, 0, 0.5, 0.5, 2, { color: '#aeb0a8', rx: Math.PI / 2, sides: 14 });
      k.tube(0, 0, 0, 0.36, 0.36, 2.04, { color: '#4a5052', rx: Math.PI / 2, sides: 14 });
    });
  k.group(39.4, LOW, z + 2, 0, () => {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        k.box(-1.6 + i * 1.05, 0.2 + j * 0.3, 0, 0.98, 0.26, 1.2, {
          color: '#a86a4c',
          vary: 0.2,
          bevel: 0.03,
        });
  });
  k.group(55, LOW, z + 2.1, 0, () => {
    for (const s of [-1.1, 1.1]) k.box(s, 0.1, 0, 0.2, 0.2, 1.4, { color: '#8a623e' });
    for (let j = 0; j < 4; j++)
      k.box(0, 0.3 + j * 0.17, 0, 3.4, 0.13, 1.1, { color: '#c39c67', vary: 0.18 });
  });
  // A skip full of rubble and two oil drums.
  k.group(-4.8, LOW, 10.6, 0.3, () => {
    k.box(0, 0.6, 0, 1.7, 1.1, 3, { color: '#c08f35', bevel: 0.06 });
    k.box(0, 1.1, 0, 1.5, 0.14, 2.8, { color: '#6d6a60' });
    for (let i = 0; i < 6; i++)
      k.ball((k.random() - 0.5) * 1.1, 1.2, (k.random() - 0.5) * 2.2, 0.34, {
        color: '#9b968a',
        flat: 0.7,
        vary: 0.2,
      });
  });
  for (const [x, y, color] of [
    [w + 2.4, 3.2, '#2f8597'],
    [w + 3.3, 3.6, '#dd7a2c'],
    [w + 2.6, 4.2, '#b8432f'],
  ] as const) {
    k.tube(x, LOW + 0.55, y, 0.4, 0.4, 1.1, { color, sides: 12 });
    for (const h of [0.2, 0.55, 0.9])
      k.tube(x, LOW + h, y, 0.43, 0.43, 0.06, { color: INK, sides: 12 });
  }
  for (const [x, y, r, n, tone] of [
    [-9, z + 0.5, 2, 26, 1],
    [27, z + 11.4, 2.4, 30, 0],
    [w + 9, z - 1, 2, 24, 3],
    [-10.6, 9.6, 1.8, 20, 1],
    [58, z + 11.6, 2.2, 26, 4],
  ])
    flowers(k, x, y, r, n, tone);
  for (let i = 0; i < 40; i++) {
    const t = k.random();
    const [x, y] =
      i % 3 === 0
        ? [t * (w + 20) - 10, z + 10 + k.random() * 2.6]
        : i % 3 === 1
          ? [t * (w + 10) - 5, -7.5 - k.random() * 4]
          : [(i % 2 ? w + 9 : -10) + k.random() * 4, t * 12 + (i % 4 < 2 ? 0 : z - 12)];
    if (i % 2) rock(k, x, y, 0.8 + k.random() * 0.9, '#a9a497');
    else bush(k, x, y, 0.7 + k.random() * 0.5, ['#7d9455', '#6b8a50'][i % 4 ? 1 : 0]);
  }
};

export const YARD: Dressing = {
  always,
  sides: {
    north: { tall: northTall, low: northLow },
    south: SITE_SIDE,
    west: {
      tall: (d) => along('west', d, (l) => gate(d, l, true)),
      low: (d) => along('west', d, (l) => gate(d, l, false)),
    },
    east: {
      tall: (d) => along('east', d, (l) => gate(d, l, true)),
      low: (d) => along('east', d, (l) => gate(d, l, false)),
    },
  },
};
export { cone, container, tape };
