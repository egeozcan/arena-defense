import type { ArenaKind } from '../sim/data';
import {
  AMBER,
  church,
  CONCRETE,
  CREAM,
  GLASS,
  GLEAM,
  house,
  INK,
  risingTower,
  silo,
  skyCrane,
  STONE,
  TILE,
} from './buildings';
import { bale } from './dressing';
import type { PlantKind } from './foliage-shapes';
import { countyDuck, crookedMill } from './landmarks';
import { PropKit } from './prop-kit';
import { lamplight } from './lamplight';
import { rollBale } from './roadside';
import { container } from './yard-dressing';

// What stands on the set of the title and the victory picture. Built from the same parts as the
// arenas, but for an eye close to the ground.

/** Walls, what lies in their shade, and doors. */
type BarnPaint = [wall: string, deep: string, leaf: string];
const RED: BarnPaint = ['#c8372a', '#7c231c', '#d34433'],
  /** Behind a red machine the barn wears the colour that lets it stand out. */
  TEAL: BarnPaint = ['#3d8288', '#1f4a52', '#4b979b'];
const TIN = '#5d7f90',
  WOOD = '#a97d50';

/** A row of upright boards between two roof heights, none quite like its neighbour. */
function boards(
  k: PropKit,
  from: number,
  to: number,
  z: number,
  foot: number,
  top: (x: number) => number,
  color: string,
) {
  const count = Math.round((to - from) / 0.42),
    step = (to - from) / count;
  for (let i = 0; i < count; i++) {
    const a = from + i * step + 0.012,
      b = a + step - 0.024;
    k.prism(
      [
        [a, foot],
        [b, foot],
        [b, top(b)],
        [a, top(a)],
      ],
      z - 0.06,
      z + (i % 2) * 0.03,
      { color, vary: 0.2, made: 'painted', grain: 1 },
    );
  }
}
function barnWindow(k: PropKit, x: number, y: number, z: number, w: number, h: number) {
  k.box(x, y, z, w + 0.34, h + 0.34, 0.14, { color: CREAM, made: 'painted', bevel: 0.03 });
  k.box(x, y, z + 0.06, w, h, 0.06, { color: '#294e63', made: 'plain' });
  k.prism(
    [
      [x - w * 0.42, y - h * 0.3],
      [x - w * 0.12, y - h * 0.3],
      [x + w * 0.24, y + h * 0.42],
      [x - w * 0.08, y + h * 0.42],
    ],
    z + 0.09,
    z + 0.1,
    { color: GLEAM, made: 'plain' },
  );
  k.box(x, y, z + 0.11, w, 0.09, 0.05, { color: CREAM, made: 'plain' });
  k.box(x, y, z + 0.11, 0.09, h, 0.05, { color: CREAM, made: 'plain' });
  k.box(x, y - h / 2 - 0.24, z + 0.12, w + 0.6, 0.12, 0.34, { color: CREAM, bevel: 0.03 });
}
/** A lamp on a bent arm. */
function gooseneck(k: PropKit, x: number, y: number, z: number) {
  k.beam([x, y, z], [x, y + 0.5, z + 0.5], 0.07, { color: INK, made: 'plain' });
  k.beam([x, y + 0.5, z + 0.5], [x, y + 0.3, z + 0.9], 0.07, { color: INK, made: 'plain' });
  k.tube(x, y + 0.14, z + 0.95, 0.1, 0.42, 0.3, { color: '#2f7f8d', sides: 18, made: 'plain' });
  k.ball(x, y - 0.02, z + 0.95, 0.16, { color: '#ffe9a8', made: 'plain', detail: 1 });
}

