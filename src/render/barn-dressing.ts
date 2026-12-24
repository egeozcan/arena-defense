import type { PropKit } from './prop-kit';
import { gateSpan } from './floor-paint';
import {
  along,
  bale,
  bunting,
  bush,
  LOW,
  rock,
  tree,
  type Builder,
  type Dress,
  type Dressing,
} from './dressing';
import { FARM_SIDE } from './trackside';
import { silo } from './buildings';
import { lamplight } from './lamplight';
import { baleLoad, flowers, pickup, rollBale } from './roadside';

const TEAL = '#3f8086',
  CREAM = '#e9dcba',
  WOOD = '#8f6540',
  DARK = '#5c3d26',
  IRON = '#4a4f55',
  ROOF = '#818c8e',
  STONE = '#a59c8b';
const FLAGS = ['#e6d3a3', '#bf5a41', '#6d99a0', '#d9a94e'];

/** Upright boards on a stone foot. */
function siding(k: PropKit, x0: number, x1: number, h: number, z = -0.2) {
  k.grime = [-0.1, 0.9, 0.42];
  const count = Math.round((x1 - x0) / 0.52),
    w = (x1 - x0) / count;
  for (let i = 0; i < count; i++)
    k.box(x0 + (i + 0.5) * w, 0.3 + (h - 0.3) / 2, z, w - 0.05, h - 0.3, 0.16 + (i % 2) * 0.03, {
      color: TEAL,
      vary: 0.24,
    });
  k.box((x0 + x1) / 2, 0.14, z, x1 - x0, 0.36, 0.42, { color: STONE, bevel: 0.05 });
  k.box((x0 + x1) / 2, h / 2, z - 0.05, x1 - x0, h - 0.02, 0.1, { color: '#1f454c' });
  k.grime = null;
}
function post(k: PropKit, x: number, h: number, z = -0.2, thick = 0.36) {
  k.grime = [-0.1, 0.9, 0.32];
  k.box(x, h / 2, z, thick, h, thick, { color: CREAM, bevel: 0.05 });
  k.grime = null;
}
function lantern({ solid, glow }: Dress, x: number, y: number, z: number) {
  solid.box(x, y + 0.24, z, 0.3, 0.08, 0.3, { color: IRON });
  solid.box(x, y - 0.2, z, 0.26, 0.07, 0.26, { color: IRON });
  solid.ring(x, y + 0.34, z, 0.09, 0.025, { color: IRON });
  glow.box(x, y, z, 0.19, 0.34, 0.19, { color: '#ffd98a', bevel: 0.04 });
}
function window(k: PropKit, x: number, y: number) {
  k.box(x, y, -0.09, 1.7, 1.16, 0.1, { color: CREAM, bevel: 0.03 });
  k.box(x, y, -0.03, 1.4, 0.86, 0.04, { color: '#2f4c5a' });
  k.box(x - 0.36, y + 0.16, -0.005, 0.5, 0.36, 0.02, { color: '#7fa3ad' });
  k.box(x, y, 0.01, 0.09, 0.9, 0.05, { color: CREAM });
  k.box(x, y, 0.01, 1.44, 0.08, 0.05, { color: CREAM });
  k.box(x, y - 0.66, 0.06, 1.9, 0.12, 0.36, { color: WOOD });
  for (const s of [-1, 1])
    k.box(x + s * 1.12, y, -0.06, 0.48, 1.16, 0.08, { color: '#6f8f8c', bevel: 0.02 });
}
function ladder(k: PropKit, x: number, h: number) {
  k.group(
    x,
    0,
    0.42,
    0,
    () => {
      for (const s of [-0.26, 0.26]) k.box(s, h / 2, 0, 0.09, h, 0.09, { color: '#c29a63' });
      for (let y = 0.35; y < h; y += 0.42) k.box(0, y, 0, 0.52, 0.07, 0.07, { color: '#d9b57c' });
    },
    -0.13,
  );
}
function tools(k: PropKit, x: number) {
  const pole = (dx: number, tilt: number, head: () => void) =>
    k.group(
      x + dx,
      0,
      0.3,
      0,
      () => {
        k.box(0, 0.95, 0, 0.07, 1.9, 0.07, { color: '#c29a63' });
        head();
      },
      -0.12,
      tilt,
    );
  pole(0, 0.05, () => {
    k.box(0, 1.92, 0, 0.42, 0.07, 0.06, { color: IRON });
    for (const s of [-0.18, 0, 0.18]) k.box(s, 2.12, 0, 0.045, 0.4, 0.045, { color: IRON });
  });
  pole(0.55, -0.04, () => k.box(0, 0.2, 0.03, 0.34, 0.46, 0.06, { color: '#7d8790', bevel: 0.02 }));
  pole(1.05, 0.08, () => {
    k.box(0, 1.92, 0, 0.6, 0.08, 0.07, { color: '#a36b3d' });
    for (let s = -0.26; s < 0.3; s += 0.13)
      k.box(s, 1.99, 0.06, 0.03, 0.05, 0.16, { color: '#c29a63' });
  });
}
function wheel(k: PropKit, x: number, y: number, r: number, z = 0.12) {
  k.ring(x, y, z, r, 0.07, { color: WOOD });
  k.tube(x, y, z, 0.12, 0.12, 0.2, { color: DARK, rx: Math.PI / 2, sides: 8 });
  for (let i = 0; i < 4; i++)
    k.box(x, y, z, 0.07, r * 2, 0.07, { color: '#a87b4e', rz: (i * Math.PI) / 4 });
}
function barrel(k: PropKit, x: number, y: number, z: number, color: string) {
  k.tube(x, y + 0.5, z, 0.36, 0.36, 1, { color, sides: 12 });
  k.tube(x, y + 0.5, z, 0.42, 0.42, 0.62, { color, sides: 12 });
  for (const h of [0.14, 0.86]) k.tube(x, y + h, z, 0.4, 0.4, 0.07, { color: IRON, sides: 12 });
  k.tube(x, y + 1, z, 0.3, 0.3, 0.04, { color: DARK, sides: 12 });
}

