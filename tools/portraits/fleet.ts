import { ExtrudeGeometry, TorusGeometry } from 'three';
import { VEHICLES, type VehicleKind } from '../../src/sim/data';
import { Hero, rounded, smooth, type Pair, type Place, type Vec } from './kit';
import {
  cab,
  CREAM,
  GOLD,
  grille,
  hazard,
  INK,
  lamp,
  PALE,
  ram,
  SIDES,
  stack,
  STEEL,
  tracks,
  wheel,
} from './parts';

/**
 * The toy fleet as its unit cards show it: the paint, roof and tool of every machine as in
 * `src/render/toy-fleet.ts`, on a squat body and with the tool drawn far too large. The nose
 * points along z, the left side along x, the ground is y = 0; units are about a metre.
 */
type Build = (h: Hero, hue: string) => void;

/** Fenders over wheels at `z`, `long` from end to end. */
function fender(h: Hero, x: number, y: number, z: number, long: number, wide: number, hue: string) {
  const [a, b] = [z - long / 2, z + long / 2];
  for (const side of SIDES)
    h.plate(
      side * x,
      wide,
      [
        [a - 0.12, y - 0.36],
        [a + 0.12, y],
        [b - 0.12, y],
        [b + 0.14, y - 0.36],
        [b + 0.02, y - 0.42],
        [b - 0.2, y - 0.17],
        [a + 0.2, y - 0.17],
        [a, y - 0.42],
      ],
      hue,
      { round: 0.12, bevel: 0.06 },
    );
}

/** The cutting table with its reel, `w` to either side. */
function header(h: Hero, hue: string, w: number, at: Vec) {
  h.in({ at }, () => {
    h.box([0, 0.2, -0.5], [1.0, 0.7, 0.7], INK);
    h.plate(
      0,
      w * 2,
      [
        [-0.4, -0.52],
        [-0.4, 0.6],
        [-0.12, 0.68],
        [-0.14, -0.3],
        [0.1, -0.44],
        [0.1, -0.56],
      ],
      hue,
      { round: 0.08 },
    );
    h.box([0, -0.52, 0.5], [w * 2, 0.12, 1.0], INK, { round: 0.04 });
    h.box([0, -0.5, 1.0], [w * 2 - 0.1, 0.16, 0.24], CREAM, { round: 0.05 });
    h.one(() => {
      const teeth = Math.round(w * 5.05);
      for (let i = 0; i < teeth; i++)
        h.add(
          new ExtrudeGeometry(
            rounded(
              [
                [-0.14, 0],
                [0.14, 0],
                [0.03, 0.34],
                [-0.03, 0.34],
              ],
              0.03,
            ),
            { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 },
          ),
          PALE,
          'metal',
          { at: [(i - (teeth - 1) / 2) * 0.37, -0.48, 1.08], turn: [0, Math.PI / 2, 0] },
        );
    });
    for (const side of SIDES) {
      h.plate(
        side * (w + 0.06),
        0.26,
        [
          [-0.44, -0.6],
          [-0.44, 0.52],
          [0.0, 0.84],
          [0.72, 0.6],
          [1.42, -0.3],
          [1.34, -0.6],
        ],
        hue,
        { round: 0.14, bevel: 0.07 },
      );
      h.rod([side * (w + 0.1), 0.26, 0.46], [side * (w + 0.26), 0.26, 0.46], 0.26, GOLD);
      h.rod([side * (w + 0.1), 0.26, 0.46], [side * (w + 0.32), 0.26, 0.46], 0.11, INK);
    }
    h.in({ at: [0, 0.28, 0.46], turn: [0, 0.18, 0] }, () => {
      h.rod([-w, 0, 0], [w, 0, 0], 0.13, INK);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2,
          [s, c] = [Math.sin(a), Math.cos(a)];
        for (const x of [-0.68 * w, 0, 0.68 * w])
          h.box([x, s * 0.28, c * 0.28], [0.1, 0.12, 0.6], STEEL, { turn: [0, -a, 0] });
        h.box([0, s * 0.58, c * 0.58], [w * 2 - 0.24, 0.17, 0.17], i % 2 ? CREAM : GOLD, {
          round: 0.06,
          turn: [0, -a, 0],
        });
      }
    });
  });
}

