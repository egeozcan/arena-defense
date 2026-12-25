import { Path, Shape } from 'three';
import { Random } from '../sim/data';
import { pane, region, type RegionName } from './showroom-atlas';
import { Kit, MATTE, RUBBER, STEEL, type Finish } from './showroom-kit';
import { CEILING_LAMPS, WALL_LAMPS, type Blocker } from './showroom-light';
import type { Vec } from './vehicle-parts';

// The furniture of the workshop. Room space: the floor is y = 0, the back wall
// is z = WALL and the turntable stands at the origin.
const WALL = -6.2;
const GLOW: Finish = [0.6, 0, 1];
const C = {
  steel: '#a3aebf',
  iron: '#4a5468',
  black: '#20242f',
  wood: '#a8703f',
  darkWood: '#754a2c',
  cream: '#e4d5b4',
  gold: '#dfa02c',
  navy: '#2a3a63',
  red: '#b83a2b',
  teal: '#34808a',
  green: '#4f8450',
  orange: '#d9702a',
  blue: '#3c69a3',
};

function outline(points: [number, number][]) {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  return shape;
}
function disc(radius: number, hole = 0) {
  const shape = new Shape();
  shape.absarc(0, 0, radius, 0, Math.PI * 2);
  if (hole) {
    const path = new Path();
    path.absarc(0, 0, hole, 0, Math.PI * 2, true);
    shape.holes.push(path);
  }
  return shape;
}
function roundedPanel(w: number, h: number, r: number) {
  const shape = new Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0);
  shape.lineTo(w / 2, h / 2 - r);
  shape.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5);
  return shape;
}

// Tool silhouettes, about one unit tall and centred on the origin. The same
// outline is painted on the board and cut from steel, there and in `tools/dialog-art`.
export const WRENCH = (() => {
  const s = new Shape();
  s.moveTo(-0.055, -0.3);
  s.lineTo(-0.05, 0.25);
  s.bezierCurveTo(-0.2, 0.29, -0.2, 0.47, -0.11, 0.53);
  s.lineTo(-0.075, 0.37);
  s.lineTo(0.075, 0.37);
  s.lineTo(0.11, 0.53);
  s.bezierCurveTo(0.2, 0.47, 0.2, 0.29, 0.05, 0.25);
  s.lineTo(0.055, -0.3);
  s.absarc(0, -0.4, 0.13, 0.9, Math.PI - 0.9, true);
  const eye = new Path();
  eye.absarc(0, -0.4, 0.07, 0, Math.PI * 2);
  s.holes.push(eye);
  return s;
})();
export const HAMMER_HEAD = outline([
  [-0.27, 0.32],
  [-0.24, 0.52],
  [0.08, 0.5],
  [0.3, 0.43],
  [0.33, 0.37],
  [0.08, 0.33],
]);
export const HAMMER = outline([
  [-0.27, 0.32],
  [-0.24, 0.52],
  [0.08, 0.5],
  [0.3, 0.43],
  [0.33, 0.37],
  [0.06, 0.33],
  [0.05, -0.1],
  [0.075, -0.5],
  [-0.075, -0.5],
  [-0.05, -0.1],
  [-0.06, 0.32],
]);
const SAW = (() => {
  const points: [number, number][] = [
    [-0.62, 0.1],
    [0.42, 0.18],
    [0.42, -0.16],
  ];
  for (let i = 0; i <= 14; i++) {
    const x = 0.42 - i * 0.0743;
    points.push([x, -0.17 + i * 0.0095], [x - 0.037, -0.125 + i * 0.0095]);
  }
  return outline(points);
})();
const SAW_HANDLE = (() => {
  const s = roundedPanel(0.34, 0.46, 0.1);
  const grip = new Path();
  grip.absellipse(0.02, 0, 0.08, 0.12, 0, Math.PI * 2, true, 0);
  s.holes.push(grip);
  return s;
})();
const PLIERS = outline([
  [-0.05, 0.05],
  [-0.09, 0.16],
  [-0.03, 0.46],
  [0.03, 0.46],
  [0.09, 0.16],
  [0.05, 0.05],
  [0.17, -0.2],
  [0.16, -0.46],
  [0.09, -0.46],
  [0.07, -0.2],
  [0, -0.03],
  [-0.07, -0.2],
  [-0.09, -0.46],
  [-0.16, -0.46],
  [-0.17, -0.2],
]);
const DRIVER = outline([
  [-0.075, -0.45],
  [-0.075, -0.1],
  [-0.025, -0.04],
  [-0.025, 0.4],
  [-0.045, 0.46],
  [0.045, 0.46],
  [0.025, 0.4],
  [0.025, -0.04],
  [0.075, -0.1],
  [0.075, -0.45],
]);
const SQUARE = outline([
  [-0.32, -0.32],
  [0.32, -0.32],
  [0.32, -0.23],
  [-0.23, -0.23],
  [-0.23, 0.36],
  [-0.32, 0.36],
]);

function gear(teeth: number, radius: number, hole: number) {
  const s = new Shape();
  for (let i = 0; i < teeth; i++)
    for (const [offset, r] of [
      [-0.3, 0.84],
      [-0.16, 1],
      [0.16, 1],
      [0.3, 0.84],
    ]) {
      const a = ((i + offset) / teeth) * Math.PI * 2;
      const x = Math.cos(a) * radius * r,
        y = Math.sin(a) * radius * r;
      if (i || offset > -0.3) s.lineTo(x, y);
      else s.moveTo(x, y);
    }
  s.closePath();
  const bore = new Path();
  bore.absarc(0, 0, hole, 0, Math.PI * 2, true);
  s.holes.push(bore);
  return s;
}