const DOOR = 3.3; // Half the width of the big door.
const HALF = 7.2; // Half the width of the barn itself.
/** The broken outline of a barn roof. */
function roofAt(u: number) {
  const x = Math.abs(u);
  return x > 4.7 ? 3.5 + ((HALF - x) / (HALF - 4.7)) * 2.5 : 6 + ((4.7 - x) / 4.7) * 1.5;
}
/** The floor and the back wall of the barn as its lamp lights them. */
function litBoards(glow: PropKit, lamp: [number, number, number]) {
  const lit = lamplight(lamp, { dim: '#2b1a12', warm: '#d98d45' }),
    boards = 16,
    wide = (DOOR * 2) / boards;
  const tone = (x: number, y: number, z: number) => ({
    color: lit(x, y, z, glow.random()),
    bevel: 0,
  });
  for (let i = 0; i < boards; i++) {
    const x = -DOOR + (i + 0.5) * wide;
    for (let n = 0; n < 6; n++) {
      const z = -0.75 - n * 0.6;
      glow.box(x, 0.04, z, wide - 0.03, 0.04, 0.6, tone(x, 0, z));
    }
    for (let n = 0; n < 5; n++) {
      const y = 0.4 + n * 0.62;
      glow.box(x, y, -4.02, wide - 0.03, 0.62, 0.04, tone(x, y, -4));
    }
  }
}
function barnHouse(d: Dress, x: number) {
  const { solid: k, glow, rich } = d;
  k.group(x, 0, 0, 0, () =>
    glow.group(x, 0, 0, 0, () => {
      const deep = 7.6;
      // Front boards, each cut to the roof and around the doorway.
      const w = 0.6;
      k.grime = [0, 1, 0.4];
      for (let u = -HALF + 0.2; u < HALF - 0.2; u += w) {
        const m = u + w / 2,
          // Cut to the lower corner, or the higher one comes out through the roof.
          top = roofAt(Math.abs(m) + w / 2) + 0.02,
          foot = Math.abs(m) < DOOR ? 3.35 : 0;
        const loft = Math.abs(m) < 0.95;
        if (loft) {
          k.box(m, (3.35 + 4.3) / 2, -0.2, w - 0.05, 0.95, 0.2, { color: TEAL, vary: 0.2 });
          k.box(m, (5.9 + top) / 2, -0.2, w - 0.05, top - 5.9, 0.2, { color: TEAL, vary: 0.2 });
        } else
          k.box(m, (foot + top) / 2, -0.2, w - 0.05, top - foot, 0.2, { color: TEAL, vary: 0.22 });
      }
      k.grime = null;
      // Dark boarding behind the gaps, with the two openings left free.
      const lining = { color: '#1c3e46' };
      const outer: [number, number][] = [
        [-DOOR, 0.05],
        [-DOOR, 3.35],
        [-0.95, 3.35],
        [-0.95, 7.1],
        [-4.7, 5.9],
        [-HALF + 0.25, 3.55],
        [-HALF + 0.25, 0.05],
      ];
      for (const s of [-1, 1])
        for (const quad of [
          [outer[6], outer[0], outer[1], outer[5]],
          [outer[5], outer[1], outer[2], outer[4]],
          [outer[4], outer[2], outer[3]],
        ]) {
          const shape = quad.map(([u, y]): [number, number] => [s * -u, y]);
          k.prism(s < 0 ? shape : shape.reverse(), -0.36, -0.31, lining);
        }
      k.box(0, 6.5, -0.33, 1.9, 1.2, 0.05, lining);
      k.box(0, 3.8, -0.33, 1.9, 0.9, 0.05, lining);
      // Inside: dark, with a little hay and one lamp.
      const gloom = '#3a271b';
      k.box(0, 0, -2.2, DOOR * 2, 0.06, 4, { color: '#54392a' });
      k.box(0, 1.7, -4.1, DOOR * 2, 3.4, 0.1, { color: gloom });
      litBoards(glow, [0.5, 2.75, -1.7]);
      for (const s of [-1, 1]) {
        k.box(s * (DOOR + 0.05), 1.7, -2.2, 0.1, 3.4, 4, { color: '#432d1f' });
        k.box(s * (HALF - 0.1), 1.8, -deep / 2 - 0.2, 0.2, 3.6, deep, { color: '#3a7a80' });
        // Boards, a cream base and two windows, or the wall in the shade is a dark hole.
        for (let i = 0; i < 12; i++)
          k.box(s * (HALF + 0.02), 1.8, -0.6 - i * (deep / 12), 0.07, 3.5, 0.5, {
            color: '#468a8f',
            vary: 0.2,
          });
        k.box(s * (HALF + 0.05), 0.2, -deep / 2 - 0.2, 0.12, 0.4, deep, { color: '#c9bfa8' });
        for (const z of [-2.4, -5.6]) {
          k.box(s * (HALF + 0.07), 1.95, z, 0.1, 1.35, 1.3, { color: CREAM, bevel: 0.03 });
          k.box(s * (HALF + 0.1), 1.95, z, 0.1, 1.05, 1, { color: '#3f6f86' });
          k.box(s * (HALF + 0.13), 1.95, z, 0.08, 1.05, 0.1, { color: CREAM });
          k.box(s * (HALF + 0.13), 1.95, z, 0.08, 0.1, 1, { color: CREAM });
        }
      }
      k.box(0, 3.4, -2.2, DOOR * 2, 0.1, 4, { color: '#241811' });
      k.box(0, 4.6, -1.2, 1.9, 2.6, 0.1, { color: '#241811' });
      bale(k, -2, 0.02, -2.6, 1.5, 0.85, 1);
      bale(k, -1.8, 0.87, -2.7, 1.4, 0.8, 0.95, 0.15);
      bale(k, 2.2, 0.02, -3, 1.4, 0.85, 1);
      bale(k, 0, 4.32, -0.5, 1.3, 0.75, 0.9);
      glow.box(0.5, 2.75, -1.7, 0.24, 0.32, 0.24, { color: '#ffcf73', bevel: 0.05 });
      // Trim, sliding doors standing open, loft door and hoist.
      const trim = { color: CREAM, bevel: 0.03 };
      k.box(0, 3.45, -0.06, DOOR * 2 + 0.5, 0.26, 0.16, trim);
      for (const s of [-1, 1]) {
        k.box(s * (DOOR + 0.1), 1.65, -0.06, 0.26, 3.4, 0.16, trim);
        k.box(s * (HALF - 0.15), 1.8, -0.06, 0.32, 3.5, 0.18, trim);
        k.box(s * 1.02, 5.1, -0.06, 0.16, 1.7, 0.14, trim);
        k.group(s * 5.05, 1.62, 0.06, 0, () => {
          k.box(0, 0, 0, 3, 3.1, 0.1, { color: '#4c969a' });
          for (const e of [-1.4, 1.4]) k.box(e, 0, 0.07, 0.2, 3.1, 0.06, trim);
          for (const e of [-1.45, 1.45]) k.box(0, e, 0.07, 3, 0.2, 0.06, trim);
          k.box(0, 0, 0.065, 0.18, 3.9, 0.05, { ...trim, rz: 0.755 });
          k.box(0, 0, 0.06, 0.18, 3.9, 0.05, { ...trim, rz: -0.755 });
        });
      }
      k.box(0, 5.95, -0.06, 2.2, 0.18, 0.14, trim);
      k.box(0, 4.26, -0.06, 2.2, 0.16, 0.14, trim);
      k.box(0, 6.45, 0.5, 0.22, 0.22, 1.7, { color: DARK });
      k.box(0, 5.75, 1.15, 0.05, 1.3, 0.05, { color: '#d8c398' });
      k.ring(0, 5.02, 1.15, 0.13, 0.04, { color: IRON, arc: 4.4 });
      // Roof: courses of tin, stepping over one another.
      for (const s of [-1, 1])
        for (const [u0, y0, u1, y1, rows] of [
          [HALF + 0.45, 3.02, 4.7, 6.05, 4],
          [4.8, 5.98, 0, 7.58, 5],
        ])
          for (let i = 0; i < rows; i++) {
            const t = (i + 0.5) / rows;
            const run = Math.hypot(u1 - u0, y1 - y0);
            k.box(
              s * (u0 + (u1 - u0) * t),
              y0 + (y1 - y0) * t + 0.08,
              -deep / 2 + 0.1,
              run / rows + 0.1,
              0.13,
              deep + 1.1,
              {
                color: ROOF,
                made: 'tin',
                grain: 0,
                rz: s * -(Math.atan2(y1 - y0, u0 - u1) - 0.05),
                vary: 0.14,
              },
            );
          }
      k.box(0, 7.72, -deep / 2 + 0.1, 0.5, 0.2, deep + 1.2, { color: '#4f666f', bevel: 0.05 });
      if (!rich) return;
      // Air vent with a weathercock.
      k.box(0, 8.1, -4, 1.1, 0.8, 1.1, { color: CREAM, bevel: 0.04 });
      k.box(0, 8.1, -3.42, 0.7, 0.5, 0.05, { color: '#4f666f' });
      k.tube(0, 8.85, -4, 0.02, 0.95, 0.75, { color: '#4f666f', sides: 4, ry: Math.PI / 4 });
      k.box(0, 9.5, -4, 0.05, 0.9, 0.05, { color: IRON });
      k.prism(
        [
          [-0.5, 9.65],
          [-0.1, 9.6],
          [0.45, 9.78],
          [0.3, 10.05],
          [0, 9.85],
          [-0.42, 10.05],
        ],
        -4.03,
        -3.97,
        { color: '#c9963d' },
      );
      for (const s of [-1, 1]) lantern(d, s * 6.75, 2.75, 0.28);
    }),
  );
}