/** A gambrel barn of `w` by `l`, its front toward +z. */
export function grandBarn(
  k: PropKit,
  w: number,
  l: number,
  eave: number,
  [wall, deep, leaf]: BarnPaint = RED,
) {
  const half = w / 2,
    knee = half * 0.62,
    kneeY = eave + half * 0.62,
    ridge = eave + half * 0.95,
    z = l / 2;
  const roofline = (x: number) => {
    const a = Math.abs(x);
    return a > knee
      ? kneeY + ((eave - kneeY) * (a - knee)) / (half - knee)
      : ridge + ((kneeY - ridge) * a) / knee;
  };
  // A foot of field stones.
  for (let i = 0; i < Math.round(w / 0.7); i++)
    k.box(-half + (i + 0.5) * 0.7, 0.24, z, 0.66, 0.56, 0.4, {
      color: STONE,
      vary: 0.24,
      bevel: 0.12,
      made: 'stone',
    });
  k.box(0, eave / 2, -0.15, w - 0.2, eave, l - 0.1, { color: deep, made: 'plain' });
  k.prism(
    [
      [-half + 0.1, eave],
      [half - 0.1, eave],
      [knee, kneeY - 0.05],
      [0, ridge - 0.05],
      [-knee, kneeY - 0.05],
    ],
    -z,
    z - 0.14,
    { color: deep, made: 'plain' },
  );
  const doorW = w * 0.19,
    doorH = eave * 0.76;
  boards(k, -half, -doorW, z, 0.4, roofline, wall);
  boards(k, doorW, half, z, 0.4, roofline, wall);
  boards(k, -doorW, doorW, z, doorH, roofline, wall);
  for (const s of [-1, 1]) {
    k.group(s * half, 0, 0, (s * Math.PI) / 2, () => boards(k, -z, z, 0, 0.1, () => eave, wall));
    k.box(s * half, eave / 2, z + 0.04, 0.4, eave, 0.3, {
      color: CREAM,
      made: 'painted',
      bevel: 0.04,
    });
  }
  // A band across the front, and one under the loft.
  for (const [y, reach] of [
    [eave, half],
    [kneeY, knee],
  ])
    k.box(0, y, z + 0.09, reach * 2, 0.24, 0.12, { color: CREAM, made: 'painted', bevel: 0.03 });
  // Sheets of tin in courses, with standing seams and a board along the verge.
  const slab = (x0: number, y0: number, x1: number, y1: number) => {
    const run = Math.hypot(x1 - x0, y1 - y0),
      tilt = Math.atan2(y1 - y0, x1 - x0);
    k.group(
      (x0 + x1) / 2,
      (y0 + y1) / 2 + 0.14,
      0.25,
      0,
      () => {
        const sheets = Math.round((l + 1.2) / 1.05);
        for (let i = 0; i < sheets; i++) {
          const at = -(l + 1.2) / 2 + ((i + 0.5) * (l + 1.2)) / sheets;
          k.box(0, 0, at, run + 0.12, 0.12, (l + 1.2) / sheets - 0.02, {
            color: TIN,
            made: 'tin',
            vary: 0.16,
            grain: 0,
          });
          k.box(0, 0.09, at + 0.5, run + 0.14, 0.12, 0.08, { color: '#7b9cab', made: 'plain' });
        }
        k.box(0, -0.06, l / 2 + 0.64, run + 0.2, 0.42, 0.16, {
          color: CREAM,
          made: 'painted',
          bevel: 0.04,
        });
      },
      0,
      tilt,
    );
  };
  slab(-half - 0.55, eave - 0.55, -knee, kneeY);
  slab(-knee, kneeY, 0, ridge);
  slab(0, ridge, knee, kneeY);
  slab(knee, kneeY, half + 0.55, eave - 0.55);
  // The way in: warm inside, both leaves slid aside on an iron rail.
  k.box(0, doorH / 2, z - 0.1, doorW * 2, doorH, 0.1, { color: '#4a2413', made: 'plain' });
  const lamp: [number, number, number] = [doorW * 0.12, doorH * 0.72, z],
    lit = lamplight(lamp, { dim: '#3d1c12', warm: '#ffb45c', reach: doorW * 0.62 }),
    planks = Math.round(doorW * 4);
  for (let i = 0; i < planks; i++)
    for (let n = 0; n < 9; n++) {
      const x = ((i + 0.5) / planks - 0.5) * doorW * 2,
        y = ((n + 0.5) / 9) * doorH;
      k.box(x, y, z - 0.05, (doorW * 2) / planks - 0.03, doorH / 9, 0.03, {
        color: lit(x, y, z, k.random()),
        made: 'plain',
        bevel: 0,
      });
    }
  // The lamp on its cord, and a loft beam and a ladder in front of the light.
  k.box(lamp[0], (lamp[1] + doorH) / 2, z, 0.05, doorH - lamp[1], 0.03, { color: INK });
  k.ball(lamp[0], lamp[1], z, 0.2, { color: '#fff3c8', made: 'plain' });
  for (const x of [-0.62, -0.42])
    k.box(x * doorW, doorH * 0.46, z, 0.09, doorH * 0.92, 0.05, { color: '#3a1c10' });
  for (let y = 0.3; y < doorH * 0.9; y += 0.42)
    k.box(-0.52 * doorW, y, z + 0.01, 0.2 * doorW, 0.07, 0.04, { color: '#3a1c10' });
  for (let i = 0; i < 5; i++)
    bale(k, (i - 2) * 1.1 * (doorW / 2.8), (i % 2) * 0.8, z - 0.06, 1.05, 0.8, 0.3);
  k.box(0, doorH + 0.24, z + 0.24, doorW * 5.4, 0.16, 0.12, { color: INK, made: 'metal' });
  for (const s of [-1, 1])
    k.group(s * doorW * 1.62, 0.1, z + 0.24, 0, () => {
      boards(k, -doorW / 2, doorW / 2, 0, 0, () => doorH, leaf);
      const trim = { color: CREAM, made: 'painted' as const, bevel: 0.03 };
      for (const y of [0.16, doorH / 2, doorH - 0.16]) k.box(0, y, 0.08, doorW, 0.28, 0.1, trim);
      for (const x of [-1, 1])
        k.box(x * (doorW / 2 - 0.14), doorH / 2, 0.08, 0.28, doorH, 0.1, trim);
      for (const y of [0.16, doorH / 2])
        for (const way of [-1, 1])
          k.beam(
            [-way * (doorW / 2 - 0.2), y + 0.1, 0.07],
            [way * (doorW / 2 - 0.2), y + doorH / 2 - 0.26, 0.07],
            0.08,
            { ...trim, tall: 0.22 },
          );
      for (const x of [-0.6, 0.6]) {
        k.box((x * doorW) / 2, doorH + 0.02, 0.1, 0.12, 0.4, 0.06, { color: INK, made: 'metal' });
        k.tube((x * doorW) / 2, doorH + 0.2, 0.12, 0.13, 0.13, 0.08, {
          color: INK,
          rx: Math.PI / 2,
          sides: 14,
          made: 'metal',
        });
      }
    });
  // Hay loft: a hatch with its flaps open, a beam above it, a bale on the hook.
  const loft = eave + half * 0.36;
  k.box(0, loft, z + 0.05, 2.5, 2.3, 0.14, { color: CREAM, made: 'painted', bevel: 0.04 });
  k.box(0, loft, z + 0.1, 2, 1.8, 0.1, { color: '#41200f', made: 'plain' });
  bale(k, -0.45, loft - 0.88, z + 0.1, 1, 0.7, 0.5);
  bale(k, 0.5, loft - 0.88, z + 0.06, 1, 0.7, 0.5, 0.1);
  for (const s of [-1, 1])
    k.group(s * 1.22, loft, z + 0.12, s * 0.42 + (s > 0 ? 0 : Math.PI), () => {
      k.box(0.5, 0, 0, 1, 1.8, 0.1, { color: leaf, made: 'painted', bevel: 0.02 });
      for (const y of [-0.7, 0.7])
        k.box(0.5, y, 0.06, 1, 0.16, 0.06, { color: CREAM, made: 'painted' });
    });
  k.box(0, ridge - 0.75, z + 0.8, 0.26, 0.28, 2.2, { color: WOOD, bevel: 0.04, made: 'wood' });
  k.beam([0, ridge - 1.6, z + 0.1], [0, ridge - 0.9, z + 1.3], 0.16, { color: WOOD, made: 'wood' });
  k.tube(0, ridge - 1.05, z + 1.6, 0.2, 0.2, 0.12, { color: INK, rz: Math.PI / 2, sides: 16 });
  k.box(0, ridge - 1.8, z + 1.6, 0.05, 1.4, 0.05, { color: '#d9c08c', made: 'plain' });
  bale(k, 0, ridge - 3.1, z + 1.6, 1.2, 0.66, 0.7, 0.4);
  for (const s of [-1, 1]) {
    barnWindow(k, s * half * 0.66, eave * 0.52 + 0.5, z + 0.06, 0.9, 1.1);
    barnWindow(k, s * half * 0.5, eave + half * 0.26, z + 0.06, 0.9, 1);
    gooseneck(k, s * half * 0.36, eave + 0.3, z + 0.1);
  }
  // Under the ridge a painted star in a ring, as on many a barn.
  k.group(0, ridge - 1.7 - half * 0.02, z + 0.05, 0, () => {
    k.tube(0, 1, 0, 0.62, 0.62, 0.08, { color: CREAM, rx: Math.PI / 2, sides: 28, made: 'plain' });
    k.tube(0, 1, 0.04, 0.5, 0.5, 0.06, {
      color: '#2f7f8d',
      rx: Math.PI / 2,
      sides: 28,
      made: 'plain',
    });
    const star: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const [a, r] = [(i / 10) * Math.PI * 2, i % 2 ? 0.17 : 0.42];
      star.push([Math.sin(a) * r, 1 + Math.cos(a) * r]);
    }
    for (let i = 0; i < 10; i++)
      k.prism([[0, 1], star[(i + 1) % 10], star[i]], 0.06, 0.1, {
        color: i % 2 ? '#ffd45c' : '#f0b13a',
        made: 'plain',
      });
  });
  // Cupolas, the middle one with a cockerel on top.
  for (const [at, s] of [
    [z * 0.55, 1],
    [-z * 0.4, 0.8],
  ]) {
    k.group(0, ridge, at, 0, () => {
      k.box(0, 0.5 * s, 0, 1.7 * s, 1.5 * s, 1.7 * s, {
        color: CREAM,
        made: 'painted',
        bevel: 0.04,
      });
      for (let i = 0; i < 5; i++)
        for (const turn of [0, Math.PI / 2])
          k.group(0, 0.36 * s + i * 0.17 * s, 0, turn, () =>
            k.box(0, 0, 0, 1.2 * s, 0.09, 1.78 * s, { color: '#a08a64', made: 'plain', rx: 0.05 }),
          );
      k.tube(0, 1.7 * s, 0, 0.12, 1.45 * s, 0.95 * s, {
        color: TIN,
        sides: 4,
        ry: Math.PI / 4,
        made: 'tin',
      });
    });
    if (s < 1) continue;
    k.box(0, ridge + 2.7, at, 0.07, 1.4, 0.07, { color: INK, made: 'plain' });
    k.box(0, ridge + 2.75, at, 1.3, 0.06, 0.06, { color: INK, made: 'plain' });
    k.prism(
      [
        [-0.75, ridge + 3.35],
        [-0.2, ridge + 3.25],
        [0.3, ridge + 3.25],
        [0.52, ridge + 3.7],
        [0.75, ridge + 3.95],
        [0.45, ridge + 4.05],
        [0.2, ridge + 3.6],
        [-0.3, ridge + 3.6],
        [-0.55, ridge + 4],
        [-0.85, ridge + 3.8],
      ],
      at - 0.04,
      at + 0.04,
      { color: AMBER, made: 'plain' },
    );
  }
}

