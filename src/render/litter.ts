import type { Arena } from '../sim/data';
import { barnRuts, gateSpan, GRATES, yardSlabs } from './floor-paint';
import { wheelLines } from './paint-kit';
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

/** Earth that wheels have pushed out of their ruts lies along both sides of them, broken up. */
function shoulders(k: PropKit, arena: Arena) {
  const { width: w, depth: d } = arena,
    [from, to] = gateSpan(d);
  /** Nothing piles up on planks, and what fell into the oil has sunk. */
  const loose = (x: number, z: number) =>
    z > 2.6 &&
    z < d - 6.8 &&
    !((x < 6 || x > w - 6) && z > from - 0.4 && z < to + 0.4) &&
    !(arena.surfaces ?? []).some(
      (s) => Math.hypot((x - s.x) / (s.w / 2 + 0.3), (z - s.z) / (s.d / 2 + 0.3)) < 1.12,
    );
  const swell = (x: number, z: number) =>
    0.5 +
    0.34 * Math.sin(x * 1.3 + z * 0.9) * Math.sin(x * 0.37 - z * 1.7) +
    0.26 * Math.sin(x * 3.7 - z * 4.3);
  for (const { path, gauge = 1.6, width, press = 1 } of barnRuts(w, d))
    for (const line of wheelLines(path, gauge)) {
      const fine: [number, number][] = [];
      for (let i = 1; i < line.length; i++) {
        const [[x0, z0], [x1, z1]] = [line[i - 1], line[i]],
          steps = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.32));
        for (let n = 0; n < steps; n++)
          fine.push([x0 + ((x1 - x0) * n) / steps, z0 + ((z1 - z0) * n) / steps]);
      }
      for (const side of [-1, 1]) {
        const out = width / 2 + 0.07;
        let run: [number, number][] = [];
        const lay = () => {
          if (run.length > 4)
            k.bank(
              // The steep side of a bank is its outer one: here that is the wall of the rut.
              side > 0 ? run : run.reverse(),
              [0.3, 0.12],
              (x, z) => (0.09 + 0.04 * Math.min(2, press)) * Math.max(0, swell(x, z)) ** 1.3,
              { color: '#c79c68', made: 'stone' },
            );
          run = [];
        };
        fine.forEach(([x, z], i) => {
          const [a, b] = [fine[Math.max(0, i - 1)], fine[Math.min(fine.length - 1, i + 1)]],
            long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const [px, pz] = [
            x - ((b[1] - a[1]) / long) * out * side,
            z + ((b[0] - a[0]) / long) * out * side,
          ];
          if (!loose(px, pz) || swell(px, pz) < 0.16) return lay();
          run.push([px, pz]);
          if (k.random() > 0.07 * press) return;
          // A few lumps have not been ground down yet.
          const r = 0.035 + k.random() ** 2 * 0.075;
          k.ball(px + (k.random() - 0.5) * 0.3, r * 0.5, pz + (k.random() - 0.5) * 0.3, r, {
            color: k.random() < 0.5 ? '#a8794a' : '#94673d',
            flat: 0.72,
            detail: 1,
            made: 'stone',
            ry: k.random() * 6,
          });
        });
        lay();
      }
    }
}

/**
 * Cast iron let into a kerb of stone, its bars lower than the kerb and the dark between them
 * painted. Earth has crept over the corners.
 */
function grating(k: PropKit, barn: boolean, x: number, z: number, w: number, d: number) {
  const iron = { color: '#5d666b', made: 'metal' as const, vary: 0.1 },
    stone = {
      color: barn ? '#b3a68f' : '#9aa1a2',
      made: 'stone' as const,
      vary: 0.12,
      bevel: 0.025,
    },
    wide = 0.22;
  for (const s of [-1, 1]) {
    // Two stones along the front and the back, one across each end.
    for (const half of [-1, 1])
      k.box(
        x + (half * (w / 2 + wide)) / 2,
        0.0,
        z + s * (d / 2 + wide / 2),
        w / 2 + wide - 0.016,
        0.1,
        wide,
        stone,
      );
    k.box(x + s * (w / 2 + wide / 2), 0.0, z, wide, 0.1, d - 0.016, stone);
  }
  const bars = Math.round(w / 0.17);
  for (let i = 0; i < bars; i++)
    k.box(x - w / 2 + ((i + 0.5) * w) / bars, 0.0, z, 0.066, 0.05, d, { ...iron, bevel: 0.012 });
  k.box(x, -0.004, z, w, 0.04, 0.06, iron);
  for (const [sx, sz, r] of [
    [-1, 1, 0.42],
    [1, -1, 0.34],
    [0.25, 1.1, 0.26],
  ])
    k.mound(x + sx * (w / 2 + 0.2), 0, z + sz * (d / 2 + 0.2), r, 0.085, {
      color: barn ? '#c4955c' : '#a9a18f',
      made: 'stone',
      lump: 0.05,
    });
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
  for (const at of GRATES[kind]) grating(k, barn, ...at);
  if (!rich) return;
  windrows(k, arena);
  stones(k, arena, barn ? 84 : 150);
  if (barn) {
    shoulders(k, arena);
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
  const slabs = yardSlabs(w, d);
  for (let i = 0; i < 90; i++) {
    const [sx, sz, sw, sd] = slabs[Math.floor(k.random() * slabs.length)],
      t = k.random(),
      [x, z] = i % 2 ? [sx, sz + t * sd] : [sx + t * sw, sz];
    if (x < 0.3 || z > d - 0.3 || Math.abs(z - d * 0.47) < 3.4 || !free(arena, x, z)) continue;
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
