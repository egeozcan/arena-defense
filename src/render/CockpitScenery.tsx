import { useEffect, useMemo } from 'react';
import type { Arena } from '../sim/data';
import { bunting, LOW } from './dressing';
import { useQuality } from './motion';
import { PropKit } from './prop-kit';
import { propPaint } from './surface-paint';

// What stands beyond the fence, for the eye of a driver. From above it would only be clutter, so
// it is mounted with the cockpit. Nothing here reaches into the arena or stands before a gate.

const INK = '#2f4456',
  CREAM = '#f4e6c4',
  GOLD = '#f2b03a',
  BRICK = '#c9573d',
  TIMBER = '#8a5d3b';

type Spot = [x: number, z: number, turn: number];
const at = (k: PropKit, [x, z, turn]: Spot, build: () => void) => k.group(x, LOW, z, turn, build);

function silo(k: PropKit, x: number, z: number, r: number, h: number, color: string, cap: string) {
  k.tube(x, h / 2, z, r, r, h, { color, sides: 20 });
  for (let i = 1; i < 5; i++)
    k.tube(x, (h * i) / 5, z, r * 1.025, r * 1.025, 0.12, { color: cap, sides: 20 });
  k.tube(x, h + r * 0.32, z, 0.18, r * 1.06, r * 0.66, { color: cap, sides: 20 });
  k.tube(x, h + r * 0.72, z, 0.18, 0.18, 0.3, { color: GOLD, sides: 10 });
}
/** A hall with a pitched roof, its long side facing +z. */
function hall(k: PropKit, w: number, h: number, d: number, color: string, roof: string) {
  k.box(0, h / 2, 0, w, h, d, { color, bevel: 0.08 });
  const rise = d * 0.36;
  k.group(0, h, 0, Math.PI / 2, () =>
    k.prism(
      [
        [-d / 2 - 0.35, -0.05],
        [d / 2 + 0.35, -0.05],
        [0, rise],
      ],
      -w / 2 - 0.3,
      w / 2 + 0.3,
      { color: roof },
    ),
  );
  k.box(0, h + rise, 0, w + 0.8, 0.22, 0.4, { color: CREAM, bevel: 0.06 });
}
function windows(k: PropKit, xs: number[], y: number, z: number, w: number, h: number) {
  for (const x of xs) {
    k.box(x, y, z, w + 0.24, h + 0.24, 0.1, { color: CREAM, bevel: 0.03 });
    k.box(x, y, z + 0.05, w, h, 0.06, { color: '#6fb9d6' });
    k.box(x, y, z + 0.09, 0.08, h, 0.04, { color: CREAM });
    k.box(x, y, z + 0.09, w, 0.08, 0.04, { color: CREAM });
  }
}
function container(k: PropKit, x: number, y: number, z: number, turn: number, color: string) {
  k.group(x, y, z, turn, () => {
    k.box(0, 1.3, 0, 6, 2.6, 2.4, { color, bevel: 0.08 });
    for (let i = 0; i < 9; i++)
      for (const s of [-1, 1])
        k.box(-2.6 + i * 0.65, 1.3, s * 1.2, 0.26, 2.2, 0.1, { color, vary: 0.12, bevel: 0.03 });
    k.box(0, 2.62, 0, 6.06, 0.1, 2.46, { color: '#ece4d2' });
  });
}
function balloonSign(k: PropKit, x: number, z: number, turn: number, h: number) {
  // A billboard with a crossed-out balloon.
  at(k, [x, z, turn], () => {
    for (const s of [-1.9, 1.9]) k.box(s, h / 2, -0.2, 0.26, h, 0.26, { color: INK, bevel: 0.04 });
    k.box(0, h + 1.2, 0, 5.6, 3, 0.26, { color: INK, bevel: 0.08 });
    k.box(0, h + 1.2, 0.1, 5.2, 2.6, 0.16, { color: '#ffd45c', bevel: 0.05 });
    k.tube(-1.45, h + 1.2, 0.2, 0.98, 0.98, 0.06, { color: '#ffffff', rx: Math.PI / 2, sides: 28 });
    k.tube(-1.45, h + 1.3, 0.25, 0.5, 0.5, 0.06, { color: '#ef3b45', rx: Math.PI / 2, sides: 24 });
    k.box(-1.45, h + 0.7, 0.25, 0.05, 0.36, 0.05, { color: INK });
    k.ring(-1.45, h + 1.2, 0.27, 0.92, 0.1, { color: '#e5432f' });
    k.box(-1.45, h + 1.2, 0.33, 1.8, 0.16, 0.06, { color: '#e5432f', rz: 0.78 });
    for (const [y, w, color] of [
      [1.85, 2.3, INK],
      [1.35, 2.3, '#e5432f'],
      [0.85, 1.6, INK],
    ] as const)
      k.box(1.1 - (2.3 - w) / 2, h + y, 0.22, w, 0.3, 0.06, { color, bevel: 0.03 });
  });
}
function turbine(k: PropKit, x: number, z: number, h: number, turn: number) {
  at(k, [x, z, turn], () => {
    k.tube(0, h / 2, 0, 0.22, 0.52, h, { color: '#f3f1e6', sides: 14 });
    k.box(0, h, 0.1, 0.8, 0.8, 1.7, { color: '#f3f1e6', bevel: 0.25 });
    k.tube(0, h, 1.1, 0.12, 0.42, 0.6, { color: '#e5432f', rx: Math.PI / 2, sides: 14 });
    for (let i = 0; i < 3; i++)
      k.group(
        0,
        h,
        1.05,
        0,
        () => {
          k.prism(
            [
              [-0.12, 0.2],
              [0.36, 1.1],
              [0.12, 6.4],
              [-0.08, 6.4],
            ],
            -0.05,
            0.05,
            { color: '#ffffff' },
          );
        },
        0,
        (i * Math.PI * 2) / 3 + 0.4,
      );
  });
}

