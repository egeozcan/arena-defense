import type { Arena } from '../sim/data';
import { gateSpan, GRATES } from './floor-paint';
import type { PropKit } from './prop-kit';

// What nobody has swept up: straw and earth against the foot of things, stones, tufts of straw and
// the weeds that find every joint. It is small enough to drive over, and there for a near eye.

const EARTH = '#a88a66',
  STRAW = '#d9b765',
  GRIT = '#a39a88';
const PEBBLES = {
  barn: ['#a99c88', '#8e8374', '#b9a98c'],
  yard: ['#a6a59b', '#8b8d88', '#b8b0a0'],
};

/** Whether something small may lie here: off the ways through the gates and out of the blocks. */
function free({ width, depth, obstacles }: Arena, x: number, z: number) {
  const [from, to] = gateSpan(depth);
  if ((x < 7 || x > width - 7) && z > from - 0.4 && z < to + 0.4) return false;
  return !obstacles.some(
    (o) => !o.loose && Math.abs(x - o.x) < o.w / 2 + 0.05 && Math.abs(z - o.z) < o.d / 2 + 0.05,
  );
}

function stones(k: PropKit, arena: Arena, count: number) {
  const { width: w, depth: d } = arena,
    hues = PEBBLES[arena.kind];
  for (let i = 0; i < count; i++) {
    // They lie in handfuls: most at the rim, a few out where the wheels go.
    const rim = arena.kind === 'barn' || i % 4 !== 0,
      [u, v] = [k.random(), k.random() ** 2 * 3.4 + 0.2];
    const [x, z] = !rim
      ? [2 + u * (w - 4), 2 + k.random() * (d - 4)]
      : i % 3 === 0
        ? [u * w, i % 2 ? d - v : v]
        : [i % 2 ? w - v : v, u * d];
    for (let n = 0; n < (rim ? 4 : 2); n++) {
      const [px, pz] = [x + (k.random() - 0.5) * 0.9, z + (k.random() - 0.5) * 0.7],
        r = (rim ? 0.045 : 0.03) + k.random() ** 3 * (rim ? 0.12 : 0.05);
      if (px < 0.1 || px > w - 0.1 || pz < 0.1 || pz > d - 0.1 || !free(arena, px, pz)) continue;
      k.ball(px, r * 0.24, pz, r, {
        color: hues[(i + n) % 3],
        flat: 0.62,
        vary: 0.24,
        made: 'stone',
        ry: k.random() * 6,
      });
    }
  }
}

function wisp(k: PropKit, x: number, z: number, s: number) {
  k.stalks(x, 0.015, z, 0.5 * s, 0.03, 0.36 * s, 15, 0.26 * s, { color: STRAW, vary: 0.3 });
}
function weed(k: PropKit, x: number, z: number, s: number) {
  k.stalks(x, 0.02, z, 0.16 * s, 0.05, 0.14 * s, 13, 0.24 * s, {
    color: k.random() < 0.5 ? '#6f9440' : '#8aa548',
    vary: 0.24,
  });
}

/** Low rows of what the wind and the wheels have pushed against the edge of an arena. */
function windrows(k: PropKit, arena: Arena) {
  const { width: w, depth: d, kind } = arena,
    barn = kind === 'barn',
    [from, to] = gateSpan(d);
  const row = (line: [number, number][], h: number, wide: number) =>
    k.bank(
      line,
      [wide, 0.1],
      (x, z) =>
        h *
        Math.max(0, 0.45 + 0.4 * Math.sin(x * 0.8 + z * 1.1) + 0.25 * Math.sin(x * 2.3 - z * 1.7)),
      { color: barn ? '#c8a677' : '#c2a272', made: 'stone' },
    );
  const span = (a: number, b: number) => {
    const steps = Math.ceil(Math.abs(b - a) / 0.36);
    return Array.from({ length: steps + 1 }, (_, i) => a + ((b - a) * i) / steps);
  };
  // `bank` runs out to the left of the way it is drawn.
  for (const [a, b] of [
    [0.2, from - 0.6],
    [to + 0.6, d - (barn ? 6.4 : 0.3)],
  ]) {
    row(
      span(b, a).map((z) => [0.08, z]),
      0.2,
      1.3,
    );
    row(
      span(a, b).map((z) => [w - 0.08, z]),
      0.2,
      1.3,
    );
  }
  if (barn)
    // Against the sill of the straw bay.
    row(
      span(w - 0.3, 0.3).map((x) => [x, d - 6.2]),
      0.13,
      0.9,
    );
}

