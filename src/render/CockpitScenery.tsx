import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, type Group, MeshBasicMaterial } from 'three';
import type { Arena } from '../sim/data';
import {
  AMBER,
  BRICK,
  church,
  CREAM,
  house,
  INK,
  risingTower,
  shed,
  silo,
  skyCrane,
  SLATE,
  steelFrame,
  STONE,
  TILE,
  wires,
} from './buildings';
import { bunting, LOW } from './dressing';
import { Plants } from './Foliage';
import { Grandstands } from './Grandstand';
import { countyDuck, crookedMill, waterTower } from './landmarks';
import { useCalm, useQuality } from './motion';
import { PropKit } from './prop-kit';
import { daylight, greatWheel, town } from './skyline';
import { propPaint } from './surface-paint';
import { container } from './yard-dressing';

// What stands beyond the fence, for the eye of a driver: things to look into close by, whole
// buildings behind them and a pale skyline at the end. From above only the nearest of it fills the
// corners of the picture, without wires and flags. Nothing here reaches into the arena or stands before a gate.

const TIMBER = '#8a5d3b';

type Spot = [x: number, z: number, turn: number];
/** Middle, size and turn of the ground that something keeps the light from. */
type Foot = [x: number, z: number, w: number, d: number, turn: number];

/** A kit that also remembers where its buildings stand. */
class Town extends PropKit {
  readonly feet: Foot[] = [];
  stand([x, z, turn]: Spot, w: number, d: number, build: () => void) {
    if (w) this.feet.push([x, z, w, d, turn]);
    this.group(x, LOW, z, turn, build);
  }
}

/** A crossed-out balloon on a hoarding: this town has had enough. */
function hoarding(k: Town, spot: Spot, h: number) {
  k.stand(spot, 6, 1.4, () => {
    for (const s of [-2, 2]) {
      k.box(s, h / 2, -0.2, 0.22, h, 0.22, { color: INK, made: 'metal' });
      k.beam([s, 0, -1.4], [s, h, -0.3], 0.12, { color: INK, made: 'metal' });
    }
    k.box(0, h + 1.3, 0, 6.1, 3.2, 0.3, { color: INK, bevel: 0.08, made: 'metal' });
    k.box(0, h + 1.3, 0.12, 5.7, 2.8, 0.16, { color: '#ffd45c', bevel: 0.05, made: 'painted' });
    const flat = { rx: Math.PI / 2, sides: 28, made: 'plain' as const };
    k.tube(-1.5, h + 1.3, 0.22, 1.08, 1.08, 0.06, { color: '#ffffff', ...flat });
    k.tube(-1.5, h + 1.42, 0.27, 0.55, 0.52, 0.06, { color: '#ef3b45', ...flat });
    k.box(-1.5, h + 0.76, 0.27, 0.05, 0.36, 0.05, { color: INK, made: 'plain' });
    k.ring(-1.5, h + 1.3, 0.3, 1, 0.1, { color: '#e5432f', made: 'plain' });
    k.box(-1.5, h + 1.3, 0.36, 1.96, 0.17, 0.06, { color: '#e5432f', rz: 0.78, made: 'plain' });
    for (const [y, w, color] of [
      [2, 2.4, INK],
      [1.45, 2.4, '#e5432f'],
      [0.9, 1.6, INK],
    ] as const)
      k.box(1.1 - (2.4 - w) / 2, h + y, 0.24, w, 0.32, 0.06, { color, bevel: 0.03, made: 'plain' });
    // A walkway and three lamps for whoever changes the poster.
    k.box(0, h - 0.36, 0.5, 6.1, 0.08, 0.7, { color: INK, made: 'metal' });
    for (const x of [-1.9, 0, 1.9]) {
      k.beam([x, h + 2.9, 0], [x, h + 3.3, 0.9], 0.05, { color: INK, made: 'metal' });
      k.box(x, h + 3.26, 0.95, 0.5, 0.14, 0.3, {
        color: CREAM,
        made: 'plain',
        rx: 0.4,
        bevel: 0.04,
      });
    }
  });
}