function yard(k: PropKit, w: number, d: number) {
  // North, behind the concrete wall: the cement works.
  at(k, [w * 0.2, -13, 0], () => {
    silo(k, -4.6, 0, 1.9, 9.5, '#dfe6e2', '#5fa7b8');
    silo(k, -0.4, -0.6, 1.9, 11.5, '#dfe6e2', '#5fa7b8');
    silo(k, 3.8, 0, 1.9, 9.5, '#dfe6e2', '#5fa7b8');
    k.box(-0.4, 10.3, 2, 9.4, 0.24, 1.2, { color: INK });
    for (let i = 0; i < 8; i++) k.box(-4.8 + i * 1.26, 10.9, 2.5, 0.09, 1.1, 0.09, { color: GOLD });
    k.box(-0.4, 11.45, 2.5, 9.4, 0.12, 0.12, { color: GOLD });
    // The belt that feeds them.
    k.beam([13.5, 0.6, 1.5], [4.4, 11, 0.2], 1.1, { color: '#e0912f', tall: 0.7 });
    k.beam([13.5, 1.05, 1.5], [4.4, 11.45, 0.2], 0.8, { color: INK, tall: 0.12 });
    for (const [x, h] of [
      [11.2, 3],
      [8.2, 6.4],
    ])
      for (const s of [-0.5, 1.5]) k.box(x, h / 2, s + 0.2, 0.2, h, 0.2, { color: INK });
    k.tube(14.6, 1.5, 1.6, 2.7, 0.7, 2, { color: '#e0912f', sides: 4, ry: 0.78 });
  });
  at(k, [w * 0.62, -16, 0], () => {
    hall(k, 19, 6, 9, '#d9674a', '#5b7486');
    windows(k, [-7.4, -4.4, 4.4, 7.4], 4.2, 4.5, 1.9, 1.2);
    for (const s of [-1.55, 1.55])
      k.box(s, 1.9, 4.52, 2.9, 3.8, 0.14, { color: '#5fa7b8', bevel: 0.05 });
    for (let i = 0; i < 4; i++)
      for (const s of [-1.55, 1.55])
        k.box(s, 0.6 + i * 0.95, 4.62, 2.7, 0.1, 0.06, { color: '#3f8496' });
    k.tube(6.2, 9, -1, 0.6, 0.78, 8, { color: '#e9dfca', sides: 16 });
    for (const y of [10.4, 11.9]) k.tube(6.2, y, -1, 0.68, 0.7, 0.7, { color: BRICK, sides: 16 });
  });
  for (const [x, y, z, turn, color] of [
    [w * 0.9, 0, -8.4, 0.04, '#3f93ad'],
    [w * 0.9 + 0.2, 2.62, -8.2, -0.03, '#e08a35'],
    [w * 0.9 - 6.4, 0, -8.8, 0, '#c94f3b'],
    [w * 0.42, 0, -8.6, 0.05, '#e08a35'],
    [w * 0.42 + 0.3, 2.62, -8.6, 0, '#6aa36a'],
  ] as const)
    container(k, x, LOW + y, z, turn, color);
  balloonSign(k, w * 0.35, -6.4, 0.1, 3.6);
  balloonSign(k, w * 0.72, d + 9, Math.PI - 0.12, 2.6);
  // South: water tower, site offices and the next street of the town.
  at(k, [w * 0.27, d + 15, 0], () => {
    for (const [x, z] of [
      [-1.5, -1.5],
      [1.5, -1.5],
      [1.5, 1.5],
      [-1.5, 1.5],
    ])
      k.beam([x * 1.25, 0, z * 1.25], [x * 0.9, 8, z * 0.9], 0.26, { color: INK });
    for (const h of [2.6, 5.4]) k.box(0, h, 0, 3.4, 0.16, 3.4, { color: INK });
    k.tube(0, 9.7, 0, 2.5, 2.2, 3.6, { color: '#57b2c4', sides: 24 });
    k.tube(0, 9.9, 0, 2.56, 2.52, 1, { color: CREAM, sides: 24 });
    k.tube(0, 12.2, 0, 0.2, 2.7, 1.5, { color: BRICK, sides: 24 });
    k.tube(0, 13.2, 0, 0.12, 0.12, 0.8, { color: GOLD, sides: 8 });
  });
  for (const [x, z, color, roof, h] of [
    [w * 0.45, d + 17, '#f0d9a4', '#b5533c', 5],
    [w * 0.57, d + 19, '#9ccad2', '#566f82', 6.6],
    [w * 0.92, d + 17, '#e9a26c', '#7d4a3a', 5.4],
    [w * 0.05, d + 18, '#d9dfd2', '#4f8a8f', 5.2],
  ] as const)
    at(k, [x, z, Math.PI], () => {
      hall(k, 6.6, h, 6, color, roof);
      windows(k, [-1.9, 1.9], h - 1.4, 3, 1.2, 1.3);
      windows(k, [-1.9, 1.9], h - 3.7, 3, 1.2, 1.3);
      k.box(0, 1.15, 3.02, 1.2, 2.3, 0.12, { color: INK, bevel: 0.04 });
    });
  // Beyond the gates, well clear of the road.
  for (const [x, z, turn] of [
    [-12, d * 0.12, Math.PI / 2],
    [w + 12, d * 0.9, -Math.PI / 2],
  ] as Spot[]) {
    container(k, x, LOW, z, turn, '#3f93ad');
    container(k, x + Math.sign(turn) * -3, LOW, z + 0.4, turn, '#e08a35');
    container(k, x - Math.sign(turn) * 1.4, LOW + 2.62, z, turn + 0.05, '#c94f3b');
  }
  at(k, [w + 25, d * 0.18, -0.9], () => {
    hall(k, 13, 5, 8, '#e8dcbc', '#d9674a');
    windows(k, [-4.6, -1.6, 1.6, 4.6], 2.9, 4, 1.6, 1.4);
  });
  at(k, [-26, d * 0.92, 2.1], () => {
    hall(k, 13, 5.6, 8, '#9ccad2', '#566f82');
    windows(k, [-4.6, -1.6, 1.6, 4.6], 3.2, 4, 1.6, 1.4);
  });
  const flags = ['#e5432f', '#ffc53d', '#35b9c8', '#ffffff'];
  for (let i = 0; i < 5; i++) {
    const [x0, x1] = [2 + (i * (w - 4)) / 5, 2 + ((i + 1) * (w - 4)) / 5];
    k.box(x0, d / 2 - d / 2 + 1.6, -0.75, 0.1, 5, 0.1, { color: INK });
    bunting(k, [x0, 4.1, -0.75], [x1, 4.1, -0.75], flags, 0.7);
  }
}