const harvester: Build = (h, hue) => {
  for (const side of SIDES) {
    wheel(h, [side * 1.0, 0.8, 0.3], 0.8, 0.6, hue);
    wheel(h, [side * 0.92, 0.54, -1.42], 0.54, 0.44, hue);
  }
  h.box([0, 0.86, -0.4], [1.3, 0.42, 2.7], INK);
  h.plate(
    0,
    1.46,
    [
      [-1.95, 1.0],
      [-1.95, 1.72],
      [-1.5, 2.0],
      [0.28, 2.0],
      [1.2, 1.42],
      [1.3, 0.92],
    ],
    hue,
    { round: 0.16, bevel: 0.12 },
  );
  grille(h, [0, 1.74, 0.75], [0.98, 0.84], 5, [0, -Math.PI / 2 + 0.56, 0]);
  fender(h, 1.02, 1.78, 0.32, 1.6, 0.62, hue);
  for (const side of SIDES) lamp(h, [side * 1.0, 1.62, 1.16], 0.15);
  grille(h, [0.75, 1.5, -1.2], [0.86, 0.44], 3, [Math.PI / 2, 0, 0]);
  cab(h, [-0.06, 1.9, -0.52], hue, { width: 1.4 });
  // The unloading auger, swung out behind.
  h.rod([0.5, 1.9, -1.45], [0.5, 2.3, -1.45], 0.24, INK);
  h.rod([0.5, 2.3, -1.3], [0.98, 2.78, -2.4], 0.2, hue);
  h.rod([0.9, 2.7, -2.22], [1.02, 2.82, -2.5], 0.26, INK);
  header(h, hue, 1.78, [0, 0.74, 1.95]);
};

const WATER = '#2fb4ff';
/** Half the outline of a falling drop, from the bottom up. */
const DROP = smooth([
  [0, -0.17],
  [0.1, -0.14],
  [0.17, -0.03],
  [0.13, 0.12],
  [0.05, 0.25],
  [0, 0.36],
]);
/** A fat cream barrel in two hoops, a drop on its front end. */
function barrel(h: Hero, hue: string, at: Vec) {
  h.in({ at }, () => {
    h.turned(
      [0, 0, 0],
      [
        [0, -0.86],
        [0.45, -0.85],
        [0.66, -0.8],
        [0.78, -0.66],
        [0.83, -0.4],
        [0.84, 0],
        [0.83, 0.4],
        [0.78, 0.66],
        [0.66, 0.8],
        [0.45, 0.85],
        [0, 0.86],
      ],
      CREAM,
      'paint',
      undefined,
      3,
    );
    for (const z of [-0.36, 0.36])
      h.turned(
        [0, 0, z],
        [
          [0.78, -0.13],
          [0.87, -0.12],
          [0.89, 0],
          [0.87, 0.12],
          [0.78, 0.13],
        ],
        hue,
      );
    h.rod([0, 0.76, 0], [0, 0.96, 0], 0.27, INK);
    h.rod([0, 0.94, 0], [0, 1.03, 0], 0.2, GOLD);
    // What is in it, as a flat badge on the front end.
    const badge = new ExtrudeGeometry(
      rounded([...DROP.slice(1), ...DROP.map(([r, y]): Pair => [-r, y]).reverse()].slice(0, -1), 0),
      { depth: 0.03, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 },
    );
    h.add(badge, WATER, 'paint', { at: [0, -0.1, 0.85], scale: [1.9, 1.9, 1] });
    for (const side of SIDES) h.box([side * 0.5, -0.72, 0], [0.24, 0.4, 1.1], INK);
  });
}

/** The bar with its brass nozzles, each with a falling drop. */
function sprayBar(h: Hero, hue: string, at: Vec, half: number, nozzles: number) {
  h.in({ at }, () => {
    for (const side of SIDES) {
      h.box([side * 0.42, 0.02, -0.34], [0.18, 0.18, 0.7], INK);
      h.in({ turn: [side * 0.06, 0, side * 0.07] }, () => {
        h.box([side * (half / 2 + 0.02), 0, 0], [half + 0.04, 0.3, 0.28], hue, { round: 0.1 });
        h.box([side * half, 0, 0], [0.32, 0.54, 0.44], INK, { round: 0.12 });
        h.box([side * half * 0.28, 0.0, 0.13], [0.12, 0.34, 0.06], CREAM, { round: 0.03 });
        h.box([side * half * 0.73, 0.0, 0.13], [0.12, 0.34, 0.06], CREAM, { round: 0.03 });
      });
    }
    for (let i = 0; i < nozzles; i++) {
      const x = ((i / (nozzles - 1)) * 2 - 1) * (half - 0.4),
        lift = Math.abs(x) * 0.07;
      h.in({ at: [x, lift, 0.02] }, () => {
        h.rod([0, -0.08, 0], [0, -0.26, 0], 0.12, INK);
        h.rod([0, -0.2, 0], [0, -0.5, 0.03], 0.15, GOLD, 'paint', 0.25);
        h.turned([0, -0.84, 0.05], DROP, WATER, 'paint', [0, -Math.PI / 2, 0], 3);
      });
    }
  });
}

const sprayer: Build = (h, hue) => {
  for (const side of SIDES) {
    wheel(h, [side * 0.98, 0.64, 0.8], 0.64, 0.5, hue, -0.2);
    wheel(h, [side * 1.0, 0.78, -1.05], 0.78, 0.58, hue);
  }
  h.box([0, 0.78, -0.1], [1.2, 0.4, 2.7], INK);
  h.plate(
    0,
    1.42,
    [
      [-1.7, 0.95],
      [-1.7, 1.66],
      [-0.2, 1.66],
      [0.1, 1.34],
      [1.36, 1.3],
      [1.46, 0.86],
    ],
    hue,
    { round: 0.14, bevel: 0.1 },
  );
  fender(h, 1.0, 1.74, -1.05, 1.5, 0.6, hue);
  fender(h, 0.98, 1.44, 0.8, 1.2, 0.54, hue);
  cab(h, [0, 1.58, -0.72], hue, { width: 1.42, pane: 0.98 });
  stack(h, [-0.72, 1.6, -1.5], 1.2);
  barrel(h, hue, [0, 2.02, 0.78]);
  sprayBar(h, hue, [0, 1.16, 1.88], 2.2, 5);
};