/** What the gangs keep by the west road: pipes, a drum of cable and two green cabins. */
function depot(k: Town, x: number, z: number) {
  k.stand([x, z, 0.5], 12, 6, () => {
    for (const [i, row] of [3, 2, 1].entries())
      for (let n = 0; n < row; n++)
        k.tube(-3.4 + (n - (row - 1) / 2) * 1.3, 0.62 + i * 1.12, 0, 0.62, 0.62, 5, {
          color: ['#c9c4b6', '#b7b2a6', '#d3cdbd'][(i + n) % 3],
          rx: Math.PI / 2,
          sides: 20,
          made: 'stone',
        });
    for (const [i, row] of [3, 2, 1].entries())
      for (let n = 0; n < row; n++)
        for (const s of [-1, 1])
          k.tube(-3.4 + (n - (row - 1) / 2) * 1.3, 0.62 + i * 1.12, s * 2.48, 0.46, 0.46, 0.08, {
            color: '#4b463f',
            rx: Math.PI / 2,
            sides: 18,
            made: 'plain',
          });
    for (const s of [-0.62, 0.62])
      k.tube(1.2, 1.05, s - 1, 1.05, 1.05, 0.14, {
        color: '#b98a54',
        rx: Math.PI / 2,
        sides: 24,
        made: 'wood',
      });
    k.tube(1.2, 1.05, -1, 0.74, 0.74, 1.2, {
      color: '#e2572f',
      rx: Math.PI / 2,
      sides: 22,
      made: 'metal',
    });
    for (const [i, u] of [4.2, 5.7].entries()) {
      k.box(u, 1.15, -0.8, 1.25, 2.3, 1.25, {
        color: i ? '#3f8f6a' : '#35808f',
        made: 'painted',
        bevel: 0.05,
      });
      k.box(u, 2.36, -0.8, 1.36, 0.16, 1.36, { color: CREAM, made: 'plain', bevel: 0.05 });
      k.box(u, 1.1, -0.15, 0.82, 1.9, 0.06, { color: CREAM, made: 'painted' });
    }
  });
  for (const [a, b, s] of [
    [-6, 5.4, 1.25],
    [-9, 2, 0.95],
    [7.6, 7, 1.1],
    [-4, -7.4, 0.9],
  ])
    k.plant(x + a, LOW, z + b, s, a > 0 ? 'birch' : 'pine', {
      color: a > 0 ? '#7fae4a' : '#3f8a5c',
      ry: k.random() * 6,
    });
}