function pegboard(k: Kit) {
  const paint = '#5d4330';
  const z = 0.055;
  const shadow = (shape: Shape, x: number, y: number, turn: number, scale: number) =>
    k.at(
      [x, y, z - 0.002],
      [0, 0, turn],
      () => {
        // The place of every tool is painted on the board; what hangs there also throws a shade.
        k.cut(shape, 0.012, [0, 0, 0], paint, { bevel: 0.02, finish: MATTE, tex: region('white') });
        k.cut(shape, 0.012, [0.035, -0.05, 0.0035], '#2a1c14', {
          bevel: 0.012,
          finish: MATTE,
          tex: region('white'),
        });
      },
      scale,
    );
  k.at([0.04, 2.62, WALL + 0.12], 0, () => {
    k.box([4.7, 1.94, 0.09], [0, 0, 0], '#b59c88', {
      tex: region('pegboard'),
      finish: MATTE,
      r: 0.02,
    });
    for (const y of [-1, 1])
      k.plank([4.96, 0.15, 0.17], [0, y * 1.0, 0.03], C.darkWood, { r: 0.03 });
    for (const x of [-2.4, 2.4]) k.plank([0.15, 2.1, 0.16], [x, 0, 0.03], C.darkWood, { r: 0.03 });
    k.cut(roundedPanel(1.36, 0.26, 0.05), 0.04, [1.42, -0.72, 0.05], '#ffffff', {
      tex: region('plate'),
    });

    const hung = (y: number) => y + 0.05;
    // Spanners in falling sizes, one of them out on a job.
    [1.12, 1, 0.9, 0.8, 0.7].forEach((scale, i) => {
      const x = -2.02 + i * 0.36,
        y = 0.36 + (1 - scale) * 0.4;
      shadow(WRENCH, x, y, 0, scale);
      if (i !== 3)
        k.at(
          [x, y, z + 0.025],
          [0, 0, i === 1 ? 0.05 : 0],
          () => {
            k.cut(WRENCH, 0.06, [0, 0, 0], '#c6cfdc', { finish: STEEL, tex: region('steel') });
            k.box([0.045, 0.34, 0.02], [0, -0.03, 0.06], '#8f9aad', { finish: STEEL, r: 0 });
          },
          scale,
        );
    });
    // Hammers with turned wooden handles.
    [
      [0.18, 0.3, 1.02, C.red],
      [0.86, 0.32, 0.86, C.iron],
    ].forEach(([x, y, scale, head]) => {
      shadow(HAMMER, x as number, y as number, 0, scale as number);
      k.at(
        [x as number, y as number, z + 0.05],
        0,
        () => {
          k.lathe(
            [
              [0, -0.5],
              [0.06, -0.49],
              [0.068, -0.3],
              [0.045, -0.02],
              [0.04, 0.4],
            ],
            [0, 0, 0.03],
            '#c08a50',
            { segments: 10, tex: region('wood'), finish: [0.6, 0, 0] },
          );
          k.cut(HAMMER_HEAD, 0.15, [0, 0, -0.045], head as string, {
            bevel: 0.025,
            finish: [0.4, 0.3, 0],
          });
          k.cylinder(0.092, 0.06, [-0.27, 0.42, 0.03], C.steel, {
            rot: [0, 0, Math.PI / 2],
            finish: STEEL,
          });
        },
        scale as number,
      );
    });
    // Hand saw, with its handle in stained beech.
    shadow(SAW, 1.62, 0.58, 0.04, 1.06);
    k.at([1.62, 0.58, z + 0.03], [0, 0, 0.04], () => {
      k.cut(SAW, 0.03, [0, 0, 0], '#cbd3df', { bevel: 0.006, finish: STEEL, tex: region('steel') });
      k.cut(SAW_HANDLE, 0.1, [0.5, 0, -0.03], C.wood, {
        bevel: 0.025,
        finish: [0.5, 0, 0],
        tex: region('wood'),
      });
      for (const y of [-0.09, 0.1]) k.sphere(0.028, [0.38, y, 0.09], C.gold, { finish: STEEL });
    });
    // Pliers and a rank of screwdrivers.
    [
      [-1.9, C.red],
      [-1.52, C.teal],
    ].forEach(([x, grip]) => {
      shadow(PLIERS, x as number, -0.47, 0, 0.72);
      k.at(
        [x as number, hung(-0.52), z + 0.03],
        0,
        () => {
          k.cut(PLIERS, 0.05, [0, 0, 0], '#aab4c4', { finish: STEEL });
          for (const side of [-1, 1])
            k.cylinder([0.045, 0.055], 0.34, [side * 0.127, -0.32, 0.03], grip as string, {
              segments: 8,
              rot: [0, 0, side * 0.03],
            });
          k.cylinder(0.05, 0.03, [0, 0.08, 0.06], C.iron, {
            rot: [Math.PI / 2, 0, 0],
            finish: STEEL,
          });
        },
        0.72,
      );
    });
    [C.gold, C.red, C.blue, C.green, C.orange].forEach((grip, i) => {
      const x = -1.12 + i * 0.25,
        scale = 0.78 - i * 0.05;
      shadow(DRIVER, x, -0.5, 0, scale);
      if (i !== 2)
        k.at(
          [x, -0.5, z + 0.07],
          0,
          () => {
            k.lathe(
              [
                [0, -0.46],
                [0.065, -0.44],
                [0.078, -0.36],
                [0.058, -0.3],
                [0.075, -0.16],
                [0.035, -0.06],
              ],
              [0, 0, 0],
              grip,
              { segments: 8 },
            );
            k.cylinder(0.022, 0.5, [0, 0.18, 0], C.steel, { segments: 6, finish: STEEL });
            k.box([0.07, 0.06, 0.018], [0, 0.44, 0], C.steel, { r: 0, finish: STEEL });
          },
          scale,
        );
    });
    shadow(SQUARE, 0.62, -0.5, 0, 0.8);
    k.at(
      [0.62, -0.5, z + 0.02],
      0,
      () => k.cut(SQUARE, 0.045, [0, 0, 0], C.gold, { finish: STEEL }),
      0.8,
    );
    // Coil of hose and a tape measure on hooks.
    for (let i = 0; i < 4; i++)
      k.torus(
        0.25 + (i % 2) * 0.04,
        0.03,
        [1.98, -0.02 - i * 0.012, z + 0.04 + i * 0.04],
        C.orange,
        {
          finish: RUBBER,
        },
      );
    k.cylinder(0.03, 0.26, [1.98, 0.22, z + 0.1], C.iron, { rot: [Math.PI / 2, 0, 0] });
    k.cylinder(0.13, 0.08, [1.24, -0.32, z + 0.05], C.gold, { rot: [Math.PI / 2, 0, 0] });
    k.cylinder(0.07, 0.09, [1.24, -0.32, z + 0.05], C.navy, { rot: [Math.PI / 2, 0, 0] });
  });
}

function jerrycan(k: Kit, at: Vec, turn: number, color: string, label = true) {
  k.at(at, turn, () => {
    k.box([0.52, 0.62, 0.24], [0, 0.31, 0], color, { r: 0.06 });
    for (const side of [-1, 1]) {
      k.box([0.4, 0.05, 0.03], [0, 0.31, side * 0.115], color, { rot: [0, 0, 0.82], r: 0.012 });
      k.box([0.4, 0.05, 0.03], [0, 0.31, side * 0.115], color, { rot: [0, 0, -0.82], r: 0.012 });
    }
    k.box([0.3, 0.045, 0.05], [-0.05, 0.71, 0], color);
    for (const x of [-0.18, 0.08]) k.box([0.045, 0.12, 0.05], [x, 0.65, 0], color);
    k.cylinder(0.055, 0.12, [0.19, 0.67, 0], C.black, { segments: 10 });
    if (label) k.card(0.2, 0.2, [0, 0.31, 0.134], region('fuel'));
  });
}

function paintCan(k: Kit, at: Vec, turn: number, label: RegionName, lid: string, open = false) {
  k.at(at, turn, () => {
    k.cylinder(0.17, 0.36, [0, 0.18, 0], '#ffffff', {
      segments: 20,
      rot: [0, -Math.PI / 2, 0],
      tex: region(label),
      open: true,
    });
    for (const y of [0.012, 0.35])
      k.torus(0.17, 0.015, [0, y, 0], C.steel, {
        rot: [Math.PI / 2, 0, 0],
        finish: STEEL,
        segments: 20,
      });
    k.cylinder(0.155, 0.02, [0, open ? 0.32 : 0.345, 0], open ? lid : C.steel, {
      finish: open ? [0.15, 0, 0] : STEEL,
    });
    k.torus(0.175, 0.009, [0, 0.33, 0], C.steel, {
      arc: Math.PI,
      rot: [-0.5, 0, 0],
      finish: STEEL,
      segments: 12,
    });
    if (open) {
      k.box([0.05, 0.34, 0.025], [0.07, 0.42, 0.03], C.wood, { rot: [0.1, 0, -0.5] });
      k.box([0.07, 0.1, 0.035], [-0.005, 0.3, 0.02], lid, { rot: [0.1, 0, -0.5] });
    }
  });
}

function bin(k: Kit, at: Vec, turn: number, color: string, label: RegionName, rng: Random) {
  k.at(at, turn, () => {
    k.box([0.5, 0.04, 0.5], [0, 0.03, 0], color);
    k.box([0.5, 0.32, 0.04], [0, 0.17, -0.23], color);
    k.box([0.5, 0.17, 0.04], [0, 0.1, 0.24], color);
    k.box([0.54, 0.035, 0.06], [0, 0.19, 0.25], color);
    for (const x of [-0.24, 0.24]) k.box([0.04, 0.25, 0.48], [x, 0.14, 0], color);
    k.card(0.36, 0.1, [0, 0.1, 0.266], region(label));
    // A heap of hexagon bolts.
    for (let i = 0; i < 15; i++) {
      const x = (rng.next() - 0.5) * 0.38,
        z = (rng.next() - 0.5) * 0.36;
      const rot: Vec = [rng.next() * 3, rng.next() * 3, rng.next() * 3];
      const y = 0.17 + rng.next() * 0.08;
      k.cylinder(0.045, 0.035, [x, y, z], i % 4 ? C.steel : C.gold, {
        segments: 6,
        rot,
        finish: STEEL,
      });
      k.cylinder(0.02, 0.12, [x + 0.03, y + 0.01, z], C.steel, {
        segments: 6,
        rot,
        finish: STEEL,
      });
    }
  });
}

function cone(k: Kit, at: Vec, turn = 0, stack = 1) {
  k.at(at, turn, () => {
    k.box([0.5, 0.06, 0.5], [0, 0.03, 0], C.orange, { r: 0.025, finish: RUBBER });
    for (let i = 0; i < stack; i++) {
      const y = i * 0.13;
      k.lathe(
        [
          [0.2, 0.05 + y],
          [0.17, 0.12 + y],
          [0.145, 0.22 + y],
        ],
        [0, 0, 0],
        C.orange,
        { finish: RUBBER },
      );
      k.lathe(
        [
          [0.148, 0.22 + y],
          [0.108, 0.38 + y],
        ],
        [0, 0, 0],
        '#efe5cf',
        { finish: MATTE },
      );
      k.lathe(
        [
          [0.108, 0.38 + y],
          [0.05, 0.6 + y],
          [0.03, 0.62 + y],
          [0, 0.62 + y],
        ],
        [0, 0, 0],
        C.orange,
        { finish: RUBBER },
      );
    }
  });
}