const northTall: Builder = (d) => {
  const { solid: k, arena, rich } = d;
  const w = arena.width,
    x = w * 0.455;
  const [left, right] = [x - HALF, x + HALF];
  siding(k, 0.2, left, 2.5);
  siding(k, right, w - 0.2, 2.5);
  for (const [a, b] of [
    [0, left],
    [right, w],
  ]) {
    // A lean-to roof along the top keeps the wall from ending in a bare line.
    for (let i = 0; i < 3; i++)
      k.box((a + b) / 2, 2.72 + i * 0.23, -0.05 - i * 0.62, b - a, 0.1, 0.78, {
        color: ROOF,
        made: 'tin',
        grain: 2,
        rx: 0.3,
        vary: 0.1,
      });
    const bays = Math.max(2, Math.round((b - a) / 3.8));
    for (let i = 0; i <= bays; i++) post(k, a + ((b - a) * i) / bays, 2.6);
  }
  barnHouse(d, x);
  window(k, 3.8, 1.5);
  window(k, 11, 1.5);
  window(k, 37.3, 1.5);
  window(k, 44.4, 1.5);
  if (!rich) return;
  ladder(k, 33.3, 3.1);
  tools(k, 40.4);
  wheel(k, 7.4, 0.86, 0.72);
  wheel(k, 34.9, 0.72, 0.56, 0.2);
  barrel(k, 13.6, 0, 0.42, '#7a5a3a');
  bale(k, 1.5, 0, 0.42, 1.3, 0.75, 0.75);
  for (const [a, b] of [
    [0, 3.7],
    [3.7, 7.4],
    [7.4, 11],
    [32.6, 36.4],
    [36.4, 40.3],
    [40.3, 44.1],
    [44.1, w],
  ])
    bunting(k, [a, 2.5, 0.36], [b, 2.5, 0.36], FLAGS, 0.24);
};
const northLow: Builder = (d) => {
  const { solid: k, arena } = d;
  const w = arena.width,
    x = w * 0.455;
  siding(k, 0.2, x - DOOR, 0.86);
  siding(k, x + DOOR, w - 0.2, 0.86);
  for (const [a, b] of [
    [0, x - DOOR],
    [x + DOOR, w],
  ])
    k.box((a + b) / 2, 0.92, -0.2, b - a, 0.12, 0.44, { color: CREAM, bevel: 0.03 });
  for (const u of [0, x - DOOR, x + DOOR, w]) post(k, u, 1.25);
  // The barn cut down to its floor.
  k.box(x, 0, -3.9, HALF * 2, 0.08, 7.4, { color: '#8b6643' });
  for (const s of [-1, 1]) k.box(x + s * HALF, 0.3, -3.9, 0.24, 0.6, 7.4, { color: '#8d3a28' });
  k.box(x, 0.3, -7.6, HALF * 2, 0.6, 0.24, { color: '#8d3a28' });
  bale(k, x - 5, 0.04, -4, 1.5, 0.85, 1);
  bale(k, x - 3.2, 0.04, -4.6, 1.5, 0.85, 1, 0.2);
  bale(k, x + 5, 0.04, -5, 1.5, 0.85, 1, 1.4);
};