function yard(k: Town, w: number, d: number, above: boolean) {
  // North, behind the concrete wall: two buildings going up, a crane between them.
  k.stand([w * 0.27, -21, 0.06], 17, 13, () => risingTower(k, 14.4, 10.8, 5));
  k.stand([w * 0.76, -23, -0.08], 18, 11, () => steelFrame(k, 16, 9.6, 4));
  k.stand([w * 0.5, -25, -0.42], 5, 5, () => skyCrane(k, 26, 24, AMBER));
  k.stand([w * 1.12, -44, 2.5], 5, 5, () => skyCrane(k, 34, 28, '#d9482f'));
  k.stand([-20, d + 38, 0.9], 5, 5, () => skyCrane(k, 30, 26, AMBER));
  // The works that feed them.
  k.stand([w + 6, -15, -0.3], 13, 6, () => {
    for (const [x, h] of [
      [-4.2, 9.4],
      [0, 11.2],
      [4.2, 9.4],
    ])
      silo(k, x, 0, 1.85, h, '#e2e6df', '#4f9fae');
    k.beam([11, 0.8, 1.6], [4.4, 10.8, 0.4], 1, { color: AMBER, tall: 0.6, made: 'metal' });
    k.beam([11, 1.2, 1.6], [4.4, 11.2, 0.4], 0.7, { color: INK, tall: 0.12, made: 'plain' });
    k.box(8, 2.6, 1.2, 0.2, 5.2, 0.2, { color: INK, made: 'metal' });
    k.tube(11.6, 1.5, 1.7, 2.5, 0.7, 2, { color: AMBER, sides: 4, ry: 0.78, made: 'metal' });
  });
  const stack: [number, number, number, number, string][] = [
    [w * 0.9, 0, -8.4, 0.04, '#2f8597'],
    [w * 0.9 + 0.2, 2.56, -8.2, -0.03, '#dd7a2c'],
    [w * 0.9 - 6.6, 0, -8.8, 0, '#b8432f'],
    [w * 0.42, 0, -8.6, 0.05, '#dd7a2c'],
    [w * 0.42 + 0.3, 2.56, -8.6, 0, '#4f8f5e'],
    [w * 0.42 + 6.8, 0, -8.4, 0.03, '#2f8597'],
  ];
  for (const [x, y, z, turn, color] of stack) container(k, x, LOW + y, z, 6, color, turn);
  // South: the next street of the town, with a tower going up at its end.
  const street: [number, number, Parameters<typeof house>[1]][] = [
    [
      0.02,
      19,
      { w: 8, d: 7, h: 5.4, wall: '#d99a5b', roof: SLATE, skin: 'plaster', shutters: '#5d7f6d' },
    ],
    [
      0.17,
      19.5,
      { w: 7.4, d: 7, h: 7.8, wall: BRICK, roof: '#66594f', skin: 'brick', door: '#2f4456' },
    ],
    [
      0.3,
      19,
      {
        w: 8.4,
        d: 7,
        h: 5.4,
        wall: '#e6d6ae',
        roof: TILE,
        skin: 'plaster',
        shutters: '#3d7f95',
        life: 'garden',
      },
    ],
    [
      0.44,
      20,
      {
        w: 7,
        d: 7,
        h: 8,
        wall: '#7fa9b0',
        roof: SLATE,
        skin: 'boards',
        door: '#c9573d',
        life: 'kite',
      },
    ],
    [
      0.96,
      19,
      { w: 8, d: 7, h: 5.4, wall: '#b86a4a', roof: '#66594f', skin: 'brick', shutters: CREAM },
    ],
  ];
  for (const [u, out, plan] of street)
    k.stand([w * u, d + out, Math.PI], plan.w, plan.d, () => house(k, plan));
  // From above one tower going up is enough. A warehouse takes this corner then.
  if (above)
    k.stand([w * 0.76, d + 20, Math.PI - 0.05], 15, 9, () => {
      shed(k, 14, 5.2, 8.4, '#c9603f', SLATE, 2);
      silo(k, -9.6, 0.4, 1.7, 7.4, '#e2e6df', '#4f9fae');
    });
  else
    k.stand([w * 0.73, d + 24, Math.PI - 0.1], 14, 11, () =>
      risingTower(k, 10.8, 7.2, 4, '#e0813a'),
    );
  depot(k, -19, d * 0.76);
  k.stand([w * 0.585, d + 25, 0], 5, 5, () => {
    for (const [a, b] of [
      [-1.5, -1.5],
      [1.5, -1.5],
      [1.5, 1.5],
      [-1.5, 1.5],
    ])
      k.beam([a * 1.3, 0, b * 1.3], [a * 0.9, 8.6, b * 0.9], 0.24, { color: INK, made: 'metal' });
    for (const [h, s] of [
      [3, 3.6],
      [6, 3.2],
    ]) {
      for (const e of [-1, 1]) {
        k.box(0, h, (e * s) / 2, s, 0.14, 0.14, { color: INK, made: 'metal' });
        k.box((e * s) / 2, h, 0, 0.14, 0.14, s, { color: INK, made: 'metal' });
      }
    }
    k.tube(0, 8.7, 0, 3, 3, 0.16, { color: INK, sides: 24, made: 'metal' });
    for (let i = 0; i < 4; i++)
      k.tube(0, 9.3 + i * 0.98, 0, 2.5, 2.5, 0.93, {
        color: i === 2 ? CREAM : '#3f9fb0',
        sides: 28,
        vary: 0.05,
        made: 'plain',
      });
    for (let i = 0; i < 3; i++)
      k.tube(0, 12.95 + i * 0.46, 0, 1.8 - i * 0.82, 2.7 - i * 0.84, 0.46, {
        color: TILE,
        sides: 28,
        vary: 0.1,
        made: 'plain',
      });
  });
  hoarding(k, [w * 0.37, d + 11.6, Math.PI - 0.12], 2.8);
  if (!above)
    wires(
      k,
      Array.from({ length: 9 }, (_, i) => [-26 + i * 15, LOW, d + 10.4]),
      7.4,
      '#5d6a72',
    );
  // Beyond the gates, well clear of the road.
  for (const [x, z, turn] of [
    [-12, d * 0.08, Math.PI / 2],
    [w + 12.5, d * 0.95, -Math.PI / 2],
  ] as Spot[]) {
    container(k, x, LOW, z, 6, '#2f8597', turn);
    container(k, x + Math.sign(turn) * -3, LOW, z + 0.4, 6, '#dd7a2c', turn);
    container(k, x - Math.sign(turn) * 1.4, LOW + 2.56, z, 6, '#b8432f', turn + 0.05);
  }
  k.stand([w + 28, d * 0.08, -0.9], 15, 9, () => shed(k, 14, 5.4, 8.4, '#e0a04a', SLATE, 2));
  k.stand([-29, d * 1.02, 2.1], 15, 9, () => shed(k, 14, 5.4, 8.4, '#5f9aa4', INK, 2));
  k.stand([-27, -8, 0.8], 13, 10, () => risingTower(k, 10.8, 7.2, 3, '#e0813a'));
  k.stand([w + 26, d + 12, -2.3], 9, 8, () =>
    house(k, { w: 9, d: 7, h: 8, wall: '#c9b48c', roof: TILE, skin: 'brick', shutters: '#3d7f95' }),
  );
  if (above) return;
  const flags = ['#e5432f', '#ffc53d', '#35b9c8', '#ffffff'];
  for (let i = 0; i < 5; i++) {
    const [x0, x1] = [2 + (i * (w - 4)) / 5, 2 + ((i + 1) * (w - 4)) / 5];
    k.box(x0, 1.6, -0.75, 0.1, 5, 0.1, { color: INK, made: 'metal' });
    bunting(k, [x0, 4.1, -0.75], [x1, 4.1, -0.75], flags, 0.7);
  }
}