function tyre(k: Kit, at: Vec, rot: Vec, radius: number, rim?: string) {
  const r = radius,
    w = radius * 0.4;
  k.at(at, rot, () => {
    k.lathe(
      [
        [r * 0.56, -w * 0.62],
        [r * 0.6, -w * 0.86],
        [r * 0.78, -w],
        [r * 0.9, -w * 0.86],
        [r * 0.96, -w * 0.55],
        [r * 0.97, 0],
        [r * 0.96, w * 0.55],
        [r * 0.9, w * 0.86],
        [r * 0.78, w],
        [r * 0.6, w * 0.86],
        [r * 0.56, w * 0.62],
        [r * 0.62, 0],
        [r * 0.56, -w * 0.62],
      ],
      [0, 0, 0],
      '#2b2f3b',
      { segments: 28, finish: RUBBER },
    );
    for (const side of [-1, 1]) {
      k.torus(r * 0.7, r * 0.016, [0, side * w * 0.97, 0], '#4a5060', {
        rot: [Math.PI / 2, 0, 0],
        finish: RUBBER,
      });
      // Chevron lugs that wrap over the shoulder.
      for (let i = 0; i < 18; i++) {
        const a = ((i + (side > 0 ? 0.5 : 0)) / 18) * Math.PI * 2;
        k.at([Math.cos(a) * r * 0.965, side * w * 0.42, Math.sin(a) * r * 0.965], -a, () =>
          k.box([r * 0.11, w * 0.95, r * 0.12], [0, 0, 0], '#343946', {
            rot: [side * 0.55, 0, 0],
            r: r * 0.018,
            finish: RUBBER,
          }),
        );
      }
    }
    if (rim) {
      k.lathe(
        [
          [r * 0.58, -w * 0.62],
          [r * 0.5, -w * 0.5],
          [r * 0.47, w * 0.2],
          [r * 0.3, w * 0.42],
          [0, w * 0.42],
        ],
        [0, 0, 0],
        rim,
        { segments: 24 },
      );
      k.torus(r * 0.56, r * 0.035, [0, w * 0.6, 0], rim, { rot: [Math.PI / 2, 0, 0] });
      k.cylinder(r * 0.13, w * 0.3, [0, w * 0.5, 0], C.steel, { finish: STEEL });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        k.cylinder(
          r * 0.04,
          w * 0.18,
          [Math.cos(a) * r * 0.24, w * 0.48, Math.sin(a) * r * 0.24],
          C.steel,
          {
            segments: 6,
            finish: STEEL,
          },
        );
      }
    }
  });
}

function shelves(k: Kit, rng: Random) {
  k.at([9.35, 0, -5.45], 0, () => {
    const levels = [0.28, 1.36, 2.44, 3.52];
    for (const x of [-1.95, 0, 1.95])
      for (const z of [-0.5, 0.5]) {
        k.box([0.1, 3.95, 0.1], [x, 1.97, z], C.navy, { r: 0.02 });
        k.box([0.18, 0.05, 0.18], [x, 0.025, z], C.iron);
        for (let i = 0; i < 13; i++)
          k.box([0.04, 0.09, 0.012], [x, 0.3 + i * 0.28, z + 0.05], '#141b30', { r: 0 });
      }
    for (const y of levels) {
      k.plank([4.0, 0.07, 1.06], [0, y, 0], C.wood);
      k.box([4.06, 0.12, 0.05], [0, y - 0.03, 0.53], '#c98f2b', { r: 0.015 });
      for (const x of [-1.86, -0.09, 0.09, 1.86])
        k.cylinder(0.024, 0.03, [x, y - 0.03, 0.56], C.steel, {
          segments: 6,
          rot: [Math.PI / 2, 0, 0],
          finish: STEEL,
        });
    }
    // Cross bracing behind.
    for (const side of [-1, 1])
      k.box([4.6, 0.06, 0.02], [0, 1.9, -0.56], C.iron, { rot: [0, 0, side * 0.68], r: 0 });

    const y0 = levels[0] + 0.035,
      y1 = levels[1] + 0.035,
      y2 = levels[2] + 0.035,
      y3 = levels[3] + 0.035;
    // Bottom: crates, a battery and drums of oil.
    k.at([-1.42, y0, 0], 0.06, () => {
      k.box([0.84, 0.6, 0.74], [0, 0.3, 0], '#b98c57', { tex: region('card'), finish: MATTE });
      k.card(0.36, 0.12, [0.12, 0.17, 0.373], region('fragile'));
    });
    k.at([-0.55, y0, 0.05], -0.1, () => {
      k.box([0.5, 0.4, 0.34], [0, 0.2, 0], C.black);
      k.box([0.52, 0.08, 0.36], [0, 0.42, 0], C.red);
      for (const x of [-0.15, 0.15])
        k.cylinder(0.04, 0.08, [x, 0.5, 0], C.steel, { finish: STEEL });
    });
    for (const [x, z] of [
      [0.42, -0.1],
      [0.92, 0.1],
    ])
      k.at([x, y0, z], x * 2, () => {
        k.cylinder(0.21, 0.62, [0, 0.31, 0], C.teal, { segments: 20 });
        for (const y of [0.02, 0.21, 0.42, 0.61])
          k.torus(0.212, 0.014, [0, y, 0], C.teal, { rot: [Math.PI / 2, 0, 0], segments: 20 });
      });
    k.at([1.5, y0, 0], 0, () => {
      k.box([0.62, 0.05, 0.6], [0, 0.03, 0], C.wood, { tex: region('wood') });
      for (let i = 0; i < 4; i++)
        for (const side of [-1, 1])
          k.plank([0.66, 0.11, 0.03], [0, 0.1 + i * 0.145, side * 0.3], C.wood);
      k.cut(gear(12, 0.26, 0.09), 0.1, [-0.02, 0.62, 0.02], C.steel, {
        finish: STEEL,
        rot: [-0.35, 0, 0.2],
      });
    });
    // First level: jerrycans and cones.
    jerrycan(k, [-1.52, y1, 0.02], 0.12, C.red);
    jerrycan(k, [-0.88, y1, 0.05], -0.08, C.green);
    k.at([-0.32, y1, 0.02], 0.3, () => {
      k.lathe(
        [
          [0.15, 0],
          [0.16, 0.05],
          [0.16, 0.3],
          [0.05, 0.42],
          [0.035, 0.46],
        ],
        [0, 0, 0],
        C.gold,
      );
      k.card(0.18, 0.18, [0, 0.17, 0.163], region('oil'));
      k.tube(
        [
          [0, 0.44, 0],
          [0.05, 0.56, 0],
          [0.2, 0.68, 0],
        ],
        0.014,
        C.steel,
        { finish: STEEL },
      );
    });
    cone(k, [0.42, y1, 0], 0.2, 3);
    cone(k, [1.02, y1, 0.06], -0.15, 1);
    k.box([0.5, 0.36, 0.6], [1.6, y1 + 0.18, 0], '#a97c4b', {
      tex: region('card'),
      finish: MATTE,
      rot: [0, 0.14, 0],
    });
    k.box([0.4, 0.26, 0.42], [1.58, y1 + 0.5, 0], '#c2935e', {
      tex: region('card'),
      finish: MATTE,
      rot: [0, -0.2, 0],
    });
    // Second level: open bins of hardware.
    bin(k, [-1.55, y2, 0.14], 0, C.blue, 'bolts', rng);
    bin(k, [-0.95, y2, 0.14], 0.03, C.gold, 'nuts', rng);
    bin(k, [-0.36, y2, 0.14], -0.03, C.red, 'washers', rng);
    bin(k, [0.4, y2, 0.14], 0, C.teal, 'fuses', rng);
    paintCan(k, [0.98, y2, 0.05], 0.3, 'paintB', '#4aa3c4');
    paintCan(k, [1.4, y2, 0.12], -0.2, 'paintA', C.red);
    paintCan(k, [1.2, y2 + 0.37, 0.08], 0.2, 'paintC', C.green);
    // Top: rolled tarpaulin, a spare tyre and a helmet.
    k.cylinder(0.2, 1.3, [-1.15, y3 + 0.2, 0], '#5f7d5b', {
      rot: [0, 0.05, Math.PI / 2],
      finish: MATTE,
    });
    for (const x of [-1.5, -0.8])
      k.torus(0.205, 0.022, [x, y3 + 0.2, 0], C.darkWood, { rot: [0, Math.PI / 2, 0] });
    k.at([0.05, y3, 0.1], 0.4, () => {
      k.lathe(
        [
          [0.32, 0.03],
          [0.25, 0.05],
          [0.235, 0.15],
          [0.16, 0.26],
          [0, 0.3],
        ],
        [0, 0, 0],
        C.gold,
      );
      k.box([0.06, 0.06, 0.44], [0, 0.26, 0], C.gold);
    });
    tyre(k, [1.2, y3 + 0.17, 0], [0, 0, 0], 0.42, C.cream);
  });
}