/** A white ranch fence along x: posts with caps, boards that have warped and lost some paint. */
function ranchFence(k: PropKit, from: number, to: number, z: number) {
  const bays = Math.max(1, Math.round((to - from) / 2.6)),
    step = (to - from) / bays;
  for (let i = 0; i <= bays; i++) {
    const x = from + step * i,
      lean = (k.random() - 0.5) * 0.05;
    k.group(
      x,
      0,
      z,
      0,
      () => {
        k.box(0, 0.62, 0, 0.24, 1.46, 0.24, { color: '#e9dfc6', made: 'painted', bevel: 0.035 });
        k.box(0, 1.38, 0, 0.34, 0.08, 0.34, { color: '#e9dfc6', made: 'painted', bevel: 0.03 });
        k.tube(0, 1.5, 0, 0.02, 0.2, 0.17, {
          color: '#e9dfc6',
          sides: 4,
          ry: Math.PI / 4,
          made: 'painted',
        });
        for (const y of [0.32, 0.72, 1.12])
          for (const u of [-0.05, 0.05])
            k.ball(u, y, 0.2, 0.018, { color: '#6d6a60', made: 'plain' });
      },
      0,
      lean,
    );
    if (i === bays) continue;
    for (const y of [0.32, 0.72, 1.12])
      k.box(x + step / 2, y + (k.random() - 0.5) * 0.03, z + 0.15, step - 0.02, 0.19, 0.06, {
        color: '#efe6cf',
        vary: 0.12,
        made: 'painted',
        bevel: 0.015,
        rz: (k.random() - 0.5) * 0.014,
        ry: (k.random() - 0.5) * 0.012,
      });
  }
}