/** Ripe grain, standing as unevenly as it grew, on the stubble of its own soil. */
function wheat(k: Town, x: number, z: number, w: number, d: number, turn = 0) {
  k.group(x, LOW, z, turn, () => {
    k.box(0, 0.05, 0, w, 0.16, d, { color: '#b98f45', made: 'straw', bevel: 0.05 });
    const [columns, rows] = [Math.round(w / 0.78), Math.round(d / 0.66)];
    for (let i = 0; i < columns; i++)
      for (let j = 0; j < rows; j++)
        k.plant(
          ((i + 0.5) / columns - 0.5) * w + (k.random() - 0.5) * 0.4,
          0.08,
          ((j + 0.5) / rows - 0.5) * d + (k.random() - 0.5) * 0.3,
          0.95 + k.random() * 0.3,
          'wheat',
          { color: k.random() < 0.3 ? '#f2cf6a' : '#e6b84c', ry: k.random() * 6 },
        );
  });
}
function bales(k: Town, spot: Spot, n: number) {
  k.stand(spot, n * 1.7, 1.8, () => {
    for (let row = 0; row < n; row++)
      for (let i = 0; i < n - row; i++)
        k.group((i - (n - row - 1) / 2) * 1.58, 0.76 + row * 1.34, 0, k.random() * 0.1, () => {
          k.tube(0, 0, 0, 0.79, 0.79, 1.5, {
            color: '#e3b54c',
            rx: Math.PI / 2,
            sides: 22,
            vary: 0.12,
            made: 'straw',
          });
          for (const s of [-0.4, 0, 0.4])
            k.ring(0, 0, s, 0.785, 0.018, { color: CREAM, made: 'plain' });
          for (const s of [-0.76, 0.76])
            for (const [r, color] of [
              [0.66, '#c8932f'],
              [0.46, '#e8bb4e'],
              [0.24, '#b9842a'],
            ] as const)
              k.tube(0, 0, s * (1.01 - r * 0.01), r, r, 0.04, {
                color,
                rx: Math.PI / 2,
                sides: 18,
                made: 'straw',
              });
        });
  });
}