function trolley(k: Kit) {
  k.at([4.75, 0, -2.6], -0.42, () => {
    for (const x of [-0.56, 0.56])
      for (const z of [-0.3, 0.3]) {
        k.cylinder(0.12, 0.08, [x, 0.12, z], C.black, { rot: [0, 0, Math.PI / 2], finish: RUBBER });
        k.cylinder(0.055, 0.1, [x, 0.12, z], C.steel, { rot: [0, 0, Math.PI / 2], finish: STEEL });
        k.box([0.16, 0.05, 0.2], [x, 0.26, z], C.iron);
      }
    k.box([1.42, 1.2, 0.86], [0, 0.88, 0], '#2f4a6b', { r: 0.05 });
    const drawers = [0.3, 0.24, 0.2, 0.17, 0.15];
    let y = 0.32;
    drawers.forEach((height, i) => {
      const out = i === 3 ? 0.3 : 0;
      k.box([1.28, height - 0.025, 0.06], [0, y + height / 2, 0.44 + out], '#46698f', { r: 0.022 });
      k.box([1.0, 0.035, 0.05], [0, y + height - 0.06, 0.49 + out], C.steel, {
        finish: STEEL,
        r: 0.014,
      });
      if (out) {
        for (const x of [-0.61, 0.61])
          k.box([0.02, height * 0.7, out], [x, y + height / 2, 0.44 + out / 2], C.iron);
        k.box([1.22, 0.02, out], [0, y + 0.03, 0.44 + out / 2], C.black);
        for (let n = 0; n < 7; n++)
          k.cylinder(0.022, 0.24, [-0.46 + n * 0.15, y + 0.12, 0.6], n % 2 ? C.steel : C.gold, {
            rot: [Math.PI / 2, 0, 0.1],
            segments: 8,
            finish: STEEL,
          });
      } else if (height > 0.18)
        k.box([0.22, 0.08, 0.012], [-0.42, y + height / 2 - 0.02, 0.473], C.cream, { r: 0 });
      y += height;
    });
    k.box([0.2, 0.2, 0.012], [0.42, 0.45, 0.474], '#ffffff', { tex: region('target'), r: 0 });
    // Top tray with a rubber mat and the tools in use.
    k.box([1.5, 0.06, 0.94], [0, 1.5, 0], C.cream);
    k.box([1.32, 0.02, 0.78], [0, 1.535, 0], C.black, { finish: RUBBER });
    for (const z of [-0.45, 0.45]) k.box([1.5, 0.1, 0.04], [0, 1.56, z], C.cream);
    for (const x of [-0.73, 0.73]) k.box([0.04, 0.1, 0.94], [x, 1.56, 0], C.cream);
    k.tube(
      [
        [-0.76, 1.2, -0.3],
        [-0.93, 1.3, -0.3],
        [-0.93, 1.3, 0.3],
        [-0.76, 1.2, 0.3],
      ],
      0.03,
      C.steel,
      { finish: STEEL },
    );
    k.at([-0.28, 1.55, 0.12], [-Math.PI / 2, 0, 1.2], () =>
      k.at([0, 0, 0], 0, () => k.cut(WRENCH, 0.06, [0, 0, 0], '#c6cfdc', { finish: STEEL }), 0.72),
    );
    paintCan(k, [0.46, 1.54, -0.12], 0.4, 'paintB', '#4aa3c4', true);
    k.at([0.08, 1.55, -0.2], 0.3, () => {
      // An open ratchet box.
      k.box([0.44, 0.1, 0.26], [0, 0.05, 0], C.navy);
      k.box([0.44, 0.05, 0.26], [0, 0.2, -0.15], C.navy, { rot: [-1.3, 0, 0] });
      for (let i = 0; i < 6; i++)
        k.cylinder(0.022 + i * 0.003, 0.07, [-0.16 + i * 0.065, 0.12, 0.02], C.steel, {
          segments: 8,
          finish: STEEL,
        });
    });
    k.box([0.34, 0.035, 0.26], [-0.5, 1.6, 0.36], '#c9b48c', { rot: [0.5, 0.2, 0], finish: MATTE });
  });
}

function hoist(k: Kit) {
  // An engine crane with an engine on the chain.
  k.at([7.15, 0, -3.0], -0.62, () => {
    for (const side of [-1, 1]) {
      k.box([0.14, 0.14, 2.3], [side * 0.62, 0.2, 0.45], C.gold, { rot: [0, side * -0.1, 0] });
      for (const z of [-0.6, 1.5])
        k.cylinder(0.1, 0.09, [side * (0.7 - z * 0.06), 0.1, z], C.black, {
          rot: [0, 0, Math.PI / 2],
          finish: RUBBER,
        });
    }
    k.box([1.5, 0.16, 0.2], [0, 0.22, -0.62], C.gold);
    k.box([0.2, 2.5, 0.22], [0, 1.45, -0.62], C.gold);
    k.box([0.205, 0.34, 0.225], [0, 0.72, -0.62], '#ffffff', { tex: region('hazard'), r: 0.01 });
    for (const side of [-1, 1])
      k.box([0.07, 1.15, 0.07], [side * 0.33, 0.72, -0.62], C.gold, { rot: [0, 0, side * 0.52] });
    k.box([0.17, 0.2, 2.5], [0, 2.93, 0.42], C.gold, { rot: [-0.24, 0, 0] });
    k.box([0.13, 0.15, 0.7], [0, 3.26, 1.75], C.steel, { rot: [-0.24, 0, 0], finish: STEEL });
    // Lifting ram.
    k.cylinder(0.09, 0.95, [0, 1.75, -0.24], C.red, { rot: [0.42, 0, 0] });
    k.cylinder(0.05, 0.9, [0, 2.46, 0.08], C.steel, { rot: [0.42, 0, 0], finish: STEEL });
    k.box([0.05, 0.05, 0.7], [0.15, 1.36, -0.14], C.iron, { rot: [-0.7, 0, 0] });
    // Chain, hook and engine.
    for (let i = 0; i < 11; i++)
      k.torus(0.05, 0.016, [0, 3.18 - i * 0.082, 1.92], C.steel, {
        rot: [0, i % 2 ? Math.PI / 2 : 0, 0],
        finish: STEEL,
        segments: 10,
      });
    k.torus(0.1, 0.028, [0, 2.18, 1.92], C.red, { arc: 4.6, rot: [0, 0, -2.2], segments: 14 });
    k.at([0, 1.42, 1.92], 0.5, () => {
      for (const side of [-1, 1])
        k.tube(
          [
            [0, 0.68, 0],
            [side * 0.2, 0.46, 0],
            [side * 0.36, 0.26, 0],
          ],
          0.018,
          C.steel,
          { finish: STEEL },
        );
      k.box([0.96, 0.5, 0.5], [0, 0, 0], '#6d7686', { finish: [0.5, 0.5, 0] });
      k.box([0.84, 0.18, 0.42], [0, -0.32, 0], C.black);
      k.box([0.9, 0.16, 0.36], [0, 0.32, 0], C.teal);
      for (let i = 0; i < 4; i++) {
        const x = -0.33 + i * 0.22;
        k.cylinder(0.045, 0.1, [x, 0.42, 0], C.gold, { segments: 8 });
        k.tube(
          [
            [x, 0.12, 0.22],
            [x, 0.12, 0.4],
            [x + 0.03, -0.08, 0.44],
          ],
          0.05,
          '#a5674a',
          { finish: STEEL },
        );
        k.box([0.02, 0.36, 0.54], [x + 0.11, 0, 0], '#565f70');
      }
      k.cylinder(0.05, 0.9, [0, -0.12, 0.44], '#a5674a', {
        rot: [0, 0, Math.PI / 2],
        finish: STEEL,
      });
      k.cylinder(0.2, 0.08, [-0.54, -0.04, 0], C.iron, { rot: [0, 0, Math.PI / 2] });
      k.cylinder(0.11, 0.1, [-0.55, 0.22, 0.05], C.iron, { rot: [0, 0, Math.PI / 2] });
      for (const side of [-1, 1])
        k.tube(
          [
            [-0.55, 0.24, 0.05 + side * 0.1],
            [-0.55, 0.08, side * 0.17],
            [-0.55, -0.04, side * 0.21],
          ],
          0.016,
          C.black,
          { finish: RUBBER },
        );
    });
  });
}