/** A pump on a tower, its wheel of tin blades turned to the wind. */
function windPump(k: PropKit, h: number) {
  const steel = { color: '#8d9a9c', made: 'metal' as const };
  const legs = (y: number) => 1.5 - (y / h) * 1.1;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      k.beam([sx * legs(0), 0, sz * legs(0)], [sx * legs(h), h, sz * legs(h)], 0.14, steel);
  for (let y = 0.8, i = 0; y < h - 0.6; y += 1.5, i++)
    for (const turn of [0, 1, 2, 3])
      k.group(0, 0, 0, (turn * Math.PI) / 2, () => {
        const [a, b] = [legs(y), legs(y + 1.4)];
        k.beam([-a, y, a], [a, y, a], 0.08, steel);
        k.beam([i % 2 ? -a : a, y, a], [i % 2 ? b : -b, y + 1.4, b], 0.05, steel);
      });
  k.box(0, h, 0, 1.3, 0.12, 1.3, { color: WOOD, made: 'wood' });
  k.group(0, h + 0.9, 0.7, 0, () => {
    k.tube(0, 0, -0.5, 0.26, 0.26, 1, { color: INK, rx: Math.PI / 2, sides: 16, made: 'metal' });
    k.ring(0, 0, 0, 1.1, 0.04, steel);
    k.ring(0, 0, 0, 2.1, 0.05, steel);
    for (let i = 0; i < 18; i++)
      k.group(
        0,
        0,
        0,
        0,
        () =>
          k.box(0, 1.55, 0, 0.42, 1.25, 0.04, {
            color: i % 6 ? '#dfe3da' : '#d9482f',
            made: 'painted',
            ry: 0.45,
          }),
        0,
        (i * Math.PI) / 9,
      );
  });
  k.beam([0, h + 0.9, -0.2], [0, h + 0.9, -2.2], 0.08, steel);
  k.box(0, h + 0.95, -2.7, 0.06, 1.3, 1.7, { color: '#d9482f', made: 'painted' });
}