function gate(d: Dress, length: number, tall: boolean) {
  const { solid: k, glow, rich } = d;
  const [from, to] = gateSpan(length);
  const middle = (from + to) / 2,
    half = (to - from) / 2;
  const wing = 6.1,
    h = tall ? 2.3 : 0.9;
  for (const [a, b] of [
    [0.2, wing],
    [length - wing, length - 0.2],
  ]) {
    siding(k, a, b, h);
    k.box((a + b) / 2, h + 0.06, -0.2, b - a + 0.3, 0.13, 0.46, { color: CREAM, bevel: 0.03 });
    for (const x of [a, b]) post(k, x, h + 0.35);
  }
  for (const side of [-1, 1]) {
    const x = middle + side * half;
    const top = tall ? 4.6 : 2.5;
    // A stone foot, a stout post and a lamp on it.
    k.grime = [-0.2, 1.2, 0.35];
    k.box(x, 0.32, -0.25, 1, 0.76, 1, { color: STONE, bevel: 0.12 });
    k.box(x, top / 2, -0.25, 0.56, top, 0.56, { color: CREAM, bevel: 0.08 });
    k.grime = null;
    for (const y of [0.95, top - 0.4])
      k.box(x, y, -0.25, 0.64, 0.14, 0.64, { color: IRON, bevel: 0.03 });
    if (!tall) k.box(x, top + 0.06, -0.25, 0.74, 0.14, 0.74, { color: WOOD, bevel: 0.04 });
    k.beam([x, top * 0.72, 0.03], [x, top * 0.78, 0.62], 0.09, { color: IRON });
    lantern(d, x, top * 0.78 - 0.42, 0.62);
    // The leaf of the gate, swung outward against a stake.
    k.group(x + side * 0.1, 0, -0.55, side * 0.3 + (side > 0 ? 0 : Math.PI), () => {
      k.group(0, 0, 0, side * Math.PI * 0.5, () => {
        for (const y of [-0.35, 0.05, 0.45, 0.85])
          k.box(1.5 * side, y, 0, 3, 0.18, 0.08, { color: '#c09a68', vary: 0.12 });
        for (const u of [0.1, 1.5, 2.95])
          k.box(u * side, 0.22, 0.06, 0.16, 1.5, 0.1, { color: '#a47c4e' });
        k.beam([0.1 * side, -0.4, 0.07], [2.9 * side, 0.85, 0.07], 0.12, { color: '#a47c4e' });
      });
    });
    if (!tall) continue;
    k.beam([x - side * 1.5, 4.75, -0.25], [x, 3.4, -0.25], 0.2, { color: WOOD });
  }
  if (!tall) return;
  // One slim laminated bow over the way in, so that it hides no balloon behind it.
  const bow = (u: number): [number, number, number] => [
    middle + u * (half + 0.5),
    4.5 + (1 - u * u) * 1.15,
    -0.25,
  ];
  const pieces = 14;
  for (let i = 0; i < pieces; i++) {
    const [p, q] = [bow((i / pieces) * 2 - 1), bow(((i + 1) / pieces) * 2 - 1)];
    k.beam(p, q, 0.4, { color: WOOD, tall: 0.34, vary: 0.12 });
    k.beam([p[0], p[1] + 0.22, p[2]], [q[0], q[1] + 0.22, q[2]], 0.66, {
      color: ROOF,
      tall: 0.1,
      vary: 0.12,
    });
  }
  // The sign rides on top: a painted balloon between two arrows.
  k.box(middle, 6.3, -0.22, 3.3, 0.94, 0.14, { color: DARK, bevel: 0.05 });
  k.box(middle, 6.3, -0.16, 3.06, 0.7, 0.1, { color: '#e2c48c', bevel: 0.04 });
  k.tube(middle, 6.35, -0.09, 0.27, 0.27, 0.05, { color: '#b94a35', rx: Math.PI / 2, sides: 16 });
  k.box(middle, 6.03, -0.09, 0.1, 0.1, 0.05, { color: '#b94a35', rz: 0.78 });
  for (const s of [-1, 1])
    for (const e of [0.62, 1, 1.32])
      for (const v of [-1, 1])
        k.box(middle + s * e, 6.3 + v * 0.1, -0.1, 0.1, 0.3, 0.04, {
          color: '#6d553a',
          rz: s * v * 0.8,
        });
  for (const s of [-1, 1]) {
    const x = middle + s * 3.4,
      y = 4.5 + (1 - (3.4 / (half + 0.5)) ** 2) * 1.15;
    k.beam([x, y - 0.1, -0.25], [x, y - 0.45, 0.4], 0.07, { color: IRON });
    k.tube(x, y - 0.5, 0.42, 0.08, 0.26, 0.2, { color: IRON, sides: 10 });
    glow.tube(x, y - 0.6, 0.42, 0.17, 0.17, 0.05, { color: '#ffe2a0', sides: 10 });
  }
  if (rich) {
    bunting(k, [wing, 2.6, -0.2], [from, 3.6, -0.2], FLAGS, 0.5);
    bunting(k, [length - wing, 2.6, -0.2], [to, 3.6, -0.2], FLAGS, 0.5);
    barrel(k, 1.1, 0, 0.4, '#7a5a3a');
  }
}