function farm(k: PropKit, w: number, d: number) {
  at(k, [w * 0.24, -19, 0.12], () => {
    // The great red barn, gable to the arena.
    k.group(0, 0, 0, -Math.PI / 2, () => hall(k, 13, 5.6, 11, '#c9452f', '#5f7180'));
    k.box(0, 1.9, 6.56, 4.4, 3.8, 0.16, { color: '#a93825', bevel: 0.05 });
    k.box(0, 3.85, 6.66, 4.8, 0.24, 0.14, { color: CREAM });
    for (const s of [-2.3, 0, 2.3]) k.box(s, 1.9, 6.68, 0.2, 3.8, 0.1, { color: CREAM });
    for (const s of [-1.15, 1.15])
      for (const turn of [-0.52, 0.52])
        k.box(s, 1.9, 6.67, 0.17, 4.1, 0.08, { color: CREAM, rz: turn });
    k.tube(0, 6.5, 6.6, 0.95, 0.95, 0.12, { color: CREAM, rx: Math.PI / 2, sides: 24 });
    k.tube(0, 6.5, 6.66, 0.72, 0.72, 0.12, { color: '#4c3428', rx: Math.PI / 2, sides: 24 });
    silo(k, 8.4, -1, 2.1, 9.4, '#dfe6e2', '#7f97a3');
    silo(k, 12.8, -2, 1.7, 7.4, '#dfe6e2', '#7f97a3');
  });
  at(k, [w * 0.82, -19, -0.2], () => {
    hall(k, 10, 4.6, 7, '#f6ecd0', '#c9573d');
    windows(k, [-3.4, 3.4], 2.7, 3.5, 1.5, 1.5);
    k.box(0, 1.25, 3.52, 1.3, 2.5, 0.12, { color: '#3f93a3', bevel: 0.04 });
    k.box(0, 2.85, 4.1, 3.6, 0.2, 1.6, { color: '#c9573d', bevel: 0.05 });
    for (const s of [-1.5, 1.5]) k.box(s, 1.4, 4.7, 0.18, 2.8, 0.18, { color: CREAM });
    k.box(2.8, 7.2, -0.6, 0.9, 2.4, 0.9, { color: BRICK, bevel: 0.05 });
  });
  turbine(k, w * 0.52, -34, 17, 0.1);
  turbine(k, w * 0.7, -46, 19, -0.25);
  turbine(k, w * 0.05, d + 40, 17, 2.7);
  balloonSign(k, w * 0.64, d + 8.6, Math.PI + 0.1, 2.4);
  // Stacks of straw in the south meadow, and a second homestead.
  for (const [x, z, n] of [
    [w * 0.14, d + 8.8, 4],
    [w * 0.36, d + 9.6, 3],
    [w + 16, d * 0.12, 3],
  ])
    at(k, [x, z, 0.1], () => {
      for (let row = 0; row < n; row++)
        for (let i = 0; i < n - row; i++)
          k.group((i - (n - row - 1) / 2) * 1.58, 0.74 + row * 1.34, 0, 0, () => {
            k.tube(0, 0, 0, 0.78, 0.78, 1.5, {
              color: '#e8bb4e',
              rx: Math.PI / 2,
              sides: 20,
              vary: 0.12,
            });
            for (const s of [-0.76, 0.76]) {
              k.tube(0, 0, s, 0.55, 0.55, 0.03, { color: '#c8932f', rx: Math.PI / 2, sides: 18 });
              k.tube(0, 0, s * 1.01, 0.28, 0.28, 0.04, {
                color: '#e8bb4e',
                rx: Math.PI / 2,
                sides: 14,
              });
            }
          });
    });
  at(k, [w * 0.86, d + 21, Math.PI - 0.2], () => {
    hall(k, 11, 4.8, 7.4, '#d9784a', '#6f5344');
    windows(k, [-3.6, 0, 3.6], 2.9, 3.7, 1.5, 1.5);
    silo(k, 8.2, 0, 1.7, 7.6, '#efe3c6', '#c9573d');
  });
  // Sunflowers look over the fence at the southern corners.
  for (let i = 0; i < 46; i++) {
    const x =
        i < 23 ? 1 + i * 0.44 + k.random() * 0.2 : w - 11 + (i - 23) * 0.44 + k.random() * 0.2,
      z = d + 4.6 + k.random() * 1.6,
      h = 1.9 + k.random() * 0.8;
    at(k, [x, z, Math.PI + (k.random() - 0.5) * 0.7], () => {
      k.tube(0, h / 2, 0, 0.035, 0.05, h, { color: '#5b9a45', sides: 6 });
      for (const s of [-1, 1])
        k.box(s * 0.19, h * 0.55, 0, 0.36, 0.05, 0.2, { color: '#72b552', rz: s * 0.5 });
      k.tube(0, h, 0.06, 0.34, 0.3, 0.06, { color: '#ffc72e', rx: Math.PI / 2 - 0.25, sides: 11 });
      k.tube(0, h, 0.11, 0.17, 0.17, 0.06, { color: '#6b4024', rx: Math.PI / 2 - 0.25, sides: 12 });
    });
  }
  for (const z of [d + 3.4])
    for (let i = 0; i < 12; i++) {
      const x = (i * w) / 11;
      k.box(x, LOW + 0.65, z, 0.18, 1.3, 0.18, { color: TIMBER, bevel: 0.03 });
      if (i < 11)
        for (const y of [0.5, 1])
          k.box(x + w / 22, LOW + y, z, w / 11, 0.13, 0.08, { color: '#a97847', vary: 0.12 });
    }
  const flags = ['#e5432f', '#ffc53d', '#6cbf4b', '#ffffff'];
  for (let i = 0; i < 4; i++) {
    const [x0, x1] = [2 + (i * (w - 4)) / 4, 2 + ((i + 1) * (w - 4)) / 4];
    bunting(k, [x0, 4.4, -0.9], [x1, 4.4, -0.9], flags, 0.75);
  }
}

export function CockpitScenery({ arena }: { arena: Arena }) {
  const { width, depth, kind } = arena;
  const rich = useQuality() === 'high';
  const geometry = useMemo(() => {
    const k = new PropKit(23);
    (kind === 'barn' ? farm : yard)(k, width, depth);
    return k.build();
  }, [width, depth, kind]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={propPaint(rich)} raycast={() => null} />;
}