function bench(k: Kit, rng: Random) {
  k.at([-0.05, 0, -5.55], 0, () => {
    for (let i = 0; i < 3; i++)
      k.plank([4.5, 0.12, 0.35], [0, 1.16, -0.38 + i * 0.36], i % 2 ? '#b27a46' : C.wood);
    for (const x of [-2.05, 2.05])
      for (const z of [-0.42, 0.42]) k.box([0.14, 1.1, 0.14], [x, 0.55, z], C.iron);
    k.plank([4.1, 0.07, 0.9], [0, 0.3, 0], C.darkWood);
    k.at([1.35, 0, 0.02], 0, () => {
      k.box([1.0, 0.72, 0.86], [0, 0.72, 0], C.navy);
      for (let i = 0; i < 3; i++) {
        k.box([0.92, 0.2, 0.05], [0, 0.48 + i * 0.235, 0.44], '#3a4d7e', { r: 0.02 });
        k.cylinder(0.035, 0.06, [0, 0.48 + i * 0.235, 0.49], C.gold, { rot: [Math.PI / 2, 0, 0] });
      }
    });
    // Vice.
    k.at([-1.6, 1.22, 0.28], 0.2, () => {
      k.cylinder([0.13, 0.18], 0.1, [0, 0.05, 0], C.teal);
      k.box([0.2, 0.18, 0.44], [0, 0.18, 0], C.teal);
      k.box([0.36, 0.2, 0.09], [0, 0.32, -0.04], C.teal);
      k.box([0.36, 0.2, 0.09], [0, 0.32, 0.18], C.teal);
      k.cylinder(0.028, 0.36, [0, 0.2, 0.36], C.steel, { rot: [Math.PI / 2, 0, 0], finish: STEEL });
      k.cylinder(0.018, 0.42, [0, 0.2, 0.52], C.steel, { rot: [0, 0, 1.1], finish: STEEL });
    });
    // Cantilever toolbox, blueprint, mug, cans.
    k.at([-0.62, 1.22, 0.04], -0.12, () => {
      k.box([0.84, 0.3, 0.38], [0, 0.15, 0], C.red);
      k.box([0.86, 0.08, 0.4], [0, 0.32, 0], '#8f2f26');
      k.box([0.36, 0.05, 0.05], [0, 0.48, 0], C.black);
      for (const x of [-0.16, 0.16]) k.box([0.04, 0.14, 0.05], [x, 0.42, 0], C.black);
      for (const x of [-0.26, 0.26])
        k.box([0.08, 0.12, 0.03], [x, 0.26, 0.2], C.steel, { finish: STEEL });
    });
    k.box([0.86, 0.012, 0.6], [0.35, 1.23, 0.1], '#ffffff', {
      tex: region('blueprint'),
      finish: MATTE,
      rot: [0, 0.16, 0],
      r: 0,
    });
    k.lathe(
      [
        [0.085, 0],
        [0.09, 0.2],
        [0.075, 0.2],
        [0.07, 0.04],
        [0, 0.04],
      ],
      [0.86, 1.23, 0.24],
      C.cream,
    );
    k.torus(0.055, 0.016, [0.965, 1.33, 0.24], C.cream, { segments: 12 });
    paintCan(k, [1.3, 1.22, -0.16], 0.4, 'paintC', '#5fae55', true);
    paintCan(k, [1.75, 1.22, -0.08], 0.15, 'paintA', C.red);
    for (let i = 0; i < 8; i++)
      k.cylinder(0.035, 0.03, [0.98 + rng.next() * 0.5, 1.235, 0.2 + rng.next() * 0.2], C.steel, {
        segments: 6,
        finish: STEEL,
      });
    // Under the bench.
    jerrycan(k, [-1.4, 0.34, 0.1], 0.2, C.green, true);
    k.box([0.8, 0.5, 0.6], [-0.4, 0.6, 0], '#b98c57', { tex: region('card'), finish: MATTE });
  });
}

function door(k: Kit) {
  k.at([-5.4, 0, WALL], 0, () => {
    const w = 5,
      h = 4.05;
    // Frame.
    for (const side of [-1, 1]) {
      k.box([0.3, h + 0.2, 0.34], [side * (w / 2 + 0.12), (h + 0.2) / 2, 0.12], C.navy);
      k.box([1.0, 0.34, 0.36], [side * (w / 2 + 0.12), 0.55, 0.13], '#ffffff', {
        tex: region('hazard'),
        rot: [0, 0, Math.PI / 2],
        r: 0.01,
      });
      k.box([0.12, h, 0.12], [side * (w / 2 - 0.08), h / 2, 0.24], C.iron);
    }
    k.box([w + 0.7, 0.62, 0.56], [0, h + 0.36, 0.24], C.navy, { r: 0.08 });
    for (let i = 0; i < 9; i++)
      k.cylinder(0.035, 0.03, [-2.4 + i * 0.6, h + 0.55, 0.53], C.steel, {
        rot: [Math.PI / 2, 0, 0],
        segments: 6,
        finish: STEEL,
      });
    // Slats: ribbed sections with one glazed row.
    const slat = '#8d95a6';
    const row = 0.27;
    for (let i = 0; i < 15; i++) {
      const y = 0.24 + i * row;
      if (y > 2.2 && y < 2.98) continue;
      k.box([w - 0.2, row - 0.02, 0.12], [0, y, 0.12], i % 2 ? slat : '#848c9e', {
        tex: region('slats'),
        r: 0.045,
      });
      // A rolled bead stiffens every slat.
      k.box([w - 0.24, 0.05, 0.05], [0, y - 0.01, 0.185], '#a3abbb', {
        tex: region('white'),
        r: 0.02,
      });
    }
    k.box([w - 0.2, 0.86, 0.08], [0, 2.58, 0.1], slat, { tex: region('slats') });
    for (let i = 0; i < 4; i++)
      k.at([-1.77 + i * 1.18, 2.58, 0.15], 0, () => {
        k.cut(roundedPanel(1.02, 0.7, 0.14), 0.07, [0, 0, -0.01], C.navy);
        k.cut(roundedPanel(0.84, 0.52, 0.08), 0.03, [0, 0, 0.05], '#ffffff', {
          tex: pane('window', i, 4),
          finish: [0.4, 0, 0.62],
          bevel: 0.006,
        });
        k.box([0.045, 0.54, 0.05], [0, 0, 0.08], C.navy, { r: 0.01 });
      });
    // The sun finds the gap under the door.
    k.box([w - 0.2, 0.05, 0.03], [0, 0.03, 0.08], '#ffd694', {
      finish: [0.6, 0, 1.3],
      tex: region('white'),
      r: 0,
    });
    k.box([w - 0.2, 0.1, 0.16], [0, 0.1, 0.12], C.black, { finish: RUBBER });
    k.box([0.5, 0.07, 0.08], [0, 0.42, 0.22], C.steel, { finish: STEEL });
    // Pull chain.
    for (let i = 0; i < 24; i++)
      k.torus(0.034, 0.011, [2.34, 3.7 - i * 0.075, 0.34], C.steel, {
        rot: [0, i % 2 ? Math.PI / 2 : 0, 0],
        finish: STEEL,
        segments: 8,
      });
    k.box([0.95, 0.32, 0.03], [-1.5, 1.46, 0.19], '#ffffff', { tex: region('danger'), r: 0.012 });
  });
}

function barnLamp(k: Kit, x: number) {
  k.at([x, 4.5, WALL], 0, () => {
    k.cylinder(0.12, 0.06, [0, 0, 0.04], C.iron, { rot: [Math.PI / 2, 0, 0] });
    k.tube(
      [
        [0, 0, 0.05],
        [0, 0.24, 0.3],
        [0, 0.26, 0.66],
        [0, 0.08, 0.82],
      ],
      0.032,
      C.iron,
    );
    k.at([0, 0, 0.86], [0.16, 0, 0], () => lampShade(k, 0.3, C.teal));
  });
}