/** The workshop: a sawtooth roof with glass to the north and two gates for big machines. */
function workshop(k: PropKit, w: number, l: number, h: number) {
  const z = l / 2,
    wall = '#8fb3bb',
    ribs = Math.round(w / 0.42);
  for (let i = 0; i < Math.round(w / 1.2); i++)
    k.box(-w / 2 + (i + 0.5) * 1.2, 0.5, z - 0.1, 1.17, 1, 0.5, {
      color: CONCRETE,
      vary: 0.12,
      made: 'stone',
      bevel: 0.05,
    });
  k.box(0, h / 2, 0, w, h, l, { color: wall, made: 'plain' });
  for (let i = 0; i < ribs; i++)
    k.box(-w / 2 + ((i + 0.5) * w) / ribs, h / 2 + 0.5, z, (w / ribs) * 0.5, h - 1, 0.16, {
      color: wall,
      vary: 0.1,
      made: 'metal',
      bevel: 0.03,
    });
  const teeth = 4,
    tooth = w / teeth;
  for (let i = 0; i < teeth; i++) {
    const x = -w / 2 + i * tooth;
    k.prism(
      [
        [x, h],
        [x + tooth, h],
        [x + tooth, h + 0.4],
        [x + 0.1, h + 2.6],
        [x, h + 2.6],
      ],
      -z,
      z,
      { color: '#7298a4', made: 'plain' },
    );
    k.beam([x, h + 2.75, z + 0.1], [x + tooth, h + 0.5, z + 0.1], 0.2, {
      color: CREAM,
      tall: 0.3,
      made: 'painted',
    });
    for (let r = 0; r < Math.round(l / 1.1); r++)
      k.beam([x, h + 2.72, z - 0.5 - r * 1.1], [x + tooth, h + 0.48, z - 0.5 - r * 1.1], 0.98, {
        color: TIN,
        tall: 0.1,
        vary: 0.14,
        made: 'tin',
      });
    // A round fan in every gable.
    k.tube(x + tooth * 0.24, h + 1.1, z + 0.05, 0.62, 0.62, 0.16, {
      color: INK,
      rx: Math.PI / 2,
      sides: 24,
      made: 'metal',
    });
    for (let b = 0; b < 4; b++)
      k.box(x + tooth * 0.24, h + 1.1, z + 0.15, 1.06, 0.2, 0.03, {
        color: '#a9b6b8',
        rz: (b * Math.PI) / 4 + 0.2,
        made: 'plain',
      });
  }
  k.box(0, h, z + 0.06, w + 0.4, 0.42, 0.3, { color: CREAM, made: 'painted', bevel: 0.05 });
  for (const [n, x] of [
    [0, -w * 0.25],
    [1, w * 0.25],
  ]) {
    const [gw, gh] = [w * 0.34, h * 0.74];
    k.box(x, gh / 2, z + 0.1, gw + 0.8, gh + 0.4, 0.24, {
      color: AMBER,
      made: 'painted',
      bevel: 0.05,
    });
    for (let i = 0; i < 9; i++)
      k.box(x, ((i + 0.5) * gh) / 9, z + 0.24, gw, gh / 9 - 0.05, 0.1, {
        color: n ? '#4e8291' : '#4a7c8b',
        vary: 0.1,
        made: 'painted',
        bevel: 0.05,
      });
    for (let i = 0; i < 5; i++)
      k.box(x + (i - 2) * gw * 0.18, gh * 0.72, z + 0.3, gw * 0.13, gh / 9 - 0.14, 0.04, {
        color: '#ffe2a0',
        made: 'plain',
      });
    // Hazard stripes up both jambs.
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++)
        k.box(x + s * (gw / 2 + 0.21), 0.3 + i * 0.44, z + 0.24, 0.34, 0.2, 0.06, {
          color: INK,
          rz: 0.5,
          made: 'plain',
        });
    gooseneck(k, x - gw * 0.3, gh + 0.5, z + 0.1);
    gooseneck(k, x + gw * 0.3, gh + 0.5, z + 0.1);
  }
  // Between the gates: a door, a gear on a board, pipes down from the gutter.
  k.box(0, 1.3, z + 0.12, 1.4, 2.6, 0.16, { color: CREAM, made: 'painted', bevel: 0.03 });
  k.box(0, 1.25, z + 0.2, 1.1, 2.3, 0.08, { color: TILE, made: 'painted' });
  k.box(0, 1.8, z + 0.25, 0.7, 0.6, 0.04, { color: GLASS, made: 'plain' });
  k.group(0, h * 0.72, z + 0.2, 0, () => {
    k.tube(0, 0, 0, 1.25, 1.25, 0.14, { color: INK, rx: Math.PI / 2, sides: 32, made: 'metal' });
    for (let i = 0; i < 10; i++)
      k.group(
        0,
        0,
        0.1,
        0,
        () => k.box(0, 0.86, 0, 0.3, 0.34, 0.1, { color: AMBER, made: 'plain', bevel: 0.03 }),
        0,
        (i * Math.PI) / 5,
      );
    k.tube(0, 0, 0.1, 0.78, 0.78, 0.1, { color: AMBER, rx: Math.PI / 2, sides: 28, made: 'plain' });
    k.tube(0, 0, 0.14, 0.42, 0.42, 0.1, {
      color: '#ef3b45',
      rx: Math.PI / 2,
      sides: 24,
      made: 'plain',
    });
    k.box(0, -0.48, 0.14, 0.16, 0.14, 0.1, { color: '#ef3b45', rz: 0.78, made: 'plain' });
  });
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3])
    k.tube(x, h / 2, z + 0.24, 0.12, 0.12, h, { color: CREAM, sides: 12, made: 'plain' });
}