/** The slewing deck excavator and crane have in common. */
function deck(h: Hero, hue: string) {
  h.box([0, 1.4, -0.2], [1.86, 0.56, 1.9], hue, { round: 0.14 });
  h.plate(
    0,
    1.84,
    [
      [-1.62, 1.12],
      [-1.62, 1.75],
      [-1.4, 2.0],
      [-0.86, 2.0],
      [-0.86, 1.12],
    ],
    INK,
    { round: 0.2, bevel: 0.12 },
  );
  hazard(h, [0.93, 1.42, -1.22], [0.6, 0.3], [Math.PI / 2, 0, 0], GOLD, 0.12);
  h.box([0.56, 1.76, -0.42], [0.66, 0.34, 0.86], hue, { round: 0.1 });
  grille(h, [0.92, 1.44, -0.35], [0.7, 0.34], 3, [Math.PI / 2, 0, 0]);
}

/** Boom, stick and bucket. */
function digger(h: Hero, hue: string, at: Vec) {
  h.in({ at }, () => {
    h.box([0, 0.05, 0.05], [0.66, 0.5, 0.6], INK);
    h.plate(
      0,
      0.5,
      [
        [-0.26, 0.1],
        [0.26, -0.2],
        [0.98, 1.12],
        [1.82, 1.56],
        [2.02, 1.92],
        [1.76, 2.28],
        [1.4, 2.22],
        [0.46, 1.72],
      ],
      hue,
      { round: 0.2, bevel: 0.08 },
    );
    h.plate(
      0,
      0.42,
      [
        [1.46, 2.2],
        [1.9, 2.52],
        [2.2, 2.3],
        [2.86, 0.66],
        [2.48, 0.46],
        [1.7, 1.66],
      ],
      // The stick a tone deeper than the boom, as on the floor.
      '#f08a16',
      { round: 0.16, bevel: 0.08 },
    );
    ram(h, [0.34, 0.15, 0.62], [0.34, 1.42, 1.3], 0.12, 0.55);
    ram(h, [0, 1.98, 0.62], [0, 2.44, 1.7], 0.12, 0.55);
    for (const [z, y, r] of [
      [1.72, 1.96, 0.26],
      [2.64, 0.62, 0.18],
      [0, 0.08, 0.24],
    ] as Vec[]) {
      h.rod([-0.36, y, z], [0.36, y, z], r, INK);
      h.rod([-0.4, y, z], [0.4, y, z], r * 0.5, PALE);
    }
    // The bucket: twice life size and open to the viewer, with a crown of teeth.
    h.in({ at: [0, 0.6, 2.7], turn: [0, 0.12, 0], scale: 1.02 }, () => {
      const wide = 1.6,
        shell = '#46537d';
      h.box([0, 0.1, -0.06], [0.66, 0.44, 0.44], INK);
      h.plate(
        0,
        wide - 0.1,
        [
          [-0.3, 0.22],
          [0.34, 0.26],
          [0.34, 0.12],
          [-0.08, 0.06],
          [-0.3, -0.5],
          [0.02, -0.98],
          [1.0, -1.0],
          [1.0, -1.14],
          [-0.06, -1.14],
          [-0.5, -0.56],
        ],
        shell,
        { round: 0.1, bevel: 0.02 },
      );
      for (const side of SIDES)
        h.plate(
          side * (wide / 2),
          0.18,
          [
            [-0.34, 0.28],
            [0.4, 0.32],
            [0.62, -0.34],
            [1.06, -0.98],
            [1.0, -1.16],
            [-0.08, -1.18],
            [-0.54, -0.58],
          ],
          shell,
          { round: 0.16, bevel: 0.07 },
        );
      h.box([0, 0.24, 0.32], [wide, 0.2, 0.2], hue, { round: 0.07 });
      for (const [y, z] of [
        [-0.08, -0.06],
        [-0.42, -0.24],
        [-0.82, 0.02],
      ])
        h.rod([wide / 2, y, z], [wide / 2 + 0.13, y, z], 0.075, PALE);
      h.box([0, -1.06, 1.0], [wide + 0.16, 0.2, 0.32], STEEL, { round: 0.07, finish: 'metal' });
      for (let i = 0; i < 4; i++)
        h.plate(
          (i - 1.5) * 0.45,
          0.27,
          [
            [1.0, -0.92],
            [1.0, -1.2],
            [1.5, -1.16],
            [1.6, -1.08],
            [1.5, -1.0],
          ],
          CREAM,
          { round: 0.06, bevel: 0.05 },
        );
    });
  });
}