function lampShade(k: Kit, size: number, color: string) {
  k.lathe(
    [
      [size * 1.12, -size * 0.62],
      [size * 1.08, -size * 0.5],
      [size * 0.72, -size * 0.1],
      [size * 0.34, size * 0.06],
      [size * 0.27, size * 0.4],
      [0, size * 0.44],
    ],
    [0, 0, 0],
    color,
    { segments: 24 },
  );
  k.lathe(
    [
      [size * 0.3, 0],
      [size * 0.68, -size * 0.13],
      [size * 1.05, -size * 0.52],
      [size * 1.12, -size * 0.62],
    ].reverse() as [number, number][],
    [0, 0, 0],
    '#ffd79a',
    { segments: 24, finish: [0.6, 0, 0.8], tex: region('white') },
  );
  k.sphere(size * 0.42, [0, -size * 0.3, 0], '#fff0c8', { finish: GLOW, tex: region('white') });
}

function sign(k: Kit) {
  k.at([5.0, 3.2, WALL + 0.2], 0, () => {
    const w = 3.7,
      h = 1.02;
    k.cut(roundedPanel(w + 0.14, h + 0.14, 0.2), 0.16, [0, 0, -0.1], C.darkWood, {
      tex: region('wood'),
    });
    // Lit from within, brightest where the letters are.
    k.cut(roundedPanel(w, h, 0.16), 0.12, [0, 0, 0.02], '#fff3dd', {
      tex: region('garage'),
      bevel: 0.02,
      finish: [0.55, 0, 0.62],
    });
    // Marquee bulbs around the rim.
    const bulbs: [number, number][] = [];
    for (let i = 0; i < 15; i++) {
      const x = -w / 2 + 0.17 + (i * (w - 0.34)) / 14;
      bulbs.push([x, h / 2 + 0.005], [x, -h / 2 - 0.005]);
    }
    for (const y of [-0.26, 0, 0.26]) bulbs.push([-w / 2 - 0.005, y], [w / 2 + 0.005, y]);
    for (const [x, y] of bulbs) {
      k.cylinder(0.036, 0.04, [x, y, 0.12], C.iron, { rot: [Math.PI / 2, 0, 0], segments: 8 });
      k.sphere(0.036, [x, y, 0.16], '#f3c778', { finish: [0.4, 0, 0.8], tex: region('white') });
    }
    for (const x of [-1.2, 1.2]) k.cylinder(0.02, 0.5, [x, h / 2 + 0.3, 0], C.iron);
  });
}

function wallDressing(k: Kit) {
  // Wainscot boards, a chair rail and timber posts.
  const rng = new Random(5);
  const board = 0.46;
  for (let x = -14; x < 14; x += board) {
    const centre = x + board / 2;
    if (centre > -8.15 && centre < -2.65) continue;
    const tone = ['#2b3a60', '#2f3f67', '#273559'][Math.floor(rng.next() * 3)];
    k.plank([board - 0.018, 1.36, 0.07], [centre, 0.76, WALL + 0.04], tone, { r: 0.018 });
  }
  for (const [x, width] of [
    [-11.1, 5.8],
    [5.7, 16.6],
  ]) {
    k.box([width, 0.13, 0.15], [x, 1.5, WALL + 0.07], '#c08c33', { r: 0.03 });
    k.box([width, 0.16, 0.12], [x, 0.08, WALL + 0.06], '#1c2645', { r: 0.03 });
  }
  for (const x of [-8.3, -2.62, 2.68, 7.12, 11.65]) {
    k.plank([0.3, 10.8, 0.26], [x, 5.4, WALL + 0.12], C.darkWood, { r: 0.04 });
    for (const y of [0.16, 5.16, 7.85]) k.box([0.38, 0.4, 0.34], [x, y, WALL + 0.13], C.iron);
  }
  for (const y of [5.16, 7.85])
    k.plank([28, 0.32, 0.3], [0, y, WALL + 0.14], C.darkWood, { r: 0.04 });

  // A few proud bricks break up the wall.
  for (let i = 0; i < 110; i++) {
    const row = Math.floor(rng.next() * 72);
    const x = -13 + Math.floor(rng.next() * 90) * 0.2857 + (row % 2) * 0.143;
    k.box([0.27, 0.112, 0.06], [x + 0.143, 1.7 + row * 0.125 - 0.0625 + 0.05, WALL], '#707b98', {
      finish: MATTE,
      r: 0.018,
    });
  }

  // High windows onto the late afternoon, and an extractor fan.
  for (const x of [-5.4, 0.05])
    k.at([x, 6.5, WALL + 0.04], 0, () => {
      k.box([4.3, 1.72, 0.1], [0, 0, 0], C.navy, { r: 0.04 });
      for (let i = 0; i < 4; i++)
        for (const row of [0, 1])
          k.box([0.94, 0.7, 0.04], [-1.53 + i * 1.02, 0.39 - row * 0.78, 0.05], '#e6dfd6', {
            tex: pane('night', i, 4, row, 2),
            finish: [0.3, 0, 0.5],
            r: 0,
          });
      k.plank([4.6, 0.12, 0.34], [0, -0.92, 0.12], C.darkWood);
    });
  k.at([9.4, 6.5, WALL + 0.1], 0, () => {
    k.box([1.9, 1.9, 0.2], [0, 0, 0], C.iron, { r: 0.08 });
    k.cylinder(0.82, 0.06, [0, 0, 0.09], '#10162a', { rot: [Math.PI / 2, 0, 0], segments: 32 });
    for (let i = 0; i < 5; i++)
      k.at([0, 0, 0.17], [0, 0, (i / 5) * Math.PI * 2 + 0.3], () =>
        k.box([0.32, 0.6, 0.03], [0.02, 0.42, 0], C.steel, { rot: [0, 0.5, 0], finish: STEEL }),
      );
    k.cylinder(0.15, 0.2, [0, 0, 0.18], C.gold, { rot: [Math.PI / 2, 0, 0] });
    for (const r of [0.32, 0.56, 0.82]) k.torus(r, 0.022, [0, 0, 0.28], C.black, { segments: 32 });
    for (let i = 0; i < 4; i++)
      k.box([1.64, 0.03, 0.03], [0, 0, 0.27], C.black, { rot: [0, 0, (i * Math.PI) / 4], r: 0 });
  });
  k.box([1.5, 1.0, 0.4], [4.9, 6.4, WALL + 0.24], '#50607c', { r: 0.08 });
  for (let i = 0; i < 6; i++)
    k.box([1.24, 0.07, 0.05], [4.9, 6.06 + i * 0.14, WALL + 0.45], '#2a3450', { r: 0.01 });

  // Posters, clock and scoreboard.
  const poster = (name: RegionName, w: number, h: number, at: Vec, lean: number) => {
    k.at(at, [0, 0, lean], () => {
      k.box([w, h, 0.015], [0, 0, 0], '#ffffff', { tex: region(name), finish: MATTE, r: 0 });
      for (const x of [-1, 1])
        k.box([0.16, 0.05, 0.004], [x * w * 0.45, h * 0.48, 0.012], '#d8c48f', {
          rot: [0, 0, x * -0.7],
          r: 0,
          tex: region('white'),
        });
    });
  };
  poster('wanted', 0.72, 0.96, [3.42, 2.05, WALL + 0.03], 0.03);
  poster('safety', 0.66, 0.88, [-9.0, 2.75, WALL + 0.03], -0.02);
  poster('calendar', 0.52, 0.73, [6.55, 2.0, WALL + 0.03], -0.03);
  poster('blueprint', 1.15, 0.8, [5.55, 2.1, WALL + 0.03], 0.015);
  k.at([-10.35, 3.1, WALL + 0.05], 0, () => {
    k.box([1.7, 1.06, 0.08], [0, 0, 0], C.darkWood, { r: 0.03 });
    k.box([1.56, 0.92, 0.04], [0, 0, 0.035], '#ffffff', {
      tex: region('days'),
      finish: MATTE,
      r: 0.01,
    });
  });
  k.at([4.42, 2.06, WALL + 0.06], [Math.PI / 2, 0, 0], () => {
    k.cylinder(0.32, 0.09, [0, 0, 0], C.red, { segments: 28 });
    k.torus(0.31, 0.035, [0, 0.045, 0], C.red, { rot: [Math.PI / 2, 0, 0], segments: 28 });
  });
  k.cut(disc(0.28), 0.01, [4.42, 2.06, WALL + 0.11], '#ffffff', {
    tex: region('clock'),
    bevel: 0,
    finish: MATTE,
  });

  // Pipes and conduit.
  const pipe = (points: Vec[], radius: number, color: string) => {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const across = Math.abs(b[0] - a[0]) > 0.01;
      k.cylinder(radius, length, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], color, {
        rot: across ? [0, 0, Math.PI / 2] : [0, 0, 0],
        segments: 12,
        finish: [0.45, 0.3, 0],
      });
      k.sphere(radius * 1.35, b, color, { finish: [0.45, 0.3, 0] });
    }
  };
  pipe(
    [
      [-13, 8.4, WALL + 0.32],
      [13, 8.4, WALL + 0.32],
    ],
    0.13,
    '#6f7f98',
  );
  pipe(
    [
      [2.98, 8.4, WALL + 0.16],
      [2.98, 1.75, WALL + 0.16],
    ],
    0.05,
    '#b0683f',
  );
  // Air valve and gauge at the end of the drop.
  k.box([0.2, 0.3, 0.16], [2.98, 1.86, WALL + 0.18], C.navy);
  k.at([2.98, 2.18, WALL + 0.24], [Math.PI / 2, 0, 0], () =>
    k.cylinder(0.11, 0.08, [0, 0, 0], C.gold, { segments: 18 }),
  );
  k.cut(disc(0.09), 0.01, [2.98, 2.18, WALL + 0.285], '#ffffff', {
    tex: region('gauge'),
    bevel: 0,
    finish: MATTE,
  });

  // Fire point left of the door.
  k.at([-8.95, 0, WALL + 0.3], 0, () => {
    k.lathe(
      [
        [0.15, 0.55],
        [0.17, 0.58],
        [0.17, 1.2],
        [0.09, 1.34],
        [0.05, 1.4],
      ],
      [0, 0, 0],
      C.red,
    );
    k.box([0.2, 0.08, 0.1], [0.03, 1.46, 0], C.black);
    k.tube(
      [
        [0.05, 1.42, 0.02],
        [0.24, 1.36, 0.05],
        [0.24, 0.95, 0.08],
      ],
      0.022,
      C.black,
      { finish: RUBBER },
    );
  });
}