/** Cast iron in a frame, a finger above the ground: bars, with the dark between them painted. */
function grating(k: PropKit, x: number, z: number, w: number, d: number) {
  const iron = { color: '#7f8a90', made: 'metal' as const, vary: 0.1 },
    rim = 0.09;
  for (const s of [-1, 1]) {
    k.box(x, 0.02, z + s * (d / 2 + rim / 2), w + rim * 2, 0.07, rim, { ...iron, bevel: 0.015 });
    k.box(x + s * (w / 2 + rim / 2), 0.02, z, rim, 0.07, d, { ...iron, bevel: 0.015 });
  }
  const bars = Math.round(w / 0.17);
  for (let i = 0; i < bars; i++)
    k.box(x - w / 2 + ((i + 0.5) * w) / bars, 0.018, z, 0.07, 0.05, d, { ...iron, bevel: 0.012 });
  k.box(x, 0.012, z, w, 0.04, 0.06, iron);
}

export function litter(k: PropKit, arena: Arena, rich: boolean) {
  const { width: w, depth: d, kind } = arena,
    barn = kind === 'barn';
  for (const o of arena.obstacles) {
    if (o.loose) continue;
    const hay = o.kind === 'hay' || o.kind === 'stall';
    k.skirt(o.x, 0, o.z, o.w, o.d, hay ? 0.42 : 0.55, hay ? 0.34 : 0.09, {
      color: hay ? STRAW : barn ? EARTH : GRIT,
      made: hay ? 'straw' : 'stone',
    });
    // What has fallen off lies about in single stalks. No heap of straw ends in a line.
    if (hay)
      for (const [i, color] of [STRAW, '#f4d77f', '#b98c3e', '#dfb55a'].entries())
        k.strewn([o.x, 0, o.z], [o.w, o.d], 1.5 - i * 0.2, (rich ? 26 : 10) * (o.w + o.d), {
          color,
        });
    if (hay && rich)
      for (let i = 0; i < 9; i++) {
        const a = k.random() * 6.28;
        wisp(
          k,
          o.x + Math.cos(a) * (o.w / 2 + 0.6 + k.random()),
          o.z + Math.sin(a) * (o.d / 2 + 0.5 + k.random()),
          0.7 + k.random() * 0.6,
        );
      }
  }
  // Drifts in the corners that the wind cannot leave.
  for (const [x, z, a, b] of [
    [0.2, 0.2, 2.4, 1.6],
    [w - 0.2, 0.2, 2.2, 1.8],
    [0.2, d - 0.2, 2.6, 1.8],
    [w - 0.2, d - 0.2, 2.8, 1.6],
  ])
    k.skirt(x, 0, z, 0.3, 0.3, (a + b) / 2, 0.24, {
      color: barn ? STRAW : GRIT,
      made: barn ? 'straw' : 'stone',
    });
  for (const at of GRATES[kind]) grating(k, ...at);
  if (!rich) return;
  windrows(k, arena);
  stones(k, arena, barn ? 84 : 150);
  if (barn) {
    for (let i = 0; i < 150; i++) {
      const south = i % 3 !== 0;
      const [x, z] = [
        0.6 + k.random() * (w - 1.2),
        south ? d - k.random() * 5.6 : 2 + k.random() * (d - 8),
      ];
      if (free(arena, x, z)) wisp(k, x, z, 0.6 + k.random() * 0.7);
    }
    return;
  }
  // Weeds stand in the joints of the slabs, where no wheel gets at them.
  for (let i = 0; i < 90; i++) {
    const slab = 5.333,
      along = i % 2;
    const [x, z] = along
      ? [Math.round(k.random() * 11 + 0.5) * slab, 10 + k.random() * (d - 11)]
      : [k.random() * w, 9 + slab * Math.round(k.random() * 6 + 0.5)];
    if (x > w - 0.3 || z > d - 0.3 || Math.abs(z - d * 0.47) < 3.4 || !free(arena, x, z)) continue;
    weed(k, x + (k.random() - 0.5) * 0.12, z + (k.random() - 0.5) * 0.12, 0.6 + k.random() * 0.6);
  }
  for (let i = 0; i < 60; i++) {
    const south = i % 2;
    weed(
      k,
      k.random() * w,
      south ? d - 0.1 - k.random() * 0.3 : 0.15 + k.random() * 0.2,
      0.9 + k.random() * 0.8,
    );
  }
}