/** The timber face of the raised floor. */
function timberEdge({ solid: k, arena }: Dress) {
  const { width: w, depth: d } = arena;
  k.box(w / 2, -0.52, d / 2, w + 0.5, 0.94, d + 0.5, { color: '#5b3f28' });
  k.grime = [LOW, 0, 0.45];
  const face = (length: number, put: (u: number, size: number, color: string) => void) => {
    const count = Math.round(length / 0.66);
    for (let i = 0; i < count; i++)
      put(
        ((i + 0.5) * length) / count,
        length / count - 0.05,
        k.random() < 0.3 ? '#8a623e' : '#9a7048',
      );
  };
  for (const z of [-0.33, d + 0.33])
    face(w + 0.6, (u, size, color) =>
      k.box(u - 0.3, -0.5, z, size, 0.86, 0.16, { color, vary: 0.2 }),
    );
  for (const x of [-0.33, w + 0.33])
    face(d + 0.6, (u, size, color) =>
      k.box(x, -0.5, u - 0.3, 0.16, 0.86, size, { color, vary: 0.2 }),
    );
  k.grime = null;
  // Sleepers laid along the rim, clear of the floor itself.
  const log = { color: '#b98d5c', bevel: 0.06, vary: 0.16 };
  for (let x = 0; x < w; x += 6) k.box(x + 3, 0.02, d + 0.26, 5.94, 0.24, 0.46, log);
  for (const x of [-0.26, w + 0.26])
    for (let z = 0; z < d; z += 6) k.box(x, -0.02, z + 3, 0.46, 0.14, 5.94, log);
  for (let x = 0; x <= w; x += 6)
    k.box(x, -0.4, d + 0.5, 0.34, 1.02, 0.24, { color: '#7a5533', bevel: 0.05 });
  for (let z = 6; z < d; z += 6)
    for (const s of [-0.5, w + 0.5])
      k.box(s, -0.45, z, 0.24, 0.9, 0.34, { color: '#7a5533', bevel: 0.05 });
  // Ramps at the gates.
  const [from, to] = gateSpan(d);
  for (const s of [-1, 1])
    k.group(
      s < 0 ? -1.75 : w + 1.75,
      -0.42,
      (from + to) / 2,
      0,
      () => {
        for (let i = 0; i < 6; i++)
          k.box(-1.25 + i * 0.5, 0, 0, 0.46, 0.12, to - from - 0.8, {
            color: '#a47c52',
            vary: 0.2,
          });
      },
      0,
      s * -0.27,
    );
}