function drumsAndTyres(k: Kit) {
  const drum = (at: Vec, color: string, turn: number) =>
    k.at(at, turn, () => {
      k.lathe(
        [
          [0.38, 0],
          [0.4, 0.03],
          [0.385, 0.06],
          [0.385, 0.36],
          [0.41, 0.4],
          [0.385, 0.44],
          [0.385, 0.76],
          [0.41, 0.8],
          [0.385, 0.84],
          [0.385, 1.12],
          [0.4, 1.16],
          [0.37, 1.17],
          [0.36, 1.13],
          [0, 1.13],
        ],
        [0, 0, 0],
        color,
        { segments: 26 },
      );
      k.cylinder(0.05, 0.05, [0.2, 1.15, 0.1], C.steel, { finish: STEEL, segments: 8 });
      k.at([0, 0.6, 0], 0, () => k.card(0.4, 0.3, [0, 0, 0.392], region('oil')));
    });
  drum([-9.6, 0, -4.9], C.blue, 0.4);
  drum([-10.5, 0, -5.2], C.gold, -0.2);
  drum([-10.15, 0, -4.25], C.teal, 0.1);
  // Tyre stack by the wall, with one leaning on it.
  tyre(k, [3.55, 0.26, -4.75], [0, 0.1, 0], 0.62);
  tyre(k, [3.6, 0.75, -4.7], [0, 0.4, 0], 0.62);
  tyre(k, [3.53, 1.24, -4.77], [0, 0.8, 0], 0.62, C.gold);
  tyre(k, [4.5, 0.55, -5.05], [Math.PI / 2 - 0.26, 0, -0.1], 0.58, C.cream);
  cone(k, [-2.35, 0, -4.35], 0.3);
  cone(k, [-8.05, 0, -4.9], -0.2);
  cone(k, [6.05, 0, -0.55], 0.5);
  jerrycan(k, [5.62, 0, -4.9], -0.3, C.red);
  // Oil drain pan with a funnel.
  k.at([6.35, 0, -1.55], 0.3, () => {
    k.lathe(
      [
        [0.3, 0.01],
        [0.36, 0.14],
        [0.385, 0.14],
        [0.385, 0.16],
        [0.33, 0.16],
        [0.28, 0.05],
        [0, 0.05],
      ],
      [0, 0, 0],
      C.black,
      { finish: RUBBER },
    );
    k.cylinder(0.27, 0.01, [0, 0.07, 0], '#0c0d14', { finish: [0.08, 0, 0] });
  });
}

function floorHardware(k: Kit) {
  // Iron drain grates.
  for (const [x, z] of [
    [5.55, 1.6],
    [-5.6, 1.4],
  ])
    k.at([x, 0.004, z], 0, () => {
      k.box([1.0, 0.03, 0.64], [0, 0, 0], '#596274', { r: 0.012, finish: STEEL });
      for (let i = 0; i < 9; i++)
        k.box([0.055, 0.012, 0.5], [-0.38 + i * 0.095, 0.0135, 0], '#0d101a', { r: 0 });
      for (const cx of [-0.46, 0.46])
        for (const cz of [-0.28, 0.28])
          k.cylinder(0.02, 0.012, [cx, 0.02, cz], C.steel, { segments: 6, finish: STEEL });
    });
  // Air hose from the wall valve to the front of the turntable.
  k.tube(
    [
      [2.98, 1.72, WALL + 0.22],
      [2.98, 1.0, WALL + 0.42],
      [2.86, 0.06, WALL + 0.75],
      [2.55, 0.04, -4.1],
      [4.3, 0.04, -3.55],
      [5.75, 0.04, -2.35],
      [6.95, 0.04, -0.7],
      [6.3, 0.04, 0.5],
      [5.3, 0.04, 0.2],
      [4.7, 0.04, 0.85],
      [4.75, 0.04, 1.9],
      [4.45, 0.05, 2.45],
    ],
    0.034,
    '#cf6a2c',
    { finish: [0.5, 0, 0], tex: region('white') },
    110,
  );
  k.at([4.42, 0.06, 2.56], 0.45, () => {
    k.cylinder(0.035, 0.24, [0, 0, 0.1], C.steel, { rot: [Math.PI / 2, 0, 0], finish: STEEL });
    k.box([0.07, 0.08, 0.3], [0, 0.01, 0.28], C.navy);
    k.box([0.06, 0.07, 0.2], [0.09, 0, 0.18], C.navy, { rot: [0, 0.9, 0] });
    k.cylinder([0.012, 0.02], 0.2, [0, 0.02, 0.52], C.steel, {
      rot: [Math.PI / 2, 0, 0],
      finish: STEEL,
    });
  });
  // A creeper and a wrench left out on the right.
  k.at([9.3, 0, 1.5], -0.9, () => {
    k.box([0.8, 0.07, 1.7], [0, 0.15, 0], C.wood, { tex: region('wood') });
    k.box([0.7, 0.07, 0.36], [0, 0.21, -0.6], C.red, { finish: RUBBER });
    for (const x of [-0.32, 0.32])
      for (const z of [-0.7, 0.7]) k.sphere(0.06, [x, 0.06, z], C.black, { finish: RUBBER });
  });
}