const excavator: Build = (h, hue) => {
  tracks(h, hue);
  h.rod([0, 0.9, 0], [0, 1.16, 0], 0.74, STEEL, 'metal');
  h.in({ turn: [-0.34, 0, 0] }, () => {
    deck(h, hue);
    cab(h, [-0.44, 1.56, -0.14], hue, { width: 1.02, deep: 1.16, pane: 0.94 });
    stack(h, [0.7, 1.86, -0.72], 0.72, 0.09);
    digger(h, hue, [0.5, 1.5, 0.45]);
  });
};

/** A two-stage jib with block and hook. */
function hoist(h: Hero, hue: string, foot: Vec, lean: number, long: number, winch = true) {
  h.in({ at: foot, turn: [0, lean, 0] }, () => {
    h.box([0, 0.16, 0], [0.86, 0.62, 0.8], INK);
    h.box([0, long * 0.36, 0], [0.66, long * 0.6, 0.72], hue, { round: 0.1 });
    // Dark lattice panes along both visible faces.
    for (let i = 0; i < (h.plain ? 0 : 3); i++) {
      const y = long * (0.2 + i * 0.155);
      for (const side of SIDES)
        h.plate(
          side * 0.325,
          0.05,
          i % 2
            ? [
                [-0.22, y - 0.2],
                [0.22, y - 0.2],
                [0.22, y + 0.2],
              ]
            : [
                [-0.22, y - 0.2],
                [0.22, y - 0.2],
                [-0.22, y + 0.2],
              ],
          INK,
          { round: 0.05, bevel: 0.015 },
        );
    }
    h.box([0, long * 0.68, 0], [0.8, 0.3, 0.86], INK);
    h.box([0, long * 0.84, 0], [0.48, long * 0.34, 0.52], '#ffd45c', { round: 0.08 });
    for (const y of h.plain ? [] : [0.78, 0.88]) h.box([0, long * y, 0], [0.52, 0.12, 0.56], INK);
  });
  const head: Vec = [foot[0], foot[1] + long * Math.cos(lean), foot[2] + long * Math.sin(lean)];
  const [x, y, z] = head;
  h.rod([x - 0.34, y, z], [x + 0.34, y, z], 0.44, INK);
  h.rod([x - 0.4, y, z], [x + 0.4, y, z], 0.24, GOLD);
  h.rod([x - 0.44, y, z], [x + 0.44, y, z], 0.1, INK);
  // Winch, stay and gantry behind the cab.
  if (winch) {
    h.rod([x - 0.4, 2.3, -0.8], [x + 0.4, 2.3, -0.8], 0.36, STEEL, 'metal');
    for (const side of SIDES)
      h.rod([x + side * 0.4, 2.3, -0.8], [x + side * 0.5, 2.3, -0.8], 0.44, GOLD);
    h.rod([x, 2.62, -0.8], [x, y + 0.4, z - 0.1], 0.05, INK, 'matte');
  }
  // The block and a hook as large as the cab.
  h.in({ at: [x, y - 0.1, z + 0.34], turn: [-0.35, 0, 0.0], scale: h.plain ? 1.5 : 1 }, () => {
    for (const side of SIDES)
      h.rod([side * 0.2, 0.1, 0], [side * 0.2, -0.85, 0], 0.055, INK, 'matte');
    h.box([0, -1.12, 0], [0.92, 0.66, 0.6], GOLD, { round: 0.16 });
    hazard(h, [0, -1.12, 0.3], [0.72, 0.36], undefined, GOLD, 0.12);
    hazard(h, [0.46, -1.12, 0], [0.42, 0.36], [Math.PI / 2, 0, 0], GOLD, 0.1);
    h.rod([0, -1.4, 0], [0, -1.72, 0], 0.15, INK);
    h.one(() => {
      h.in({ at: [0, -2.08, 0], turn: [0.95, 0, 0] }, () => {
        h.add(new TorusGeometry(0.36, 0.15, 18, 48, Math.PI * 1.42).rotateZ(2.32), PALE, 'metal');
        const tip = 2.32 + Math.PI * 1.42;
        h.ball([Math.cos(tip) * 0.36, Math.sin(tip) * 0.36, 0], 0.15, PALE, 'metal');
        h.rod([-0.25, 0.26, 0], [0, 0.42, 0], 0.15, PALE, 'metal', 0.13);
      });
    });
  });
}

const crane: Build = (h, hue) => {
  tracks(h, hue);
  h.rod([0, 0.9, 0], [0, 1.16, 0], 0.74, STEEL, 'metal');
  h.in({ turn: [-0.6, 0, 0] }, () => {
    deck(h, hue);
    cab(h, [-0.46, 1.56, -0.1], hue, { width: 1.0, deep: 1.16, pane: 0.94 });
    hoist(h, hue, [0.42, 1.5, 0.45], 0.78, 3.7);
  });
};