function farm(k: Town, w: number, d: number, above: boolean) {
  // North: the farmhouse and its yard, seen past the arena's own barn.
  k.stand([w * 0.85, -19, -0.22], 12, 11, () =>
    house(k, {
      w: 11.4,
      d: 7.6,
      h: 5.6,
      wall: '#f2e8cf',
      roof: TILE,
      shutters: '#2f7f8d',
      door: '#c9482f',
      porch: true,
      dormers: [-2.9, 0.6],
    }),
  );
  k.stand([w * 0.13, -22, 0.14], 15, 10, () => {
    shed(k, 13, 5.2, 8, '#b5402c', SLATE, 2);
    silo(k, 9, -0.6, 2, 9.6, '#e6e4d6', '#6f8c9a');
    silo(k, 13.4, -1.4, 1.6, 7.6, '#e6e4d6', '#6f8c9a');
  });
  // The village, a mile away as the crow flies.
  k.stand([w * 0.6, -56, 0.1], 0, 0, () => church(k));
  const village: [number, number, string, string][] = [
    [w * 0.6 - 14, -52, '#e6d3a8', TILE],
    [w * 0.6 + 16, -50, '#cfe0d4', SLATE],
    [w * 0.6 + 27, -58, '#e3b58a', '#7d4a3a'],
    [w * 0.6 - 25, -60, '#dfe3d8', TILE],
  ];
  for (const [i, [x, z, wall, roof]] of village.entries())
    k.stand([x, z, (i - 1.5) * 0.2], 7, 6, () =>
      house(k, { w: 7.6, d: 6, h: 3.4, wall, roof, skin: 'plaster' }),
    );
  // South: ripe fields across the road, a second homestead behind them.
  wheat(k, w * 0.2, d + 17, 26, 9.4, 0.03);
  wheat(k, w * 0.98, d + 17.5, 22, 9.8, -0.05);
  k.stand([w * (above ? 0.62 : 0.55), d + (above ? 21 : 19), Math.PI + 0.12], 10, 10, () =>
    house(k, {
      w: 9.4,
      d: 7,
      h: 5.4,
      wall: '#7fa7a6',
      roof: '#8a4f3c',
      life: 'mending',
      porch: true,
      dormers: [1.6],
      shutters: CREAM,
      door: '#e0a03a',
    }),
  );
  k.stand([w * 0.2, d + 30, Math.PI - 0.1], 14, 9, () => {
    shed(k, 13, 4.8, 8, '#4f8f6a', '#7d8f94', 2);
    silo(k, -9.4, 0, 1.8, 8.8, '#efe3c6', TILE);
  });
  k.stand([w * 0.96, d + 32, Math.PI + 0.2], 14, 9, () => {
    shed(k, 12, 5, 8, '#c0492f', SLATE, 1);
    silo(k, 8.6, 0, 1.9, 10, '#e6e4d6', '#6f8c9a');
    silo(k, 13, 0.6, 1.9, 10, '#e6e4d6', '#6f8c9a');
  });
  if (!above)
    wires(
      k,
      Array.from({ length: 8 }, (_, i) => [-34 + i * 17, LOW, d + 11.4]),
      7,
    );
  bales(k, [w * (above ? 0.02 : 0.14), d + 10, 0.1], 4);
  bales(k, [w * 0.76, d + 10.6, -0.1], 3);
  bales(k, [w + 16, d * 0.1, 0.1], 3);
  // East and west of the gates, clear of both lanes.
  k.stand([w + 27, d * 0.02, -1], 10, 9, () =>
    house(k, {
      w: 9,
      d: 7,
      h: 5.4,
      wall: '#d9a35f',
      roof: SLATE,
      shutters: '#5d7f4d',
      porch: true,
    }),
  );
  wheat(k, -26, d * 1.02, 18, 12, 0.3);
  k.stand([-31, d * 0.02, 0.9], 12, 9, () => shed(k, 11, 4.8, 8, '#b5402c', '#6f8c9a', 1));
  // An orchard in rows.
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 6; i++)
      k.plant(w + 15 + i * 4.4, LOW, d + 4 + row * 4.2, 1.25 + k.random() * 0.25, 'apple', {
        color: ['#7fb84a', '#8cc04e', '#6cab48'][(i + row) % 3],
        ry: k.random() * 6,
      });
  // Sunflowers look over the fence at the southern corners.
  for (let i = 0; i < 52; i++) {
    const x = i < 26 ? 1 + i * 0.4 + k.random() * 0.2 : w - 11 + (i - 26) * 0.4 + k.random() * 0.2;
    k.plant(x, LOW, d + 4.4 + k.random() * 1.7, 1.15 + k.random() * 0.45, 'sunflower', {
      color: i % 2 ? '#6f9f3c' : '#7fae45',
      ry: Math.PI + (k.random() - 0.5) * 0.9,
    });
  }
  for (let i = 0; i < 12; i++) {
    const x = (i * w) / 11;
    k.box(x, LOW + 0.65, d + 3.4, 0.18, 1.3, 0.18, { color: TIMBER, bevel: 0.03, made: 'wood' });
    if (i < 11)
      for (const y of [0.5, 1])
        k.box(x + w / 22, LOW + y, d + 3.4, w / 11, 0.13, 0.08, {
          color: '#a97847',
          vary: 0.12,
          made: 'wood',
        });
  }
  if (above) {
    // The same landmarks, near enough to be in the picture.
    k.stand([w * 0.22, d + 11.5, 1.0], 5, 6, () => countyDuck(k, 0.8));
    k.stand([-13, d - 13.5, 0.75], 6, 6, () => crookedMill(k, 0.8));
    return;
  }
  // What a driver steers by, one or two on every side.
  k.stand([w * 0.3, d + 40, Math.PI - 0.24], 11, 11, () => crookedMill(k, 1.9));
  k.stand([w * 1.2, d + 24, Math.PI + 0.7], 8, 9, () => countyDuck(k, 1.6));
  k.stand([w * 0.33, -42, 0.3], 10, 10, () => crookedMill(k, 1.7));
  k.stand([w + 30, d * 0.72, -1.4], 6, 6, () => waterTower(k, 1.05, '#f4ead2', '#d8432f'));
  k.stand([-34, d * 0.55, 1.4], 6, 6, () => waterTower(k, 1.1, '#8fc3c9', '#f4ead2'));
  const flags = ['#e5432f', '#ffc53d', '#6cbf4b', '#ffffff'];
  for (let i = 0; i < 4; i++) {
    const [x0, x1] = [2 + (i * (w - 4)) / 4, 2 + ((i + 1) * (w - 4)) / 4];
    bunting(k, [x0, 4.4, -0.9], [x1, 4.4, -0.9], flags, 0.75);
  }
}