function ceiling(k: Kit) {
  for (const z of [-4.2, -0.6, 3]) {
    k.plank([28, 0.44, 0.32], [0, 10.3, z], C.darkWood, { r: 0.05 });
    for (const x of [-8.3, -2.62, 2.68, 7.12, 11.65])
      k.box([0.42, 0.56, 0.4], [x, 10.3, z], C.iron);
  }
  for (const x of CEILING_LAMPS)
    k.at([x, 5.95, -1.6], 0, () => {
      k.cylinder(0.03, 5, [0, 2.7, 0], C.black, { segments: 8 });
      lampShade(k, 0.62, C.navy);
    });
  // The big lamp above the turntable.
  k.at([0, 10.05, -0.1], 0, () => lampShade(k, 0.85, C.gold));
  k.at([9.4, 5.3, -4.2], 0, () => {
    k.cylinder(0.025, 5.6, [0, 2.9, 0], C.black, { segments: 8 });
    lampShade(k, 0.4, C.navy);
  });
  // Bunting between the posts.
  const flags = [C.red, C.gold, C.teal, C.cream, C.orange, C.blue];
  let n = 0;
  for (const [x0, x1, z, y] of [
    [-8.3, -2.62, WALL + 0.62, 5.5],
    [-2.62, 2.68, WALL + 0.62, 5.4],
    [2.68, 7.12, WALL + 0.62, 5.4],
    [7.12, 11.65, WALL + 0.62, 5.5],
  ]) {
    const sag = 0.62;
    const at = (t: number): Vec => [
      x0 + (x1 - x0) * t,
      y - sag * 4 * t * (1 - t),
      z + Math.sin(t * Math.PI) * 0.1,
    ];
    k.tube(
      Array.from({ length: 9 }, (_, i) => at(i / 8)),
      0.014,
      C.cream,
      { tex: region('white') },
    );
    const count = Math.round((x1 - x0) / 0.44);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const slope = (-sag * 4 * (1 - 2 * t)) / (x1 - x0);
      k.at(at(t), [0.12 * Math.sin(i * 2.1), 0, Math.atan(slope)], () =>
        k.cut(
          outline([
            [-0.16, 0],
            [0, -0.37],
            [0.16, 0],
          ]),
          0.012,
          [0, 0, 0],
          flags[n++ % flags.length],
          { bevel: 0.003, finish: MATTE },
        ),
      );
    }
  }
}

function sideWalls(k: Kit) {
  const rng = new Random(15);
  for (const side of [-1, 1])
    k.at([side * 14, 0, 0], side * -Math.PI * 0.5, () => {
      // Local x runs along the wall, and z points into the room.
      for (let x = -6.2; x < 24; x += 0.62)
        k.plank(
          [0.6, 1.36, 0.07],
          [side * x, 0.76, 0.04],
          rng.next() < 0.5 ? '#2b3a60' : '#273559',
          {
            r: 0.018,
          },
        );
      k.box([32, 0.13, 0.15], [side * 9.7, 1.5, 0.07], '#c08c33', { r: 0.03 });
      for (const x of [-2.2, 2.6, 7.4, 12.2, 17])
        k.plank([0.3, 10.8, 0.26], [side * x, 5.4, 0.12], C.darkWood, { r: 0.04 });
      for (const y of [5.16, 7.85])
        k.plank([32, 0.32, 0.3], [side * 9.7, y, 0.14], C.darkWood, { r: 0.04 });
      // A ladder on hooks and a pair of spare belts.
      k.at([side * 0.2, 3.3, 0.2], 0, () => {
        for (const y of [-0.27, 0.27]) k.plank([4.2, 0.09, 0.09], [0, y, 0], C.wood);
        for (let i = 0; i < 11; i++)
          k.cylinder(0.03, 0.54, [-1.9 + i * 0.38, 0, 0], C.wood, { segments: 8 });
      });
      for (const x of [-4.2, -3.5])
        k.torus(0.46, 0.05, [side * x, 3.2 + x * 0.1, 0.12], C.black, { finish: RUBBER });
    });
  // Enough interest for ultra-wide screens: lockers left, pallets right.
  k.at([-13.4, 0, -3.4], Math.PI / 2, () => {
    for (let i = 0; i < 4; i++)
      k.at([-1.5 + i, 0, 0], 0, () => {
        k.box([0.94, 2.7, 0.7], [0, 1.42, 0], i % 2 ? '#46617f' : '#3d5674');
        k.box([0.82, 2.5, 0.05], [0, 1.42, 0.35], i % 2 ? '#4e6b8b' : '#456180', { r: 0.02 });
        for (let n = 0; n < 4; n++)
          k.box([0.4, 0.035, 0.02], [0, 2.4 - n * 0.09, 0.385], '#1a2136', { r: 0 });
        k.box([0.05, 0.22, 0.05], [0.3, 1.4, 0.39], C.steel, { finish: STEEL });
      });
  });
  k.at([12.7, 0, -4.6], -0.3, () => {
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < 5; i++)
        k.plank([1.5, 0.05, 0.2], [0, 0.17 + layer * 0.22, -0.5 + i * 0.25], C.wood);
      for (const x of [-0.6, 0, 0.6])
        k.box([0.12, 0.12, 1.2], [x, 0.08 + layer * 0.22, 0], C.darkWood, { tex: region('wood') });
    }
    k.box([1.1, 0.8, 0.9], [0, 1.08, 0], '#b98c57', { tex: region('card'), finish: MATTE });
    k.card(0.5, 0.17, [0.1, 0.95, 0.455], region('fragile'));
  });
}

export function furnish() {
  const k = new Kit();
  const rng = new Random(1207);
  door(k);
  wallDressing(k);
  pegboard(k);
  bench(k, rng);
  sign(k);
  shelves(k, rng);
  trolley(k);
  hoist(k);
  drumsAndTyres(k);
  floorHardware(k);
  ceiling(k);
  sideWalls(k);
  for (const x of WALL_LAMPS) barnLamp(k, x);
  return k;
}

export function shell() {
  const walls = new Kit();
  const wall = '#616c88';
  walls.sheet([-14, 1.4, WALL], [1, 0, 0], [0, 1, 0], [28, 10], 0.25, [4, 2], wall);
  walls.sheet([-14, 0, 32], [0, 0, -1], [0, 1, 0], [38.2, 11.4], 0.6, [4, 2], wall);
  walls.sheet([14, 0, WALL], [0, 0, 1], [0, 1, 0], [38.2, 11.4], 0.6, [4, 2], wall);
  // One-sided: a camera pulled back far enough to rise above it sees through.
  walls.sheet([-14, 11.4, WALL], [1, 0, 0], [0, 0, 1], [28, 38.2], 1, [4, 2], '#2a3350');
  const floor = new Kit();
  // Fine enough for the lamp light where it can be seen, coarse behind the camera.
  for (const [front, depth, step] of [
    [16, 22.2, 0.25],
    [32, 16, 1],
  ])
    floor.sheet(
      [-14, 0, front],
      [1, 0, 0],
      [0, 0, -1],
      [28, depth],
      step,
      [4, 4],
      '#7c808f',
      [0.62, 0, 0],
    );
  return { walls, floor };
}

/** What casts baked shadows, as solid boxes. */
export const BLOCKERS: Blocker[] = [
  [-3.0, 0.0, -3.0, 3.0, 0.32, 3.0], // turntable
  [-2.3, 1.08, -6.1, 2.2, 1.22, -5.0], // bench top
  [0.8, 0.36, -6.0, 1.8, 1.08, -5.1], // bench drawers
  [7.35, 0.24, -5.98, 11.35, 0.32, -4.92], // shelf boards
  [7.35, 1.32, -5.98, 11.35, 1.4, -4.92],
  [7.35, 2.4, -5.98, 11.35, 2.48, -4.92],
  [7.35, 3.48, -5.98, 11.35, 3.56, -4.92],
  [4.0, 0.28, -3.1, 5.5, 1.5, -2.1], // trolley
  [2.95, 0.0, -5.35, 4.15, 1.5, -4.15], // tyres
  [6.2, 1.0, -1.9, 7.0, 1.7, -1.0], // engine
  [-10.9, 0.0, -5.6, -9.2, 1.15, -3.9], // drums
  [3.1, 2.62, -6.2, 6.9, 3.78, -5.98], // sign
  [-2.42, 1.56, -6.2, 2.5, 3.7, -5.98], // pegboard
];

/** x, z, width and depth of what stands on the floor. */
export const FOOTPRINTS = [
  [-0.05, -5.55, 4.4, 1.0],
  [9.35, -5.45, 4.0, 1.1],
  [4.75, -2.6, 1.3, 0.95],
  [3.55, -4.75, 1.0, 1.0],
  [4.5, -5.1, 0.9, 0.4],
  [7.0, -3.0, 1.1, 0.9],
  [-9.6, -4.9, 0.6, 0.6],
  [-10.5, -5.2, 0.6, 0.6],
  [-10.15, -4.25, 0.6, 0.6],
  [-2.35, -4.35, 0.4, 0.4],
  [6.05, -0.55, 0.4, 0.4],
  [5.62, -4.9, 0.45, 0.25],
  [6.35, -1.55, 0.6, 0.6],
  [9.3, 1.5, 1.2, 1.2],
  [0, -6.1, 28, 0.1],
] as const;