/** A fat square gun loaded with straw. */
function press(h: Hero, hue: string, at: Vec, turn: Vec) {
  h.in({ at, turn }, () => {
    h.box([0, 0, -0.1], [1.5, 1.36, 1.5], hue, { round: 0.2 });
    h.box([0, 0, -0.34], [1.6, 1.46, 0.3], INK, { round: 0.12 });
    h.box([0, 0.7, 0.24], [0.8, 0.12, 0.5], INK, { round: 0.05 });
    h.in({ at: [0.76, 0.02, 0.22], turn: [Math.PI / 2, 0, 0] }, () => {
      h.rod([0, 0, -0.04], [0, 0, 0.04], 0.32, CREAM);
      h.rod([0, 0, 0], [0, 0, 0.07], 0.2, GOLD);
    });
    for (const side of SIDES)
      ram(h, [side * 0.86, -0.5, -0.8], [side * 0.86, -0.5, 0.64], 0.13, 0.5);
    // Mouth of four cream beams with the bale bulging out.
    h.one(() => {
      for (const side of SIDES) {
        h.box([side * 0.72, 0, 0.74], [0.3, 1.66, 0.36], CREAM, { round: 0.1 });
        h.box([0, side * 0.68, 0.74], [1.72, 0.3, 0.36], CREAM, { round: 0.1 });
      }
    });
    for (const [x, y] of [
      [-0.72, -0.68],
      [0.72, -0.68],
      [-0.72, 0.68],
      [0.72, 0.68],
    ])
      h.rod([x, y, 0.88], [x, y, 0.96], 0.09, INK);
    h.box([0, 0, 0.7], [1.2, 1.12, 0.2], '#161c33', { round: 0.03 });
    bale(h, [0, 0, 1.04], [1.12, 1.04, 0.72]);
  });
}

const baler: Build = (h, hue) => {
  for (const side of SIDES) {
    wheel(h, [side * 0.98, 0.66, 0.72], 0.66, 0.52, hue, -0.2);
    wheel(h, [side * 0.98, 0.7, -1.12], 0.7, 0.54, hue);
  }
  h.box([0, 0.8, -0.2], [1.2, 0.4, 2.6], INK);
  h.plate(
    0,
    1.44,
    [
      [-1.75, 0.95],
      [-1.75, 1.62],
      [1.1, 1.62],
      [1.36, 1.4],
      [1.42, 0.86],
    ],
    hue,
    { round: 0.16, bevel: 0.1 },
  );
  fender(h, 0.98, 1.6, 0.72, 1.36, 0.58, hue);
  fender(h, 0.98, 1.66, -1.12, 1.42, 0.58, hue);
  grille(h, [0, 1.2, 1.42], [1.0, 0.44], 3, undefined, PALE);
  for (const side of SIDES) lamp(h, [side * 0.98, 1.38, 1.42], 0.15);
  cab(h, [0, 1.52, -1.0], hue, { width: 1.44, pane: 0.92 });
  // The pick-up: a low rake with golden tines.
  h.in({ at: [0, 0.42, 1.86] }, () => {
    for (const side of SIDES)
      h.plate(
        side * 1.06,
        0.2,
        [
          [-0.5, -0.24],
          [-0.44, 0.26],
          [0.1, 0.42],
          [0.5, 0.1],
          [0.52, -0.26],
        ],
        hue,
        { round: 0.12 },
      );
    h.box([0, 0.0, -0.24], [2.0, 0.44, 0.2], hue);
    h.rod([-1.0, 0.06, 0.12], [1.0, 0.06, 0.12], 0.2, INK);
    h.one(() => {
      for (let i = 0; i < 8; i++)
        for (const a of [-0.3, 0.9, 2.0])
          h.in({ at: [(i - 3.5) * 0.25, 0.06, 0.12], turn: [0, -a, 0] }, () =>
            h.box([0, 0, 0.26], [0.085, 0.085, 0.36], GOLD, { round: 0.035 }),
          );
    });
  });
  h.rod([0, 1.5, 0.45], [0, 1.86, 0.45], 0.62, STEEL, 'metal');
  press(h, hue, [0, 2.56, 0.5], [0.14, -0.07, 0]);
};

/** Straw under two straps, its stalks laid at random but always the same. */
function bale(h: Hero, at: Vec, [w, t, d]: Vec) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  h.in({ at }, () => {
    h.one(() => {
      h.box([0, 0, 0], [w, t, d], '#f7cb5e', { round: 0.14, finish: 'matte' });
      for (let i = 0; i < (h.plain ? 0 : 90); i++) {
        const tone = ['#ffe9a0', '#e8ad42', '#ffdb7c', '#d6993a'][i % 4],
          long = 0.18 + random() * 0.26,
          tilt = (random() - 0.5) * 0.7;
        const face = i % 3;
        const [u, v] = [(random() - 0.5) * 0.76, (random() - 0.5) * 0.82];
        if (face < 2)
          h.box([u * w, v * t, d / 2], [long, 0.035, 0.05], tone, {
            round: 0.015,
            turn: [0, 0, tilt],
            finish: 'matte',
          });
        else
          h.box([w / 2, v * t, u * d], [0.05, 0.035, long], tone, {
            round: 0.015,
            turn: [0, tilt, 0],
            finish: 'matte',
          });
      }
    });
    for (const side of SIDES)
      h.box([side * w * 0.24, 0, 0], [0.13, t + 0.06, d + 0.07], '#a5522c', { round: 0.03 });
  });
}