/** Blocks of concrete with a painted top, some of them chipped or tagged. */
function roadBlock(k: PropKit, x: number, z: number, i: number) {
  k.group(x, 0, z, (k.random() - 0.5) * 0.05, () => {
    k.group(0, 0, 0, Math.PI / 2, () =>
      k.prism(
        [
          [-0.42, 0],
          [0.42, 0],
          [0.36, 0.22],
          [0.16, 0.44],
          [0.12, 1],
          [-0.12, 1],
          [-0.16, 0.44],
          [-0.36, 0.22],
        ],
        -1.5,
        1.5,
        { color: '#c9c1ae', vary: 0.1, made: 'stone' },
      ),
    );
    for (let s = 0; s < 6; s++)
      k.box(-1.25 + s * 0.5, 0.84, 0, 0.27, 0.27, 0.275, {
        color: s % 2 ? INK : AMBER,
        made: 'painted',
      });
    for (const s of [-1, 1])
      k.box(s * 0.9, 0.12, 0.37, 0.34, 0.16, 0.12, { color: '#5d625f', made: 'plain' });
    if (i % 5 === 2) {
      k.box(0.7, 1.12, 0, 0.1, 0.28, 0.1, { color: INK, made: 'plain' });
      k.tube(0.7, 1.32, 0, 0.13, 0.16, 0.22, { color: '#ff8a2a', sides: 14, made: 'plain' });
    }
  });
}
function cone(k: PropKit, x: number, z: number) {
  k.box(x, 0.04, z, 0.62, 0.08, 0.62, { color: INK, made: 'plain', bevel: 0.03 });
  k.tube(x, 0.46, z, 0.05, 0.23, 0.8, { color: '#ff7a22', sides: 20, made: 'plain' });
  k.tube(x, 0.5, z, 0.115, 0.165, 0.2, { color: '#fff8e8', sides: 20, made: 'plain' });
}
function pipeStack(k: PropKit) {
  for (const [x, y] of [
    [-1.1, 0.5],
    [0, 0.5],
    [1.1, 0.5],
    [-0.55, 1.42],
    [0.55, 1.42],
    [0, 2.34],
  ]) {
    k.tube(x, y, 0, 0.5, 0.5, 5, {
      color: '#c9c1ae',
      vary: 0.14,
      rx: Math.PI / 2,
      sides: 24,
      made: 'stone',
    });
    k.ring(x, y, 2.5, 0.44, 0.07, { color: '#d8d1c0', made: 'stone' });
    k.tube(x, y, 0, 0.38, 0.38, 5.04, {
      color: '#3d4446',
      rx: Math.PI / 2,
      sides: 24,
      made: 'plain',
    });
  }
}

