import { Color } from 'three';
import type { Arena } from '../sim/data';
import type { PropKit } from './prop-kit';
import { bushCrown, leafyCrown, pineCrown } from './tree-shapes';

/** What a builder draws with: painted solids, and lamps that shine whatever the sun does. */
export interface Dress {
  solid: PropKit;
  glow: PropKit;
  arena: Arena;
  /** False on low quality: only what carries the shape of the place. */
  rich: boolean;
}
export type Builder = (d: Dress) => void;
export type Side = 'north' | 'east' | 'south' | 'west';
export interface Dressing {
  always: Builder;
  /** Walls as they stand on the far sides, and cut down where they would hide the floor. */
  sides: Partial<Record<Side, { tall: Builder; low: Builder }>>;
}

/** Height of the land around the raised floor. */
export const LOW = -0.9;

/** Puts a wall's own frame (x along it, z into the arena) on one side of the arena. */
export function along(side: Side, { solid, glow, arena }: Dress, build: (length: number) => void) {
  const [x, z, turn, length] = {
    north: [0, 0, 0, arena.width],
    west: [0, arena.depth, Math.PI / 2, arena.depth],
    east: [arena.width, 0, -Math.PI / 2, arena.depth],
    south: [arena.width, arena.depth, Math.PI, arena.width],
  }[side] as [number, number, number, number];
  solid.group(x, 0, z, turn, () => glow.group(x, 0, z, turn, () => build(length)));
}

// The shaded and the sunlit green of each kind of tree.
const LEAVES = [
  ['#2f7443', '#7fbd4c'],
  ['#2a6b4a', '#62aa4d'],
  ['#478a3c', '#a9cf50'],
];
export function tree(k: PropKit, x: number, z: number, s = 1, kind = 0) {
  const [shade, color] = LEAVES[kind % 3];
  k.group(x, LOW, z, k.random() * 6, () => {
    k.tube(0, 0.8 * s, 0, 0.13 * s, 0.22 * s, 1.7 * s, { color: '#7c5433', sides: 8 });
    k.leaves(0, 0, 0, 1.22 * s, leafyCrown(2), { color, shade });
  });
}
export function pine(k: PropKit, x: number, z: number, s = 1) {
  k.tube(x, LOW + 0.4 * s, z, 0.14 * s, 0.18 * s, 0.9 * s, { color: '#6a4a30', sides: 7 });
  k.leaves(x, LOW, z, s, pineCrown(), { color: '#5fa668', shade: '#225a48', ry: x });
}
export function bush(k: PropKit, x: number, z: number, s = 1, color = '#4f9148') {
  const shade = `#${new Color(color).multiplyScalar(0.5).getHexString()}`;
  k.leaves(x, LOW, z, s, bushCrown(), { color, shade, vary: 0.2, ry: k.random() * 6 });
}
export function rock(k: PropKit, x: number, z: number, s = 1, color = '#a5a898') {
  k.ball(x, LOW + 0.12 * s, z, 0.42 * s, { color, flat: 0.62, vary: 0.2, ry: k.random() * 6 });
}

/** One bale with its two ties, centred on its foot. */
export function bale(
  k: PropKit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry = 0,
) {
  k.group(x, y, z, ry, () => {
    k.box(0, h / 2, 0, w, h, d, { color: '#d8b05a', bevel: 0.07, vary: 0.12 });
    const wide = w >= d;
    for (const s of [-0.27, 0.27])
      if (wide) k.box(s * w, h / 2, 0, 0.07, h + 0.03, d + 0.03, { color: '#9c7434' });
      else k.box(0, h / 2, s * d, w + 0.03, h + 0.03, 0.07, { color: '#9c7434' });
  });
}

/** Little flags on a sagging line. */
export function bunting(
  k: PropKit,
  from: [number, number, number],
  to: [number, number, number],
  colors: string[],
  sag = 0.5,
) {
  const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
  const length = Math.hypot(dx, dz),
    count = Math.max(3, Math.round(length / 0.62));
  const turn = Math.atan2(-dz, dx);
  const at = (t: number): [number, number, number] => [
    from[0] + dx * t,
    from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
    from[2] + dz * t,
  ];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = at((i + 0.5) / count);
    k.beam(at(i / count), at((i + 1) / count), 0.035, { color: '#efe3c8' });
    k.group(x, y, z, turn, () =>
      k.prism(
        [
          [-0.2, 0],
          [0, -0.42],
          [0.2, 0],
        ],
        -0.012,
        0.012,
        { color: colors[i % colors.length] },
      ),
    );
  }
}
