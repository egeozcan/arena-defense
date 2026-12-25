import type { Arena } from '../sim/data';
import type { PropKit } from './prop-kit';
import type { PlantKind } from './foliage-shapes';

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

const LEAVES: [PlantKind, string][] = [
  ['broad', '#6fae45'],
  ['round', '#4f9a4c'],
  ['broad', '#9cc04a'],
  ['poplar', '#6aa84a'],
  ['birch', '#a4c653'],
  ['apple', '#5f9f45'],
];
export function tree(k: PropKit, x: number, z: number, s = 1, kind = 0) {
  const [shape, color] = LEAVES[kind % LEAVES.length];
  k.plant(x, LOW, z, 1.16 * s * (shape === 'poplar' ? 1.25 : 1), shape, {
    color,
    ry: k.random() * 6,
  });
}
export function pine(k: PropKit, x: number, z: number, s = 1) {
  k.plant(x, LOW, z, 1.12 * s, 'pine', { color: '#4d9460', ry: x });
}
export function bush(k: PropKit, x: number, z: number, s = 1, color = '#4f9148') {
  k.plant(x, LOW, z, s * 1.05, 'bush', { color, ry: k.random() * 6 });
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
  const wide = w >= d;
  // Built with its long side along x, and turned if it lies the other way.
  const [long, deep] = wide ? [w, d] : [d, w];
  k.group(x, y, z, ry + (wide ? 0 : Math.PI / 2), () => {
    k.cushion(0, h / 2, 0, long + 0.03, h + 0.02, deep + 0.03, {
      color: '#dcb45c',
      made: 'straw',
      vary: 0.16,
      round: 0.17,
      lump: 0.045,
      ties: [-0.27, 0.27],
      tuck: 0.07,
    });
    for (const s of [-0.27, 0.27])
      for (const e of [-0.018, 0.018])
        k.box(s * long + e, h / 2, 0, 0.026, h + 0.05, deep + 0.066, {
          color: '#c9502f',
          made: 'plain',
          bevel: 0.013,
        });
    k.stalks(0, h / 2, 0, long, h, deep, 34, 0.14, { color: '#efd48b', vary: 0.2 });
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