const GREENS = ['#6fae45', '#5aa04a', '#8fbf48', '#7cb84a'];
/** Everything that stands still on the set, and what grows there. */
export function buildStage(
  kind: ArenaKind,
  finale: boolean,
  edge: number,
  land: (x: number, z: number) => number,
) {
  const k = new PropKit(41);
  const on = (x: number, z: number, turn: number, build: () => void) =>
    k.group(x, land(x, z) - 0.2, z, turn, build);
  const grow = (x: number, z: number, s: number, shape: PlantKind, tint: number) =>
    k.plant(x, land(x, z) - 0.12, z, s, shape, {
      color: shape === 'pine' ? '#4f9660' : GREENS[tint % 4],
      ry: k.random() * 6,
    });
  if (kind === 'barn') {
    if (finale) {
      on(-4.6, edge - 21, 0.16, () => grandBarn(k, 17, 16, 6.4));
      on(0, 0, 0, () => {
        silo(k, -17, edge - 20, 2.5, 11, '#ece6d4', '#5d7f90');
        silo(k, -22.6, edge - 22, 2.1, 8.6, '#ece6d4', '#b9573f');
      });
      on(18, edge - 15, -0.35, () => windPump(k, 8.5));
      on(31, edge - 34, -0.5, () =>
        house(k, {
          w: 12,
          d: 8.5,
          h: 5.6,
          wall: '#f0e3c2',
          roof: '#5a6f80',
          porch: true,
          shutters: '#2f7f8d',
          dormers: [-3, 3],
          smoke: true,
        }),
      );
      ranchFence(k, 3, 47, edge);
      ranchFence(k, -52, -8, edge);
    } else {
      on(-11.5, edge - 46, 0.42, () => grandBarn(k, 15, 17, 5.6, TEAL));
      on(0, 0, 0, () => {
        silo(k, -0.6, edge - 50, 2.3, 10.5, '#ece6d4', '#5d7f90');
        silo(k, 4.6, edge - 52, 2, 8, '#ece6d4', '#b9573f');
      });
      on(15.5, edge - 32, -0.3, () => windPump(k, 8.5));
      on(-52, edge - 92, 0.5, () =>
        house(k, {
          w: 12,
          d: 8.5,
          h: 5.6,
          wall: '#f0e3c2',
          roof: '#b9573f',
          porch: true,
          shutters: '#2f7f8d',
          smoke: true,
        }),
      );
      on(-86, edge - 128, 0.4, () => church(k));
      on(-96, edge - 122, 0.2, () =>
        house(k, { w: 10, d: 8, h: 5.4, wall: '#e6c9a0', roof: '#b9573f' }),
      );
      on(-74, edge - 124, 0.7, () =>
        house(k, { w: 9, d: 7.5, h: 3.2, wall: '#f3e7cb', roof: '#5a6f80' }),
      );
      // The mill on its rise, and the pride of the county parked behind the fence.
      on(-41, edge - 74, 0.5, () => crookedMill(k, 1.25));
      on(-18.6, edge - 13, 0.36, () => countyDuck(k, 0.66));
      ranchFence(k, -52, 44, edge);
      for (const [x, y, z, turn] of [
        [-11.9, 0, -8.2, -0.2],
        [-13.8, 0, -8.7, 0.12],
        [-12.9, 0.86, -8.4, -0.05],
      ])
        bale(k, x, y, z, 1.7, 0.86, 0.95, turn);
      // What has come loose lies in drifts at their foot.
      for (const [x, z, wide] of [
        [-11.0, -7.7, 1.5],
        [-13.0, -7.9, 2.2],
        [-14.9, -8.3, 1.2],
        [-10.0, -8.6, 0.9],
      ]) {
        k.mound(x, -0.01, z, wide * 0.42, 0.09, { color: '#dcb865', made: 'straw' });
        k.stalks(x, 0.05, z, wide * 1.7, 0.08, 0.9, 60, 0.24, { color: '#ecd08a', vary: 0.3 });
      }
      for (const [x, z, turn] of [
        [-31, -26, 0.5],
        [-24.5, -33, 1.2],
        [-41, -38, 0.1],
      ])
        on(x, edge + z, 0, () => rollBale(k, 0, 0.14, 0, 0.95, 1.6, turn));
    }
    for (const [x, y, z, turn] of [
      [9.6, 0, -9.4, 0.25],
      [11.3, 0, -9.7, -0.1],
      [10.4, 0.86, -9.5, 0.1],
      [12.9, 0, -8.6, 0.7],
    ])
      bale(k, x, y, z, 1.7, 0.86, 0.95, turn);
    // Sunflowers and shrubs that lean on the fence.
    for (let i = 0; i < 46; i++) {
      const x = -50 + i * 2.1 + k.random() * 1.6;
      if (finale && x > -9 && x < 4) continue;
      const behind = edge - 0.7 - k.random() * 1.6;
      if (i % 5 === 1) grow(x, behind - 0.6, 0.62 + k.random() * 0.4, 'bush', i);
      else if (i % 3 === 0)
        k.plant(x, -0.12, behind, 1.05 + k.random() * 0.35, 'sunflower', {
          color: '#7fb13f',
          ry: k.random() * 0.8 - 0.4,
        });
    }
  } else {
    if (finale) {
      on(-6, edge - 19, 0.12, () => workshop(k, 21, 13, 7));
      on(14.5, edge - 21, 0.35, () => skyCrane(k, 18, 15, AMBER));
      on(27, edge - 38, -0.3, () => risingTower(k, 12, 8, 4, '#e0813a'));
      container(k, 17, 0, edge - 4, 6.1, '#d9482f', 0.1);
      container(k, 17.4, 2.56, edge - 4.1, 6.1, '#2f8597', 0.04);
      container(k, 24.5, 0, edge - 5, 6.1, '#e58a2c', -0.1);
      container(k, -19.5, 0, edge - 4.6, 6.1, '#2f8597', 0.14);
      container(k, -26.6, 0, edge - 5.4, 6.1, '#e58a2c', -0.05);
    } else {
      on(-9, edge - 30, 0.4, () => workshop(k, 19, 14, 6.4));
      on(8, edge - 26, 0.5, () => skyCrane(k, 15, 14, AMBER));
      container(k, 13.5, 0, edge - 4, 6.1, '#2f8597', 0.16);
      container(k, 13.8, 2.56, edge - 4.1, 6.1, '#d9482f', 0.1);
      container(k, 21, 0, edge - 5.5, 6.1, '#e58a2c', -0.06);
      on(5.2, edge - 4, 0.35, () => pipeStack(k));
    }
    for (let i = 0; i < 27; i++) roadBlock(k, -46 + i * 3.4, edge, i);
    for (const [x, z] of [
      [8.8, -8.6],
      [10.6, -8.2],
      [-6.2, -9.4],
    ])
      cone(k, x, z);
    for (let i = 0; i < 18; i++)
      grow(
        -48 + i * 5.4 + k.random() * 2,
        edge - 1.6 - k.random() * 2,
        0.6 + k.random() * 0.4,
        'bush',
        i,
      );
    // Lane paint, worn thin where wheels cross it.
    for (const z of [-6.4, 4.4])
      for (let i = 0; i < 30; i++)
        if (k.random() < 0.94)
          k.box(-45 + i * 3 + 1.5, 0.006, z, 2.97, 0.012, 0.16, {
            color: '#f7c743',
            made: 'painted',
          });
    for (let i = 0; i < 22; i++)
      k.box(-42 + i * 4, 0.006, -1, 1.9, 0.012, 0.13, { color: '#f5efdc', made: 'painted' });
  }
  return { kit: k, grow };
}
