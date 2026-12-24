import type { Arena, Obstacle } from '../sim/data';
import { bale } from './dressing';
import type { PropKit } from './prop-kit';
import { hen, rollBale, tarpaulin } from './roadside';
import { tape } from './yard-dressing';

/** Fills the block a stack of hay occupies with single bales, course by course. */
function courses(k: PropKit, o: Obstacle, stepped: boolean) {
  const count = Math.max(2, Math.round(o.h / 0.75)),
    h = o.h / count;
  for (let c = 0; c < count; c++) {
    // The top course is shorter, so the stack has steps instead of a flat lid.
    const last = stepped && c === count - 1;
    const w = last ? o.w * 0.72 : o.w;
    const flip = c % 2 === 1;
    const across = Math.max(1, Math.round(w / (flip ? 1 : 1.5))),
      deep = Math.max(1, Math.round(o.d / (flip ? 1.5 : 1)));
    for (let i = 0; i < across; i++)
      for (let j = 0; j < deep; j++)
        bale(
          k,
          (last ? 0.12 : 0) + ((i + 0.5) / across - 0.5) * w,
          c * h,
          ((j + 0.5) / deep - 0.5) * o.d,
          w / across - 0.04,
          h - 0.02,
          o.d / deep - 0.04,
          (k.random() - 0.5) * 0.07,
        );
  }
}
/** No two stacks alike: bales with a hen on top, a tied down sheet, rolls, or a fork and a hat. */
function hayStack(k: PropKit, o: Obstacle, i: number) {
  k.group(o.x, 0, o.z, 0, () => {
    const look = i % 4;
    if (look === 1) {
      courses(k, o, false);
      tarpaulin(k, o.h, o.w, o.d, o.h * 0.42, i % 8 === 1 ? '#3b7f8c' : '#5f8a4d');
      for (const [x, z] of [
        [-0.3, 0.2],
        [0.28, -0.22],
      ])
        k.ring(x * o.w, o.h + 0.12, z * o.d, 0.28, 0.11, {
          color: '#2f3a40',
          rx: Math.PI / 2,
          made: 'plain',
        });
      return;
    }
    if (look === 2) {
      // Two rolls side by side and a third in the hollow between them.
      const r = Math.min(o.h * 0.29, o.w * 0.25),
        long = o.d * 0.94;
      for (const s of [-1, 1]) rollBale(k, s * (o.w / 2 - r), 0, 0, r, long, Math.PI / 2);
      if (o.w > r * 4.4) rollBale(k, 0, 0, 0, r * 0.96, long, Math.PI / 2);
      rollBale(k, o.w > r * 4.4 ? -r * 0.9 : 0, r * 1.62, 0, r * 0.98, long * 0.96, Math.PI / 2);
      return;
    }
    courses(k, o, true);
    if (look === 0) hen(k, 0.3, o.h - 0.02, 0.1, 0.8 + i, i % 8 ? '#b5653a' : '#f6eedc');
    else {
      k.group(
        -o.w * 0.34,
        o.h * 0.62,
        o.d * 0.1,
        0.4,
        () => {
          k.box(0, 0.75, 0, 0.07, 1.6, 0.07, { color: '#c29a63', made: 'wood' });
          for (const s of [-0.12, 0, 0.12])
            k.box(s, 0, 0, 0.035, 0.34, 0.035, { color: '#6d7780', made: 'plain' });
        },
        0.25,
        0.15,
      );
      k.tube(0.5, o.h + 0.03, 0.1, 0.38, 0.4, 0.05, { color: '#d9b46a', sides: 18, made: 'straw' });
      k.tube(0.5, o.h + 0.15, 0.1, 0.17, 0.22, 0.24, {
        color: '#d9b46a',
        sides: 16,
        made: 'straw',
      });
      k.tube(0.5, o.h + 0.09, 0.1, 0.225, 0.23, 0.07, {
        color: '#c0442f',
        sides: 16,
        made: 'plain',
      });
    }
  });
}
/** An old feed stall with a hayrack: solid from end to end. */
function stall(k: PropKit, o: Obstacle) {
  k.group(o.x, 0, o.z, 0, () => {
    const board = { color: '#9c734a', vary: 0.2, bevel: 0.03 };
    k.box(0, 0.42, 0, o.w, 0.7, o.d * 0.94, { color: '#6d4c30' });
    for (let i = 0; i < 8; i++)
      for (const s of [-1, 1])
        k.box(
          -o.w / 2 + ((i + 0.5) * o.w) / 8,
          0.46,
          s * o.d * 0.48,
          o.w / 8 - 0.05,
          0.9,
          0.1,
          board,
        );
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        k.box(x * (o.w / 2 - 0.13), 1.15, z * (o.d / 2 - 0.13), 0.24, 2.3, 0.24, {
          color: '#e0d0aa',
          bevel: 0.04,
        });
    // Forkfuls of hay, higher than the boards, with stalks hanging over them.
    const reach = o.w / 2 - 0.5;
    for (const [t, high] of [
      [-0.78, 0.72],
      [-0.25, 0.95],
      [0.34, 0.8],
      [0.84, 0.62],
    ]) {
      k.mound(t * reach, 0.72, 0, o.d * 0.52, high, {
        color: '#e0b95f',
        made: 'straw',
        vary: 0.12,
        lump: 0.34,
      });
      k.stalks(t * reach, 0.86, 0, 0.9, 0.3, o.d * 0.86, 34, 0.26, {
        color: '#f0d68c',
        vary: 0.2,
      });
    }
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1])
        k.box(0, 2.42 + 0.3 - i * 0.14, s * (0.14 + i * 0.3), o.w + 0.24, 0.09, 0.36, {
          color: '#66808a',
          made: 'tin',
          grain: 2,
          rx: s * 0.42,
          vary: 0.14,
        });
    k.box(0, 2.78, 0, o.w + 0.3, 0.12, 0.24, { color: '#4f666f', bevel: 0.03 });
  });
}
/** A raised slab of concrete with warning tape round its rim. */
function platform(k: PropKit, o: Obstacle, i: number) {
  k.group(o.x, 0, o.z, 0, () => {
    k.grime = [0, 0.7, 0.3];
    k.box(0, o.h / 2 - 0.1, 0, o.w, o.h - 0.2, o.d, { color: '#b0a797', bevel: 0.08 });
    k.grime = null;
    k.box(0, o.h - 0.05, 0, o.w * 0.96, 0.1, o.d * 0.96, { color: '#c9bfa9' });
    for (const s of [-1, 1]) {
      tape(k, 0, o.h - 0.16, s * (o.d / 2 - 0.03), o.w + 0.04, 0.24, 0.12);
      k.group(s * (o.w / 2 - 0.03), 0, 0, Math.PI / 2, () =>
        tape(k, 0, o.h - 0.16, 0, o.d + 0.04, 0.24, 0.12),
      );
    }
    if (i % 2) {
      // A generator under its hood.
      k.box(-0.3, o.h + 0.42, 0, 1.9, 0.8, 1.1, { color: '#4a7687', bevel: 0.1 });
      k.box(-0.3, o.h + 0.86, 0, 1.5, 0.12, 0.7, { color: '#3a5b68' });
      for (let j = 0; j < 4; j++)
        k.box(-0.8 + j * 0.3, o.h + 0.42, 0.57, 0.18, 0.44, 0.04, { color: '#2f434c' });
      k.tube(1, o.h + 0.55, -0.4, 0.09, 0.09, 1, { color: '#5d6b74', sides: 8 });
    } else {
      for (let j = 0; j < 3; j++)
        k.tube(0, o.h + 0.2, -0.5 + j * 0.42, 0.2, 0.2, o.w * 0.8, {
          color: ['#8d979a', '#b98a4a', '#8d979a'][j],
          rz: Math.PI / 2,
          sides: 10,
        });
      k.tube(0, o.h + 0.55, -0.29, 0.2, 0.2, o.w * 0.8, {
        color: '#a4adb0',
        rz: Math.PI / 2,
        sides: 10,
      });
    }
  });
}
/** Cement in paper sacks, laid across one another, one of them burst. */
function sacks(k: PropKit, o: Obstacle) {
  const rows = Math.max(3, Math.round((o.h - 0.27) / 0.3)),
    h = (o.h - 0.27) / rows;
  for (let r = 0; r < rows; r++) {
    const flip = r % 2 === 1,
      across = Math.round(o.w / (flip ? 0.66 : 1)),
      deep = Math.round(o.d / (flip ? 1 : 0.66));
    for (let a = 0; a < across; a++)
      for (let b = 0; b < deep; b++) {
        if (r === rows - 1 && (a + b * 2) % 5 === 0) continue;
        const [x, z] = [((a + 0.5) / across - 0.5) * o.w, ((b + 0.5) / deep - 0.5) * o.d];
        const [w, d] = [o.w / across - 0.03, o.d / deep - 0.03];
        k.cushion(x, 0.27 + (r + 0.5) * h, z, w, h + 0.03, d, {
          color: '#cfc0a0',
          vary: 0.1,
          made: 'plain',
          round: 0.1,
          lump: 0.03,
        });
        k.box(x, 0.27 + (r + 1) * h + 0.012, z, w * 0.55, 0.012, d * 0.42, {
          color: '#2f8597',
          made: 'plain',
        });
      }
  }
  k.mound(o.w * 0.2, o.h - 0.1, 0.1, 0.42, 0.18, { color: '#b9b4a6', made: 'stone' });
}
/** Timber, blocks and sacks on pallets, strapped together. */
function pile(k: PropKit, o: Obstacle, i: number) {
  k.group(o.x, 0, o.z, 0, () => {
    for (const s of [-1, 0, 1])
      k.box((s * o.w) / 2.6, 0.09, 0, 0.24, 0.18, o.d * 0.98, { color: '#7a5a3a' });
    k.box(0, 0.22, 0, o.w, 0.1, o.d, { color: '#a07a50' });
    if (i % 4 === 3) {
      sacks(k, o);
      return;
    }
    const blocks = i % 2 === 0;
    const rows = Math.max(2, Math.round((o.h - 0.27) / (blocks ? 0.42 : 0.24)));
    const h = (o.h - 0.27) / rows;
    for (let r = 0; r < rows; r++) {
      const top = r === rows - 1;
      const count = blocks ? Math.round(o.w / 0.85) : Math.round(o.d / 0.42);
      for (let c = 0; c < count; c++) {
        if (top && c === count - 1) continue;
        const t = (c + 0.5) / count - 0.5;
        if (blocks)
          for (const s of [-0.25, 0.25])
            k.box(
              t * o.w,
              0.27 + (r + 0.5) * h,
              s * o.d,
              o.w / count - 0.06,
              h - 0.05,
              o.d / 2 - 0.07,
              {
                color: r % 2 ? '#b3b2a7' : '#a5a59c',
                bevel: 0.04,
                vary: 0.16,
              },
            );
        else
          k.box(0, 0.27 + (r + 0.5) * h, t * o.d, o.w * 0.98, h - 0.04, o.d / count - 0.05, {
            color: '#bb9565',
            bevel: 0.03,
            vary: 0.24,
          });
      }
    }
    for (const s of [-0.28, 0.28])
      k.box(s * o.w, o.h / 2 + 0.14, 0, 0.09, o.h - 0.2, o.d + 0.05, { color: '#c0593a' });
  });
}

/** The arena's fixed obstacles. Each fills the box the simulation keeps clear. */
export function buildObstacles(k: PropKit, arena: Arena) {
  arena.obstacles.forEach((o, i) => {
    if (o.loose) return;
    if (o.kind === 'hay') hayStack(k, o, i);
    else if (o.kind === 'stall') stall(k, o);
    else if (o.kind === 'platform') platform(k, o, i);
    else pile(k, o, i);
  });
}