/** The fan, wider than the machine that carries it. */
function fan(h: Hero, hue: string, at: Vec, turn: Vec) {
  h.in({ at, turn }, () => {
    const R = 1.22;
    for (const side of SIDES) {
      h.box([side * (R + 0.14), -0.42, -0.12], [0.2, 1.1, 0.42], INK);
      h.rod([side * (R + 0.02), 0, -0.12], [side * (R + 0.34), 0, -0.12], 0.23, GOLD);
      h.rod([side * (R + 0.02), 0, -0.12], [side * (R + 0.39), 0, -0.12], 0.1, INK);
    }
    h.box([0, -0.98, -0.12], [2.0, 0.26, 0.42], INK);
    h.turned(
      [0, 0, 0],
      [
        [0, -0.62],
        [0.5, -0.6],
        [0.86, -0.44],
        [R * 0.98, 0.02],
        [R * 1.02, 0.4],
        [R * 0.9, 0.42],
        [R * 0.84, 0.1],
      ],
      hue,
    );
    h.turned(
      [0, 0, 0],
      [
        [0, -0.1],
        [R * 0.8, -0.1],
        [R * 0.92, 0.36],
      ],
      '#17203a',
      'matte',
    );
    h.hoop([0, 0, 0.42], R, 0.155, CREAM);
    h.one(() => {
      for (let i = 0; i < 5; i++)
        h.in({ turn: [0, 0, (-i / 5) * Math.PI * 2 + 0.25] }, () => {
          const blade = new ExtrudeGeometry(
            rounded(
              [
                [-0.12, 0.12],
                [-0.4, 0.62],
                [-0.3, 1.02],
                [0.24, 1.04],
                [0.34, 0.6],
                [0.12, 0.12],
              ],
              0.16,
            ),
            { depth: 0.03, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 },
          );
          h.add(blade, CREAM, 'paint', { at: [0, 0, 0.14], turn: [0.42, 0, 0] });
        });
    });
    h.turned(
      [0, 0, 0],
      [
        [0, 0.62],
        [0.14, 0.58],
        [0.28, 0.42],
        [0.32, 0.18],
        [0.32, 0],
      ],
      GOLD,
      'paint',
      undefined,
      3,
    );
  });
}

const blower: Build = (h, hue) => {
  for (const side of SIDES) {
    wheel(h, [side * 0.98, 0.66, 0.78], 0.66, 0.52, hue, -0.2);
    wheel(h, [side * 0.98, 0.7, -1.12], 0.7, 0.54, hue);
  }
  h.box([0, 0.8, -0.2], [1.2, 0.4, 2.6], INK);
  h.plate(
    0,
    1.44,
    [
      [-1.75, 0.95],
      [-1.75, 1.6],
      [1.3, 1.5],
      [1.55, 1.3],
      [1.6, 0.8],
    ],
    hue,
    { round: 0.16, bevel: 0.1 },
  );
  fender(h, 0.98, 1.6, 0.78, 1.36, 0.58, hue);
  fender(h, 0.98, 1.66, -1.12, 1.42, 0.58, hue);
  grille(h, [0, 1.08, 1.6], [0.96, 0.4], 3, undefined, PALE);
  for (const side of SIDES) lamp(h, [side * 0.98, 1.38, 1.48], 0.15);
  h.box([0, 0.62, 1.62], [1.9, 0.22, 0.26], INK);
  cab(h, [0, 1.52, -1.0], hue, { width: 1.44, pane: 0.96 });
  h.rod([0, 1.45, 0.55], [0, 1.72, 0.55], 0.5, INK);
  fan(h, hue, [0, 2.62, 0.72], [0.14, -0.1, 0]);
};