function fence(k: PropKit, from: [number, number], to: [number, number]) {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dz),
    bays = Math.round(length / 2.4);
  k.group(from[0], LOW, from[1], Math.atan2(-dz, dx), () => {
    for (let i = 0; i <= bays; i++) {
      const x = (i / bays) * length;
      k.box(x, 0.55, 0, 0.18, 1.2, 0.18, { color: '#a07a52', bevel: 0.04, vary: 0.2 });
      if (i < bays)
        for (const y of [0.45, 0.88])
          k.box(x + length / bays / 2, y, 0.1, length / bays, 0.14, 0.07, {
            color: '#cfa873',
            vary: 0.16,
            rz: (k.random() - 0.5) * 0.03,
          });
    }
  });
}

const always: Builder = (d) => {
  const { solid: k, arena, rich } = d;
  const { width: w, depth: z } = arena;
  timberEdge(d);
  fence(k, [-1, z + 3.8], [w + 2, z + 3.8]);
  fence(k, [-13.4, -5], [-13.4, 8]);
  fence(k, [w + 14, z - 7], [w + 14, z + 3]);
  // Two silos stand over the corner of the barn.
  k.group(0, LOW, 0, 0, () => {
    silo(k, -3.4, -5, 1.75, 7.2, '#e4e0d0', '#5f7f8c');
    silo(k, -6.9, -6.2, 1.4, 5.4, '#e4e0d0', '#b5523a');
  });
  for (const [x, y, s, kind] of [
    [-8, z + 2.6, 1.15, 0],
    [-5.4, z + 1, 0.85, 2],
    [7.5, z + 10.8, 1.05, 1],
    [10.2, z + 11.6, 0.8, 0],
    [27, z + 11, 1.05, 4],
    [28.6, z + 12, 0.85, 4],
    [44, z + 10.6, 1.05, 5],
    [47.5, z + 11.6, 1.3, 1],
    [w + 7.5, z + 3, 1.2, 0],
    [w + 6.4, -4.5, 1.2, 5],
    [w + 9, -2.6, 0.9, 2],
    [w + 12.6, 3.4, 0.9, 0],
    [36, -7.6, 1.2, 3],
    [38.2, -8.1, 1.05, 3],
    [40.3, -8.7, 1.15, 3],
    [-14.5, 10.5, 1.2, 1],
    [-11, 26, 1.1, 5],
    [w + 13, 13.6, 1.05, 4],
    [w + 11.4, 14.8, 0.85, 4],
  ])
    tree(k, x, y, s, kind);
  bale(k, w + 2.3, LOW, z - 2.4, 1.5, 0.85, 1, 0.2);
  bale(k, w + 2.2, LOW, z - 3.8, 1.5, 0.85, 1, -0.1);
  bale(k, w + 2.3, LOW + 0.85, z - 3.1, 1.5, 0.85, 1, 0.5);
  if (!rich) return;
  for (let i = 0; i < 46; i++) {
    const t = k.random();
    const [x, y] =
      i % 3 === 0
        ? [t * (w + 24) - 12, z + 9.6 + k.random() * 3]
        : i % 3 === 1
          ? [t * w, -9.6 - k.random() * 4]
          : [(i % 2 ? w + 11 : -11) + k.random() * 5, t * 8 + (i % 4 < 2 ? 0 : z - 8)];
    // Keep clear of the pond and of the rows of crops.
    if ((x < -3 && y > -0.5 && y < 9) || (x > 0 && x < 13 && y > -13 && y < 0)) continue;
    if (i % 4 === 3) rock(k, x, y, 0.8 + k.random());
    else bush(k, x, y, 0.8 + k.random() * 0.7, ['#5fa850', '#7cbb52', '#529a56'][i % 3]);
  }
  // Rolled hay left in the fields.
  for (const [x, y, turn] of [
    [15, z + 13.5, 0.4],
    [20, z + 15, 1.2],
    [34, z + 14.2, 2],
    [-15, 1, 0.8],
    [-17.4, 4.6, 2.2],
    [w + 17, z - 4, 1],
  ]) {
    rollBale(k, x, LOW, y, 0.78, 1.3, turn);
  }
  // Two old pickups on the farm road, one loaded for the market.
  pickup(k, 39.5, z + 5.9, 0.04, '#3f8fa0', () => baleLoad(k));
  pickup(k, -14.6, z - 24, 1.25, '#c9573d');
  for (const [x, y, r, n, tone] of [
    [-3.4, z + 5, 1.6, 26, 0],
    [12, z + 10.4, 2.6, 40, 1],
    [31, z + 10.6, 2.2, 34, 2],
    [w + 5, z + 5.4, 2.2, 30, 3],
    [-10.6, 9.8, 2.2, 34, 1],
    [w + 10.8, 6.6, 1.8, 24, 4],
    [-12, z - 4.6, 2, 28, 2],
    [17, -10, 2.4, 30, 0],
  ])
    flowers(k, x, y, r, n, tone);
  // A cart by the road, churns waiting for the dairy, crates of apples.
  k.group(20.5, LOW, z + 2.1, 0.12, () => {
    k.box(0, 0.75, 0, 2.6, 0.16, 1.3, { color: '#a97c4d', bevel: 0.04 });
    for (const s of [-0.6, 0.6])
      k.box(0, 1.05, s, 2.6, 0.42, 0.09, { color: '#6f8f8c', bevel: 0.02 });
    wheel(k, -0.7, 0.5, 0.5, 0.78);
    wheel(k, 0.8, 0.5, 0.5, 0.78);
    k.box(2, 0.6, 0, 1.5, 0.1, 0.12, { color: DARK });
    for (const [x, s] of [
      [-0.7, 0.4],
      [0, 0.46],
      [0.7, 0.4],
    ])
      k.ball(x, 1, 0, s, { color: '#cfae62', flat: 0.8 });
  });
  k.box(29.6, LOW + 0.3, z + 2.1, 2.4, 0.16, 1.1, { color: '#a97c4d' });
  for (const s of [-0.9, 0.9]) k.box(29.6 + s, LOW + 0.14, z + 2.1, 0.2, 0.3, 1, { color: DARK });
  for (const s of [-0.7, 0, 0.7]) {
    k.tube(29.6 + s, LOW + 0.74, z + 2.1, 0.24, 0.28, 0.7, { color: '#b9c3c4', sides: 12 });
    k.tube(29.6 + s, LOW + 1.2, z + 2.1, 0.15, 0.2, 0.24, { color: '#9fabae', sides: 12 });
  }
  barrel(k, w + 2.4, LOW, 4.4, '#567f8c');
  barrel(k, w + 3.4, LOW, 5, '#a35a3c');
  barrel(k, w + 2.7, LOW, 5.6, '#7a5a3a');
  // A scarecrow over the crops.
  k.group(w + 7.4, LOW, 9.4, -0.6, () => {
    k.box(0, 1.1, 0, 0.12, 2.2, 0.12, { color: WOOD });
    k.box(0, 1.55, 0, 1.7, 0.12, 0.12, { color: WOOD });
    k.box(0, 1.35, 0, 0.62, 0.8, 0.3, { color: '#6b86a0', bevel: 0.08 });
    k.ball(0, 2.05, 0, 0.27, { color: '#e3c78f', detail: 1 });
    k.tube(0, 2.26, 0, 0.42, 0.42, 0.05, { color: '#9c7434', sides: 10 });
    k.tube(0, 2.42, 0, 0.14, 0.24, 0.3, { color: '#9c7434', sides: 10 });
  });
  // Reeds and stones around the pond.
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.28;
    const [x, y] = [-7.6 + Math.cos(a) * 3.6, 4.4 + Math.sin(a) * 2.7];
    if (i % 3) rock(k, x, y, 0.5 + k.random() * 0.5);
    else
      for (let j = 0; j < 4; j++)
        k.box(x + k.random() * 0.6, LOW + 0.45, y + k.random() * 0.4, 0.06, 1, 0.06, {
          color: '#6f9a4a',
          rz: (k.random() - 0.5) * 0.4,
        });
  }
};

export const BARN: Dressing = {
  always,
  sides: {
    north: { tall: northTall, low: northLow },
    south: FARM_SIDE,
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