/** Wind turbines on the hills, slowly turning. */
function Turbines({ at }: { at: [x: number, z: number, h: number, turn: number][] }) {
  const rotors = useRef<(Group | null)[]>([]);
  const calm = useCalm();
  const paint = propPaint(useQuality() === 'high');
  const [mast, rotor] = useMemo(() => {
    const m = new PropKit(2),
      r = new PropKit(3);
    const white = { color: '#f6f3ea', made: 'plain' as const };
    m.tube(0, 0.5, 0, 0.011, 0.026, 1, { ...white, sides: 16 });
    m.box(0, 1, -0.012, 0.045, 0.045, 0.12, { ...white, bevel: 0.015 });
    r.tube(0, 0, 0, 0.008, 0.026, 0.045, {
      color: '#e5432f',
      rx: Math.PI / 2,
      sides: 14,
      made: 'plain',
    });
    for (let i = 0; i < 3; i++)
      r.group(
        0,
        0,
        0,
        0,
        () =>
          r.prism(
            [
              [-0.008, 0.01],
              [0.024, 0.07],
              [0.007, 0.42],
              [-0.004, 0.42],
            ],
            -0.003,
            0.003,
            white,
          ),
        0,
        (i * Math.PI * 2) / 3,
      );
    return [m.build(), r.build()];
  }, []);
  useEffect(
    () => () => {
      mast.dispose();
      rotor.dispose();
    },
    [mast, rotor],
  );
  useFrame((_, dt) => {
    if (calm) return;
    rotors.current.forEach((g, i) => g && (g.rotation.z -= Math.min(dt, 0.1) * (0.5 + i * 0.07)));
  });
  return at.map(([x, z, h, turn], i) => (
    <group key={i} position={[x, LOW, z]} rotation={[0, turn, 0]} scale={h}>
      <mesh geometry={mast} material={paint} />
      <group
        ref={(g) => {
          rotors.current[i] = g;
        }}
        position={[0, 1, 0.06]}
        rotation={[0, 0, i]}
      >
        <mesh geometry={rotor} material={paint} />
      </group>
    </group>
  ));
}