/** The blade, a bright hollow wave `w` to either side. */
function shield(h: Hero, hue: string, w: number, at: Vec) {
  h.in({ at, turn: [0, 0.05, 0] }, () => {
    for (const side of SIDES) {
      h.box([side * 1.12, -0.36, -1.0], [0.26, 0.3, 1.9], INK, { round: 0.08 });
      ram(h, [side * 0.5, 0.42, -0.9], [side * 0.5, 0.42, 0], 0.13);
    }
    h.box([0, 0, -0.14], [w * 1.8, 1.0, 0.26], hue);
    const curve: Pair[] = [];
    for (let i = 0; i <= 10; i++) {
      const s = i / 10;
      curve.push([0.42 - Math.sin(Math.PI * (0.12 + s * 0.8)) * 0.42 + s * 0.02, -0.84 + s * 1.56]);
    }
    h.plate(0, w * 2, [...curve, [-0.12, 0.72], [-0.16, -0.84]], PALE, {
      round: 0.02,
      bevel: 0.03,
    });
    h.box([0, 0.8, 0.14], [w * 2 + 0.1, 0.32, 0.5], hue, { round: 0.1 });
    hazard(h, [0, 0.8, 0.385], [w * 2 - 0.36, 0.22], undefined, GOLD, 0.2);
    h.box([0, -0.84, 0.46], [w * 2 + 0.06, 0.24, 0.3], INK, { round: 0.06 });
    h.one(() => {
      const bolts = Math.round(w * 4.4);
      for (let i = 0; i < bolts; i++)
        h.ball([(i - (bolts - 1) / 2) * 0.44, -0.83, 0.6], 0.06, PALE);
    });
    for (const side of SIDES)
      h.plate(
        side * (w + 0.02),
        0.28,
        [
          [-0.3, 0.9],
          [0.46, 0.96],
          [0.82, -0.66],
          [0.68, -0.98],
          [-0.12, -0.96],
          [-0.36, -0.2],
        ],
        hue,
        { round: 0.16, bevel: 0.08 },
      );
  });
}

const bulldozer: Build = (h, hue) => {
  tracks(h, hue, 1.05, 0.52, 0.7, 0.98);
  h.plate(
    0,
    1.24,
    [
      [-1.5, 0.95],
      [-1.5, 1.7],
      [0.1, 1.86],
      [1.25, 1.66],
      [1.42, 1.4],
      [1.42, 0.86],
    ],
    hue,
    { round: 0.16, bevel: 0.1 },
  );
  h.box([0, 1.36, -0.62], [2.3, 0.34, 1.7], hue, { round: 0.12 });
  grille(h, [0, 1.76, 0.8], [0.84, 0.84], 5, [0, -Math.PI / 2 + 0.17, 0]);
  grille(h, [0.62, 1.38, 0.78], [0.8, 0.38], 3, [Math.PI / 2, 0, 0]);
  stack(h, [0.4, 1.74, 0.36], 0.98, 0.1);
  cab(h, [0, 1.52, -0.72], hue, { width: 1.5, pane: 0.94, deep: 1.26 });
  shield(h, hue, 1.8, [0, 1.0, 1.95]);
};

const DRUM = smooth([
  [0, -1.28],
  [0.36, -1.27],
  [0.5, -1.2],
  [0.66, -0.96],
  [0.94, -0.5],
  [1.12, -0.12],
  [1.17, 0.22],
  [1.1, 0.56],
  [0.9, 0.86],
  [0.6, 1.02],
  [0, 1.06],
]);
/** The striped drum. */
function drum(h: Hero, place: Place) {
  h.in(place, () => {
    h.one(() => {
      for (let i = 0; i < 8; i++) h.stave(DRUM, i, 8, 0.85, i % 2 ? CREAM : '#f0602a');
    });
    h.hoop([0, 0, 0.62], 1.06, 0.085, INK);
    h.hoop([0, 0, -0.64], 0.86, 0.085, INK);
    h.hoop([0, 0, -1.26], 0.36, 0.1, PALE);
  });
}

const mixer: Build = (h, hue) => {
  for (const side of SIDES) {
    wheel(h, [side * 0.98, 0.64, 1.14], 0.64, 0.52, hue, -0.2);
    wheel(h, [side * 0.98, 0.76, -1.06], 0.76, 0.58, hue);
  }
  h.box([0, 0.92, -0.2], [1.2, 0.42, 3.0], INK);
  h.box([0, 1.6, -0.9], [2.2, 0.26, 2.1], STEEL, { round: 0.08 });
  hazard(h, [1.11, 1.6, -0.9], [1.8, 0.19], [Math.PI / 2, 0, 0], GOLD, 0.2);
  // The cab leads: a wide friendly face over a dark bumper.
  h.box([0, 1.2, 1.3], [1.66, 0.82, 1.3], hue, { round: 0.16 });
  fender(h, 0.98, 1.54, 1.14, 1.34, 0.56, hue);
  grille(h, [0, 1.24, 1.95], [0.84, 0.4], 3, undefined, PALE);
  for (const side of SIDES) lamp(h, [side * 0.64, 1.26, 1.96], 0.17);
  h.box([0, 0.72, 1.96], [1.98, 0.32, 0.34], INK, { round: 0.1 });
  hazard(h, [0, 0.72, 2.13], [1.7, 0.18], undefined, GOLD, 0.18);
  cab(h, [0, 1.46, 1.18], hue, { width: 1.66, pane: 0.78, deep: 1.16, sill: 0.22 });
  drum(h, { at: [0, 2.86, -0.86], turn: [0, 0.34, 0], scale: 1.2 });
  for (const side of SIDES) {
    h.box([side * 0.86, 2.2, -1.72], [0.22, 1.3, 0.3], INK, { turn: [0, 0.12, 0] });
    h.box([side * 0.98, 1.95, -0.16], [0.24, 0.9, 0.34], INK);
  }
  // The spout: a short fat gun above the cab.
  h.in({ at: [-0.3, 3.62, 0.62], turn: [-0.3, -0.12, 0] }, () => {
    h.rod([0, -0.62, 0], [0, -0.2, 0], 0.3, INK);
    h.box([0, 0, -0.05], [0.86, 0.72, 1.0], hue, { round: 0.14 });
    h.box([0, 0.36, -0.08], [0.5, 0.1, 0.6], INK, { round: 0.04 });
    h.turned(
      [0, 0, 0],
      [
        [0.3, 0.38],
        [0.42, 0.4],
        [0.42, 0.72],
        [0.5, 0.78],
        [0.5, 1.0],
        [0.44, 1.05],
        [0.32, 1.02],
        [0.28, 0.6],
        [0, 0.6],
      ],
      INK,
    );
    h.hoop([0, 0, 0.98], 0.4, 0.1, PALE);
  });
};