let soft: CanvasTexture | undefined;
/** The shadow of a block with a wide soft rim. */
function softSquare() {
  if (soft) return soft;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.shadowColor = '#000';
  ctx.shadowBlur = 13;
  ctx.shadowOffsetX = 100;
  ctx.fillRect(-100 + 13, 13, 38, 38);
  return (soft = new CanvasTexture(canvas));
}

/** Shade under and behind buildings that stand outside the reach of the shadow map. */
function Feet({ feet }: { feet: Foot[] }) {
  return feet.map(([x, z, w, d, turn], i) => (
    <mesh
      key={i}
      position={[x + 1.1, LOW + 0.05 + i * 0.002, z - 0.9]}
      rotation={[-Math.PI / 2, 0, turn]}
      renderOrder={-1}
      raycast={() => null}
    >
      <planeGeometry args={[(w + 1.6) * 1.55, (d + 1.6) * 1.55]} />
      <meshBasicMaterial
        map={softSquare()}
        color="#0f2a30"
        transparent
        opacity={0.62}
        depthWrite={false}
      />
    </mesh>
  ));
}

// Painted with the light and the air it is seen through, so nothing may be added to it.
const distant = new MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
function Skyline({ arena: { width: w, depth: d } }: { arena: Arena }) {
  const geometry = useMemo(() => {
    const k = town(w / 2, d / 2, LOW);
    k.group(w * 0.24, LOW, d + 58, 0.35, () => greatWheel(k, 19));
    return daylight(k.build(), { haze: '#cfdcf0', from: 60, to: 150, middle: [w / 2, d / 2] });
  }, [w, d]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={distant} raycast={() => null} />;
}

const built = new Map<string, ReturnType<typeof build>>();
function build({ width, depth, kind }: Arena, above: boolean) {
  const k = new Town(23);
  (kind === 'barn' ? farm : yard)(k, width, depth, above);
  return { geometry: k.build(), feet: k.feet, plants: k.plants };
}
/** Everything that stands around an arena. Built once, and kept: there are only two arenas. */
function neighbours(arena: Arena, above: boolean) {
  const key = `${arena.kind}${arena.width}${arena.depth}${above}`;
  let made = built.get(key);
  if (!made) built.set(key, (made = build(arena, above)));
  return made;
}

/** Tells whether something as wide as `room` can grow at a spot without standing in a building. */
export function clearing(arena: Arena, above: boolean) {
  const { feet } = neighbours(arena, above);
  return (x: number, z: number, room: number) =>
    feet.every(([fx, fz, w, d, turn]) => {
      const [dx, dz] = [x - fx, z - fz],
        [c, s] = [Math.cos(turn), Math.sin(turn)];
      return Math.abs(dx * c - dz * s) > w / 2 + room || Math.abs(dx * s + dz * c) > d / 2 + room;
    });
}

export function CockpitScenery({ arena, above = false }: { arena: Arena; above?: boolean }) {
  const { width, depth, kind } = arena;
  const rich = useQuality() === 'high';
  const made = useMemo(() => neighbours(arena, above), [arena, above]);
  return (
    <>
      <mesh
        geometry={made.geometry}
        material={propPaint(rich)}
        raycast={() => null}
        dispose={null}
      />
      <Feet feet={made.feet} />
      <Plants plants={made.plants} rich={rich} shadows={false} />
      <Grandstands arena={arena} above={above} />
      {!above && kind === 'yard' && <Skyline arena={arena} />}
      {!above && kind === 'barn' && (
        <Turbines
          at={[
            [width * 0.44, -62, 22, 0.1],
            [width * 0.02, -70, 25, 0.3],
            [width * 1.3, -66, 24, -0.25],
            [width * 0.05, depth + 58, 22, 2.8],
            [width * 0.72, depth + 66, 25, 3.3],
          ]}
        />
      )}
    </>
  );
}