/**
 * The badges for places some twenty pixels high: little more than cab, wheels and tool, and
 * the tool twice as large again.
 */
function cart(h: Hero, hue: string, back = 0) {
  for (const side of SIDES) wheel(h, [side * 0.86, 0.62, back - 0.3], 0.62, 0.56, hue);
  h.box([0, 1.0, back - 0.1], [1.3, 0.8, 1.5], hue, { round: 0.2 });
}
function crawler(h: Hero, hue: string) {
  tracks(h, hue, 0.62, 0.42, 0.62, 0.72);
  h.box([0, 1.16, -0.1], [1.7, 0.6, 1.5], hue, { round: 0.16 });
}
const lights = (h: Hero, z: number) => {
  for (const side of SIDES) lamp(h, [side * 0.44, 1.04, z], 0.2);
};
const plain = { mirror: false, width: 1.5, deep: 1.2, pane: 0.8, sill: 0.3 };
const BADGE: Record<VehicleKind, Build> = {
  harvester(h, hue) {
    cart(h, hue, -0.2);
    cab(h, [0, 1.3, -0.4], hue, plain);
    header(h, hue, 1.2, [0, 0.8, 1.3]);
  },
  sprayer(h, hue) {
    cart(h, hue, -0.5);
    cab(h, [0.1, 1.4, -1.1], hue, plain);
    barrel(h, hue, [0, 1.9, 0.5]);
    sprayBar(h, hue, [0, 0.98, 1.5], 1.5, 3);
  },
  baler(h, hue) {
    cart(h, hue, 0.3);
    wheel(h, [0.86, 0.62, -1.3], 0.62, 0.56, hue);
    cab(h, [0, 1.3, -1.0], hue, plain);
    lights(h, 1.1);
    press(h, hue, [0, 2.32, 0.3], [0.2, -0.04, 0]);
  },
  blower(h, hue) {
    cart(h, hue, 0.3);
    wheel(h, [0.86, 0.62, -1.3], 0.62, 0.56, hue);
    cab(h, [0, 1.3, -1.0], hue, plain);
    lights(h, 1.1);
    h.in({ at: [0, 2.3, 0.5], scale: 0.84 }, () => fan(h, hue, [0, 0, 0], [0.14, -0.08, 0]));
  },
  excavator(h, hue) {
    crawler(h, hue);
    h.in({ turn: [-0.3, 0, 0] }, () => {
      cab(h, [-0.3, 1.3, -0.3], hue, { ...plain, width: 1.1 });
      digger(h, hue, [0.42, 1.2, 0.0]);
    });
  },
  crane(h, hue) {
    crawler(h, hue);
    h.in({ turn: [-0.6, 0, 0] }, () => {
      cab(h, [-0.3, 1.3, -0.3], hue, { ...plain, width: 1.1 });
      hoist(h, hue, [0.42, 1.2, 0.0], 0.8, 3.3, false);
    });
  },
  bulldozer(h, hue) {
    crawler(h, hue);
    cab(h, [0, 1.3, -0.3], hue, plain);
    shield(h, hue, 1.3, [0, 0.98, 1.3]);
  },
  mixer(h, hue) {
    cart(h, hue, 0.6);
    for (const side of SIDES) wheel(h, [side * 0.86, 0.62, -1.4], 0.62, 0.56, hue);
    h.box([0, 1.06, -0.8], [1.5, 0.4, 2.0], INK);
    lights(h, 1.28);
    cab(h, [0, 1.2, 0.5], hue, plain);
    drum(h, { at: [0, 2.5, -1.1], turn: [0, 0.42, 0], scale: 1.25 });
  },
};

const BUILD: Record<VehicleKind, Build> = {
  harvester,
  sprayer,
  baler,
  blower,
  excavator,
  crane,
  bulldozer,
  mixer,
};

/** `small` gives the badge in place of the portrait. */
export function portraitModel(kind: VehicleKind, small = false) {
  const hero = new Hero(small);
  (small ? BADGE : BUILD)[kind](hero, VEHICLES[kind].color);
  return hero.build();
}
