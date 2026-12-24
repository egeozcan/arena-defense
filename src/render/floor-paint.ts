import { type CanvasTexture, NoColorSpace } from 'three';
import type { Arena } from '../sim/data';
import { Painter, Relief } from './paint-kit';

/** Middle and half size of a puddle, in metres. */
export type Puddle = [x: number, z: number, rx: number, rz: number];
export const PUDDLES: Record<Arena['kind'], Puddle[]> = {
  barn: [
    [17.6, 3.5, 1.25, 0.62],
    [25.2, 2.7, 0.95, 0.5],
  ],
  yard: [
    [11.4, 15.2, 2.8, 1.3],
    [47.6, 44, 3, 1.25],
  ],
};

/** Marks on the height of a floor, per metre. */
const RELIEF = { fine: 40, plain: 24 };

/** Where balloons drift in: the middle half of both short sides. */
export function gateSpan(depth: number): [number, number] {
  return [depth * 0.32, depth * 0.68];
}

function boards(
  p: Painter,
  [x, z, w, d]: [number, number, number, number],
  colors: string[],
  { board = 0.55, along = 'x' as 'x' | 'z', length = 4.5, ragged = 0 } = {},
) {
  const rows = Math.round((along === 'x' ? d : w) / board);
  const size = (along === 'x' ? d : w) / rows;
  const run = along === 'x' ? w : d;
  const put = (u: number, v: number, lu: number, lv: number, color: string, alpha = 1) =>
    along === 'x'
      ? p.rect(x + u, z + v, lu, lv, color, alpha)
      : p.rect(x + v, z + u, lv, lu, color, alpha);
  for (let row = 0; row < rows; row++) {
    const v = row * size;
    const end = run - p.rng.next() * ragged;
    for (let u = -p.rng.next() * length; u < end;) {
      const long = length * p.between(0.75, 1.25);
      const from = Math.max(0, u),
        to = Math.min(end, u + long);
      if (to > from) {
        put(from, v, to - from, size, p.pick(colors));
        // No two boards lie quite level.
        const relief = p.relief;
        if (relief) {
          const lay = (lu: number, lv: number, u: number, v: number, color: string, a: number) =>
            along === 'x'
              ? relief.rect(x + u, z + v, lu, lv, color, a)
              : relief.rect(x + v, z + u, lv, lu, color, a);
          lay(to - from, size, from, v, `rgb(${Math.round(p.between(120, 160))},0,0)`, 1);
          lay(to - from, 0.07, from, v + size - 0.07, '#300000', 1);
          lay(0.06, size, to - 0.06, v, '#300000', 1);
        }
        // Grain, a lit upper edge, a dark gap and the nails at both ends.
        for (let i = 0; i < 4; i++)
          put(
            from + p.rng.next() * (to - from) * 0.6,
            v + size * p.between(0.12, 0.86),
            (to - from) * p.between(0.15, 0.4),
            0.03,
            '#3b2616',
            0.13,
          );
        put(from, v, to - from, 0.045, '#ffe9c2', 0.24);
        put(from, v + size - 0.055, to - from, 0.055, '#2c1a0f', 0.6);
        put(to - 0.045, v, 0.045, size, '#2c1a0f', 0.55);
        for (const n of [from + 0.13, to - 0.2])
          for (const m of [0.25, 0.68]) put(n, v + size * m, 0.06, 0.06, '#2c1a0f', 0.5);
      }
      u += long;
    }
  }
}

function straw(p: Painter, x: number, z: number, w: number, d: number, count: number, alpha = 0.8) {
  for (let i = 0; i < count; i++) {
    const px = x + p.rng.next() * w,
      pz = z + p.rng.next() * d,
      angle = p.rng.next() * Math.PI,
      half = p.between(0.1, 0.3);
    const dx = Math.cos(angle) * half,
      dz = Math.sin(angle) * half;
    p.line(
      [
        [px - dx + 0.03, pz - dz + 0.04],
        [px + dx + 0.03, pz + dz + 0.04],
      ],
      '#4a321c',
      0.05,
      alpha * 0.3,
    );
    p.line(
      [
        [px - dx, pz - dz],
        [px + dx, pz + dz],
      ],
      p.pick(['#e6cd8e', '#d3b56f', '#bf9c57', '#efdca6']),
      p.between(0.035, 0.06),
      alpha,
    );
  }
}

/**
 * A way that wheels keep to. They have packed the middle hard and dark, and pushed what was loose
 * out to both sides, where it lies pale, dry and higher than the rest.
 */
function way(p: Painter, half: number, at: (x: number) => number) {
  const { width: w, relief } = p;
  const bell = () => (p.rng.next() + p.rng.next() + p.rng.next()) / 1.5 - 1;
  for (let i = 0; i < 420; i++) {
    const x = p.rng.next() * w;
    p.stain(
      x,
      at(x) + bell() * half * 0.9,
      p.between(0.5, 1.9),
      p.between(0.25, 0.7),
      p.pick(['120,86,56', '142,104,70', '108,78,54']),
      0.13,
    );
  }
  // The banks are long and soft, broken where something has crossed them.
  for (const side of [1, -1])
    for (let x = p.between(-2, 0); x < w;) {
      const long = p.between(3.5, 8),
        high = p.between(0.6, 1),
        steps = Math.ceil(long / 0.32);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          swell = Math.sin(t * Math.PI) ** 0.6 * high,
          u = x + t * long,
          z = at(u) + side * (half + 0.16 * Math.sin(u * 0.8 + side)) + bell() * 0.05;
        p.stain(u, z + 0.1, 0.62, 0.36 * swell + 0.08, '244,220,172', 0.24 * swell);
        // Its back, where the sun does not reach.
        p.stain(u, z - 0.3, 0.6, 0.2 * swell + 0.04, '104,72,46', 0.12 * swell);
        relief?.add(() => relief.stain(u, z, 0.7, 0.46 * swell + 0.1, '255,0,0', 0.1 * swell));
      }
      x += long + p.between(0.6, 2.2);
    }
  // Crumbs that rolled off lie together in handfuls, with clean ground between them.
  for (let heap = 0; heap < 46; heap++) {
    const x = p.rng.next() * w,
      z = at(x) + p.pick([1, -1]) * (half + 0.25) + bell() * 0.4;
    for (let i = 0; i < 14; i++) {
      const s = p.between(0.03, 0.1) * (0.6 + p.rng.next()),
        [u, v] = [x + bell() * 0.7, z + bell() * 0.34];
      p.stain(u + s * 0.5, v - s * 0.4, s * 1.3, s, '74,50,34', 0.5);
      p.stain(u, v, s, s * 0.8, p.pick(['238,214,170', '222,192,146', '206,176,134']), 0.95);
      if (s > 0.08) relief?.add(() => relief.stain(u, v, s * 1.2, s, '255,0,0', 0.26));
    }
  }
}

/** Damp ground around standing rain; the water itself is a `Pool`. */
function damp(p: Painter, [x, z, rx, rz]: Puddle, rgb: string) {
  p.relief?.add(() => p.relief!.stain(x, z, rx * 1.75, rz * 1.8, '255,0,0', 0.12));
  p.relief?.sink(() => p.relief!.stain(x, z, rx * 1.3, rz * 1.35, '0,255,255', 0.6));
  p.stain(x, z, rx * 1.8, rz * 2, rgb, 0.36);
  // The ground has drunk its fill right up to an edge, which the sun is drying back.
  const { ctx } = p;
  for (const [grow, alpha] of [
    [1.22, 0.3],
    [1.04, 0.42],
  ]) {
    p.blob(x, z, rx * grow, rz * grow * 1.12, 0.4, 13, 2);
    ctx.fillStyle = `rgba(${rgb},${alpha})`;
    ctx.fill();
  }
}

/** Where the floors drain: the middle and the size of each grating. */
export const GRATES: Record<Arena['kind'], [x: number, z: number, w: number, d: number][]> = {
  barn: [
    [11, 17.9, 1.3, 0.7],
    [37.6, 26.6, 1.3, 0.7],
  ],
  yard: [
    [18.6, 9.8, 1.7, 0.6],
    [45.4, 9.8, 1.7, 0.6],
    [10.6, 26.8, 1.7, 0.6],
    [54, 18.4, 1.7, 0.6],
  ],
};
/**
 * A grating let into a setting of its own: a cast collar, a dark gap, bars with the shaft below
 * them. What lies around it has crept over the edge, or it would look put down on top.
 */
function grate(
  p: Painter,
  [x, z, w, d]: [number, number, number, number],
  { collar, dirt }: { collar: string; dirt: string },
) {
  const { ctx, relief } = p,
    frame = (out: number, color: string, alpha = 1) =>
      p.rect(x - w / 2 - out, z - d / 2 - out, w + out * 2, d + out * 2, color, alpha);
  p.foot(x, z, w + 0.5, d + 0.5, 0.35, 0.5, '40,28,20');
  frame(0.24, collar);
  p.rect(x - w / 2 - 0.24, z - d / 2 - 0.24, w + 0.48, 0.035, '#ffffff', 0.28);
  p.rect(x - w / 2 - 0.24, z + d / 2 + 0.2, w + 0.48, 0.04, '#000000', 0.3);
  frame(0.055, '#14181b');
  frame(0.03, '#565e60');
  p.rect(x - w / 2, z - d / 2, w, d, '#0d1013');
  // The sun reaches a hand down the far wall of the shaft.
  p.rect(x - w / 2, z + d / 2 - d * 0.26, w, d * 0.26, collar, 0.34);
  if (relief) {
    const { ctx: r } = relief;
    r.fillStyle = '#980000';
    r.fillRect(x - w / 2 - 0.24, z - d / 2 - 0.24, w + 0.48, d + 0.48);
    r.fillStyle = '#5c0000';
    r.fillRect(x - w / 2 - 0.05, z - d / 2 - 0.05, w + 0.1, d + 0.1);
    r.fillStyle = '#200000';
    r.fillRect(x - w / 2, z - d / 2, w, d);
  }
  const bars = Math.round(w / 0.17);
  for (let i = 0; i < bars; i++) {
    const at = x - w / 2 + (i + 0.5) * (w / bars) - 0.036;
    p.rect(at, z - d / 2, 0.072, d, '#4d5558');
    p.rect(at, z - d / 2, 0.02, d, '#aab2b1');
    relief?.rect(at, z - d / 2, 0.072, d, '#6c0000');
  }
  p.rect(x - w / 2, z - 0.03, w, 0.06, '#5b6365');
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1,
      long = i % 3 > 0;
    ctx.fillStyle = dirt;
    p.blob(
      x + (long ? (p.rng.next() - 0.5) * (w + 0.4) : side * (w / 2 + 0.24)),
      z + (long ? side * (d / 2 + 0.25) : (p.rng.next() - 0.5) * (d + 0.4)),
      0.1 + p.rng.next() * 0.2,
      0.05 + p.rng.next() * 0.09,
      0.5,
    );
    ctx.fill();
  }
}

/** Shade at the foot of everything that stands still, and a pool of light in the middle. */
function shade(p: Painter, arena: Arena, rgb: string) {
  const { width: w, depth: d } = arena;
  for (const o of arena.obstacles) {
    if (o.loose) continue;
    p.foot(o.x, o.z, o.w + 0.5, o.d + 0.5, 1.5, 0.75, rgb);
    p.foot(o.x, o.z, o.w + 0.12, o.d + 0.12, 0.5, 0.8, rgb);
  }
  const { ctx } = p;
  const edge = (x0: number, z0: number, x1: number, z1: number, alpha: number) => {
    const gradient = ctx.createLinearGradient(x0, z0, x1, z1);
    gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
    gradient.addColorStop(0.18, `rgba(${rgb},${alpha * 0.5})`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, d);
  };
  edge(0, 0, 0, 3.2, 0.62);
  edge(0, d, 0, d - 2.4, 0.3);
  edge(0, 0, 2.6, 0, 0.42);
  edge(w, 0, w - 2.6, 0, 0.42);
  p.stain(w * 0.5, d * 0.5, w * 0.56, d * 0.56, '255,234,190', 0.2);
}

interface Rut {
  path: [number, number, number, number, number, number, number, number];
  alpha: number;
  gauge?: number;
  width: number;
  press?: number;
}
/** Where wheels run on the farm all day: long arcs through the ways and turning loops. */
export const barnRuts = (w: number, d: number): Rut[] => [
  // Two of them are in use every day and have worn deep.
  { path: [5, 13, 16, 12, 28, 15, 43, 13], alpha: 0.34, width: 0.46, press: 2 },
  { path: [5, 22.6, 18, 25, 26, 20, 43, 23], alpha: 0.32, width: 0.46, press: 2 },
  { path: [6, 15.4, 20, 9, 30, 9.6, 42, 18], alpha: 0.34, gauge: 1.7, width: 0.4 },
  { path: [12, 27, 22, 24, 30, 29, 40, 24.4], alpha: 0.28, gauge: 1.7, width: 0.4 },
  // Out of the barn, once round the field and over to the hay.
  {
    path: [w * 0.46, 2, w * 0.5, 9, w * 0.34, 17, w * 0.41, d - 5],
    alpha: 0.4,
    width: 0.5,
    press: 2.4,
  },
  {
    path: [w * 0.44, 2, w * 0.4, 12, w * 0.62, 18, w * 0.57, d - 5],
    alpha: 0.34,
    gauge: 1.7,
    width: 0.42,
    press: 1.8,
  },
];

function barnFloor(arena: Arena, scale: number, marks: number) {
  const { width: w, depth: d } = arena;
  const p = new Painter(w, d, scale, 611);
  const { ctx } = p;
  const relief = (p.relief = new Relief(w, d, marks, 613));
  // Ground that has been walked on for years is nowhere flat.
  for (let i = 0; i < 110; i++) {
    const deep = i % 2,
      draw = () =>
        relief.stain(
          relief.rng.next() * w,
          relief.rng.next() * d,
          relief.between(1.2, 4),
          relief.between(0.7, 2),
          deep ? '0,255,255' : '255,0,0',
          deep ? 0.2 : 0.09,
          relief.between(0, 3),
        );
    if (deep) relief.sink(draw);
    else relief.add(draw);
  }
  p.fill('#bd9c74');
  // Packed earth: broad patches first, then smaller ones, then grit.
  for (let i = 0; i < 70; i++) {
    const big = i < 26;
    p.stain(
      p.rng.next() * w,
      p.rng.next() * d,
      p.between(big ? 4 : 1.2, big ? 9 : 3.4),
      p.between(big ? 2.5 : 0.8, big ? 5 : 2),
      p.pick(['112,84,62', '232,210,172', '132,102,76', '212,188,148']),
      big ? 0.2 : 0.17,
      p.between(-0.4, 0.4),
    );
  }
  // Two trodden ways between the gates.
  for (const [z, half] of [
    [d * 0.36, 2.3],
    [d * 0.62, 1.9],
  ])
    way(p, half, (x) => z + Math.sin(x * 0.36 + z) * 0.7);
  p.speckle(['#665040', '#e4d2b2', '#846a50'], 2200, 0.03, 0.08, 0.3);
  for (let i = 0; i < 46; i++) {
    const x = p.rng.next() * w,
      z = p.rng.next() * (d - 7);
    const turn = p.between(0, 6.28);
    const long = p.between(0.5, 1.5);
    p.line(
      [
        [x, z],
        [x + Math.cos(turn) * long * 0.5, z + Math.sin(turn) * long * 0.4],
        [x + Math.cos(turn + 0.5) * long, z + Math.sin(turn + 0.5) * long],
      ],
      '#6d4c30',
      0.035,
      0.4,
    );
  }

  // Lane lines from gate to gate.
  const [from, to] = gateSpan(d);
  for (const z of [from, to])
    p.line(
      [
        [6.6, z],
        [w - 6.6, z],
      ],
      '#f6ead0',
      0.17,
      0.42,
      [2.2, 1.3],
    );
  p.wear(5, 10, w - 10, 16, '#b39674', 1500, 0.62);
  showRing(p, w / 2);

  // Tyre tracks: long arcs through the ways and turning loops.
  const mud = '#5a3c24';
  for (const { path, alpha, ...how } of barnRuts(w, d)) p.tracks(path, mud, alpha, how);

  // A walkway along the barn, and planks where the gates open.
  // Grey with weather and brown with boots: darker than the field, but no louder.
  const deck = ['#7a6858', '#6c5c4e', '#857263', '#625346', '#736252'];
  boards(p, [0, 0, w * 0.34 - 0.6, 1.65], deck, { board: 0.55 });
  boards(p, [w * 0.57 + 0.6, 0, w * 0.43 - 0.6, 1.65], deck, { board: 0.55 });
  for (const right of [false, true]) {
    ctx.save();
    if (right) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    boards(p, [0, from, 5.4, to - from], deck, { board: 0.72, length: 3, ragged: 1.1 });
    ctx.restore();
  }

  // Slippery straw covers the whole bay near the road, up to a sill in the floor.
  boards(p, [0, d - 6, w, 6], ['#706053', '#7b6a5c', '#66574b', '#847264', '#6c5c50'], {
    board: 0.66,
    length: 6,
  });
  // Boots and hooves have worn a pale lane down the middle of it, where the grain is bare.
  for (let i = 0; i < 90; i++)
    p.stain(
      p.rng.next() * w,
      d - 3 + p.between(-0.9, 0.9),
      p.between(1.4, 4),
      p.between(0.1, 0.34),
      p.pick(['186,156,122', '166,138,108', '204,174,136']),
      0.34,
    );
  // It lies in drifts, and the boards look through between them.
  for (let i = 0; i < 20; i++) {
    const [x, z] = [p.rng.next() * w, d - p.between(0.2, 3.4)],
      [rx, rz] = [p.between(1.4, 3.8), p.between(0.6, 1.3)];
    p.stain(x, z, rx, rz, p.pick(['214,176,98', '199,158,82', '226,192,120']), 0.5);
    straw(p, x - rx * 0.8, z - rz * 0.8, rx * 1.6, rz * 1.6, Math.round(rx * rz * 34), 0.7);
  }
  straw(p, 0, d - 5.7, w, 5.7, 900, 0.5);
  p.foot(w / 2, d - 6, w, 0.1, 0.8, 0.8);
  relief.rect(0, d - 6.17, w, 0.34, '#c80000');
  p.rect(0, d - 6.17, w, 0.34, '#7a5534');
  p.rect(0, d - 6.17, w, 0.07, '#d5ab74', 0.8);
  p.rect(0, d - 5.88, w, 0.07, '#2c1a0f', 0.7);
  for (let x = 1.5; x < w; x += 3) p.rect(x, d - 6.08, 0.12, 0.12, '#2c1a0f', 0.8);

  // Mud by the big door.
  const [mx, mw] = [w * 0.455, w * 0.23];
  p.blob(mx, 2.42, mw / 2 + 0.35, 2.75, 0.09, 40, 6);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#7d5c3c';
  ctx.fill();
  p.blob(mx, 2.4, mw / 2, 2.52, 0.09, 40, 6);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#846243';
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 26; i++)
    p.stain(
      mx + p.between(-0.5, 0.5) * mw,
      p.between(0, 5),
      p.between(0.6, 2),
      p.between(0.4, 1),
      p.pick(['70,46,28', '160,122,84']),
      0.4,
    );
  p.tracks([mx - 4.4, 5.4, mx - 3, 2, mx + 1, 4, mx + 2, -1], '#4a301c', 0.55);
  p.tracks([mx + 4.6, 5.4, mx + 4, 3, mx + 1, 2, mx - 1, -1], '#4a301c', 0.45);
  ctx.restore();

  for (const at of PUDDLES.barn) damp(p, at, '58,36,22');

  // Loose straw drops off the stacks and blows into the corners.
  for (const o of arena.obstacles)
    if (o.kind === 'hay' && !o.loose)
      straw(p, o.x - o.w / 2 - 1.3, o.z - o.d / 2 - 1.1, o.w + 2.6, o.d + 2.2, 150);
  straw(p, 0, 1.2, w, d - 7, 720, 0.6);

  // A trapdoor to the root cellar and two drains.
  const hatch = (x: number, z: number) => {
    p.foot(x, z, 2.9, 2.1, 0.5, 0.6);
    p.rect(x - 1.42, z - 1.02, 2.84, 2.04, '#5d4028');
    boards(p, [x - 1.28, z - 0.88, 2.56, 1.76], ['#a27a50', '#93693f', '#ad8559'], {
      board: 0.44,
      length: 9,
    });
    for (const s of [-0.75, 0.75]) p.rect(x + s - 0.1, z - 0.94, 0.2, 1.3, '#3d4246', 0.95);
    ctx.strokeStyle = '#3d4246';
    ctx.lineWidth = 0.09;
    ctx.beginPath();
    ctx.arc(x, z + 0.55, 0.2, 0, 7);
    ctx.stroke();
  };
  hatch(37.4, 7.2);
  for (const at of GRATES.barn) grate(p, at, { collar: '#a3998a', dirt: '#c08f56' });
  shade(p, arena, '44,26,16');
  return p;
}

/**
 * A crack that starts wide at a joint and runs out to nothing, with slivers broken from its edge.
 * It never crosses open ground without one: that is where a slab gives way.
 */
function crack(p: Painter, x: number, z: number, turn: number, long: number, width = 0.11) {
  const steps = Math.max(5, Math.round(long / 0.28)),
    points: [number, number][] = [[x, z]];
  for (let i = 0; i < steps; i++) {
    turn += p.between(-0.55, 0.55);
    x += Math.cos(turn) * (long / steps);
    z += Math.sin(turn) * (long / steps);
    points.push([x, z]);
    if (i === Math.floor(steps * 0.4) && width > 0.08)
      crack(p, x, z, turn + p.pick([-0.9, 0.9]), long * 0.42, width * 0.6);
  }
  const wide = points.map((_, i) => width * (1 - i / steps) ** 0.8 * p.between(0.55, 1.3));
  const cut = (dx: number, dz: number, grow: number) => {
    p.ctx.beginPath();
    points.forEach(([a, b], i) => p.ctx.lineTo(a + dx + wide[i] * grow, b + dz - wide[i] * grow));
    for (let i = steps; i >= 0; i--)
      p.ctx.lineTo(points[i][0] + dx - wide[i] * grow, points[i][1] + dz + wide[i] * grow);
    p.ctx.closePath();
    p.ctx.fill();
  };
  // Dust in a pale band, the lit far edge, then the gap itself.
  p.ctx.fillStyle = 'rgba(226,214,190,0.3)';
  cut(0.03, 0.05, 1.5);
  p.ctx.fillStyle = 'rgba(58,50,46,0.72)';
  cut(0, 0, 0.62);
  const inner = points.slice(0, Math.ceil(steps * 0.7));
  p.relief?.add(() => p.relief!.line(inner, '#00ff00', 0.11));
  p.relief?.sink(() => p.relief!.line(inner, '#00ffff', 0.16, 0.35));
}

/** A corner of a slab that has broken away: rough stones lie bare a hand deep. */
function chip(p: Painter, x: number, z: number, sx: number, sz: number, size: number) {
  const { ctx } = p;
  const edge: [number, number][] = [];
  for (let i = 0; i <= 7; i++) {
    const a = (i / 7) * (Math.PI / 2),
      r = size * p.between(0.72, 1.15) * (1 - 0.24 * Math.sin(a * 2));
    edge.push([x + sx * Math.cos(a) * r, z + sz * Math.sin(a) * r]);
  }
  const outline = (on: CanvasRenderingContext2D, dx = 0, dz = 0) => {
    on.beginPath();
    on.moveTo(x + dx, z + dz);
    for (const [a, b] of edge) on.lineTo(a + dx, b + dz);
    on.closePath();
  };
  ctx.fillStyle = 'rgba(236,226,204,0.6)';
  outline(ctx, 0.05 * sx, 0.06 * sz);
  ctx.fill();
  ctx.save();
  outline(ctx);
  ctx.fillStyle = '#75695c';
  ctx.fill();
  ctx.clip();
  for (let i = 0; i < 40 * size; i++) {
    const s = p.between(0.04, 0.13);
    const [a, b] = [x + sx * p.rng.next() * size, z + sz * p.rng.next() * size];
    p.rect(a + 0.02, b + 0.03, s, s * 0.8, '#3f3630', 0.7);
    p.rect(a, b, s, s * 0.8, p.pick(['#a39684', '#8c7f6f', '#b9aa93']), 0.9);
  }
  // The broken face on the side of the sun lies in its own shade.
  ctx.strokeStyle = 'rgba(48,38,36,0.75)';
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.restore();
  const { relief } = p;
  if (!relief) return;
  relief.sink(() => {
    outline(relief.ctx);
    relief.ctx.fillStyle = '#50ffff';
    relief.ctx.fill();
  });
}

/** Yellow and dark bars along a strip, leaning like tape. */
function hazard(p: Painter, x: number, z: number, w: number, d: number, alpha = 0.85) {
  const { ctx } = p;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, z, w, d);
  ctx.clip();
  p.rect(x, z, w, d, '#f0a92c', alpha);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#3b4146';
  const wide = w > d,
    run = wide ? w : d,
    thick = wide ? d : w,
    step = 0.9;
  for (let u = -thick; u < run + thick; u += step) {
    ctx.beginPath();
    const at = (a: number, b: number): [number, number] => (wide ? [x + a, z + b] : [x + b, z + a]);
    ctx.moveTo(...at(u, 0));
    ctx.lineTo(...at(u + step / 2, 0));
    ctx.lineTo(...at(u + step / 2 + thick, thick));
    ctx.lineTo(...at(u + thick, thick));
    ctx.fill();
  }
  ctx.restore();
}

/** Steel plates over a trench: chequered, bolted at the corners, with rust at the rim. */
function roadPlate(p: Painter, x: number, z: number, w: number, d: number) {
  const { ctx, relief } = p;
  p.foot(x + w / 2 + 0.08, z + d / 2 - 0.08, w, d, 0.5, 0.75, '40,34,40');
  p.rect(x, z, w, d, '#6f7a86');
  relief?.rect(x, z, w, d, '#b400ff');
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, z, w, d);
  ctx.clip();
  for (let i = 0; i < 6; i++)
    p.stain(
      x + p.rng.next() * w,
      z + p.rng.next() * d,
      p.between(0.4, 1.2),
      p.between(0.3, 0.8),
      p.pick(['158,96,58', '178,190,204', '70,78,92']),
      0.4,
    );
  for (let u = 0, row = 0; u < w; u += 0.2, row++)
    for (let v = 0; v < d; v += 0.2) {
      const s = (row + Math.round(v / 0.2)) % 2 ? 0.055 : -0.055,
        [cx, cz] = [x + u + 0.1, z + v + 0.1];
      p.line(
        [
          [cx - 0.055, cz - s + 0.025],
          [cx + 0.055, cz + s + 0.025],
        ],
        '#39424e',
        0.045,
        0.7,
      );
      p.line(
        [
          [cx - 0.055, cz - s],
          [cx + 0.055, cz + s],
        ],
        '#b4bfcc',
        0.035,
        0.75,
      );
    }
  ctx.restore();
  p.rect(x, z + d - 0.07, w, 0.07, '#dfe6ea', 0.7);
  p.rect(x, z, 0.07, d, '#dfe6ea', 0.55);
  p.rect(x + w - 0.07, z, 0.07, d, '#2e3540', 0.7);
  p.rect(x, z, w, 0.07, '#2e3540', 0.6);
  for (const a of [x + 0.24, x + w - 0.24])
    for (const b of [z + 0.24, z + d - 0.24]) {
      p.stain(a, b, 0.2, 0.2, '60,40,30', 0.7);
      p.stain(a, b, 0.1, 0.1, '214,220,226', 1);
    }
}

/** What the yard was poured of, and the newer strip along the wall: cool, so that sand looks warm. */
const CONCRETE = '#99a1a3',
  STRIP = '#87928f';
/**
 * How the yard was poured: [x, z, width, depth] of every slab. No two rows were divided the same
 * way, or the floor would be a sheet of squared paper.
 */
export function yardSlabs(w: number, d: number): [number, number, number, number][] {
  const slabs: [number, number, number, number][] = [];
  const row = (z: number, deep: number, cuts: number[]) => {
    [0, ...cuts].forEach((from, i) => slabs.push([from * w, z, ((cuts[i] ?? 1) - from) * w, deep]));
  };
  const road = d * 0.47,
    south = road + 2.9;
  row(9, road - 2.9 - 9, [0.16, 0.29, 0.46, 0.58, 0.74, 0.86]);
  row(south, 8.2, [0.11, 0.345, 0.66, 0.85]);
  row(south + 8.2, 7.2, [0.2, 0.345, 0.655, 0.78, 0.9]);
  row(south + 15.4, d - south - 15.4, [0.13, 0.345, 0.6, 0.72, 0.9]);
  return slabs;
}

/** Something has dripped here: a dark heart, a paler skirt with an edge to it, and drops around. */
function spill(p: Painter, x: number, z: number, r: number) {
  const { ctx } = p;
  const pour = (at: number, by: number, rx: number, rz: number, tone: string, rough: number) => {
    p.blob(at, by, rx, rz, rough, 22, 4);
    ctx.fillStyle = tone;
    ctx.fill();
  };
  pour(x, z, r * 1.05, r * 0.72, 'rgba(72,60,58,0.3)', 0.28);
  pour(x - r * 0.08, z + r * 0.05, r * 0.7, r * 0.46, 'rgba(48,40,44,0.5)', 0.3);
  pour(x - r * 0.12, z, r * 0.4, r * 0.24, 'rgba(34,28,36,0.6)', 0.34);
  for (let i = 0; i < 9; i++) {
    const a = p.rng.next() * 7,
      far = r * p.between(1, 1.9),
      size = p.between(0.05, 0.2);
    pour(
      x + Math.cos(a) * far,
      z + Math.sin(a) * far * 0.75,
      size,
      size * 0.8,
      'rgba(48,40,44,0.5)',
      0.2,
    );
  }
}

/** A slab poured last week: pale, clean, combed with a broom and still in its frame of sawn cuts. */
function newSlab(p: Painter, [x, z, w, d]: [number, number, number, number]) {
  p.rect(x + 0.08, z + 0.08, w - 0.16, d - 0.16, '#b4bbbb');
  for (let v = 0.2; v < d - 0.2; v += 0.13)
    p.line(
      [
        [x + 0.14, z + v],
        [x + w * 0.5, z + v + p.between(-0.05, 0.05)],
        [x + w - 0.14, z + v],
      ],
      p.pick(['#c6cccb', '#9ba4a6']),
      0.035,
      0.42,
    );
  for (let i = 0; i < 5; i++)
    p.stain(
      x + p.rng.next() * w,
      z + p.rng.next() * d,
      p.between(0.5, 1.6),
      p.between(0.3, 1),
      p.pick(['128,136,140', '214,220,216']),
      0.26,
    );
}

/** Tar over a worn slab: cut out square, filled black, and sealed along the rim. */
function tarPatch(p: Painter, x: number, z: number, rx: number, rz: number) {
  const { ctx } = p;
  p.blob(x, z, rx, rz, 0.05, 32, 12);
  ctx.fillStyle = '#5a606b';
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < rx * rz * 90; i++) {
    const s = p.between(0.04, 0.09);
    p.rect(
      x + p.between(-rx, rx),
      z + p.between(-rz, rz),
      s,
      s,
      p.pick(['#747b86', '#30353e', '#8c929a']),
      0.6,
    );
  }
  ctx.restore();
  ctx.lineWidth = 0.13;
  ctx.strokeStyle = 'rgba(38,40,48,0.85)';
  ctx.stroke();
}

/** Weeds find every joint that nobody drives over: rosettes of blades, and now and then a flower. */
function weeds(p: Painter, x: number, z: number, size: number) {
  p.stain(x + 0.06, z - 0.06, size * 0.9, size * 0.7, '48,56,34', 0.55);
  const blades = Math.round(9 + size * 9);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + p.between(-0.3, 0.3),
      long = size * p.between(0.55, 1.1),
      bow = p.between(-0.3, 0.3);
    p.line(
      [
        [x, z],
        [x + Math.cos(a) * long * 0.55, z + Math.sin(a) * long * 0.55],
        [x + Math.cos(a + bow) * long, z + Math.sin(a + bow) * long],
      ],
      p.pick(['#5d8a35', '#7bab45', '#9cc65a', '#4a7430']),
      p.between(0.05, 0.1),
      0.95,
    );
  }
  if (p.rng.next() < 0.4)
    for (let i = 0; i < 3; i++)
      p.stain(
        x + p.between(-0.6, 0.6) * size,
        z + p.between(-0.6, 0.6) * size,
        0.11,
        0.11,
        p.pick(['255,214,64', '255,250,236']),
        1,
      );
}

/**
 * Whoever pushed the sand about left it in broad swells, each with a bright face and a dark back.
 */
function swells(p: Painter, x: number, z: number, w: number, d: number) {
  const [c, s] = [Math.cos(0.74), Math.sin(0.74)],
    middle: [number, number] = [x + w / 2, z + d / 2],
    span = Math.hypot(w, d) / 2;
  for (let i = 0; i < 16; i++) {
    const [u, v] = [p.between(-0.8, 0.8) * span, p.between(-0.7, 0.7) * span],
      at: [number, number] = [middle[0] + c * u - s * v, middle[1] + s * u + c * v],
      long = p.between(2.4, 4.6);
    p.stain(at[0] + s * 0.7, at[1] - c * 0.7, long, 0.95, '122,82,38', 0.34, 0.74);
    p.stain(at[0] - s * 0.35, at[1] + c * 0.35, long, 0.8, '255,232,176', 0.42, 0.74);
    p.relief?.add(() => p.relief!.stain(at[0], at[1], long, 1.2, '255,0,0', 0.16, 0.74));
  }
}

/** Where the shows are held: how far down the barn's floor its middle lies, and its radius. */
const RING: [z: number, r: number] = [17.4, 6.9];
/** One half of each point of the star, so that light and shade can fold it. */
function starHalf(ctx: CanvasRenderingContext2D, r: number, point: number, side: 1 | -1) {
  const a = (point / 5) * Math.PI * 2 - Math.PI / 2,
    b = a + (side * Math.PI) / 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  ctx.lineTo(Math.cos(b) * r * 0.42, Math.sin(b) * r * 0.42);
  ctx.closePath();
}

/** The show ring: raked clay with a star of lime in it, and a painted band that wheels have worn. */
function showRing(p: Painter, x: number) {
  const { ctx } = p,
    [z, r] = RING,
    cream = '#f3e4c4',
    red = '#b9553c';
  const disc = (radius: number, color: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 7);
    ctx.fill();
  };
  const band = (radius: number, width: number, color: string, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 7);
    ctx.stroke();
  };
  ctx.save();
  ctx.translate(x, z);
  // It is read from the corner that everyone looks from.
  ctx.rotate(-Math.PI / 4);
  disc(r, '#a06f45', 0.62);
  // The rake went round and round.
  for (let i = 1; i < 16; i++) band((i / 16) * r * 0.86, 0.07, '#7c5232', 0.2);
  band(r * 0.94, r * 0.12, red, 0.78);
  band(r * 1.01, 0.13, cream, 0.85);
  band(r * 0.87, 0.13, cream, 0.85);
  ctx.globalAlpha = 0.8;
  for (let point = 0; point < 5; point++)
    for (const side of [1, -1] as const) {
      starHalf(ctx, r * 0.76, point, side);
      ctx.fillStyle = side === 1 ? '#d2ab7a' : cream;
      ctx.fill();
    }
  disc(r * 0.13, red, 0.9);
  disc(r * 0.08, cream, 0.95);
  ctx.restore();
  ctx.globalAlpha = 1;
  // Lime comes off in flakes, not in a haze: earth shows through with an edge to it.
  for (let i = 0; i < 420; i++) {
    const a = p.rng.next() * Math.PI * 2,
      reach = i % 3 ? r * p.between(0.86, 1.02) : r * p.between(0.1, 0.8);
    p.blob(
      x + Math.cos(a) * reach,
      z + Math.sin(a) * reach,
      p.between(0.05, 0.34),
      p.between(0.03, 0.15),
      0.7,
      7,
      2,
    );
    ctx.fillStyle = p.pick(['#a87c52', '#b8916a', '#96693f']);
    ctx.fill();
  }
}

/** Where the two large paintings of the yard are: middle and radius, corner and size. */
const BADGE: [number, number, number] = [13.6, 35.8, 5.6],
  CLEAR: [number, number, number, number] = [44.6, 30.4, 9.4, 7.8];

/** The badge of the works, as wide as a machine is long: a duck in a hard hat, in a ring. */
function badge(p: Painter, x: number, z: number, r: number) {
  const { ctx } = p,
    white = '#eceadb';
  const round = (u: number, v: number, a: number, b: number, color: string, turn = 0) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(u * r, v * r, a * r, b * r, turn, 0, 7);
    ctx.fill();
  };
  ctx.save();
  ctx.translate(x, z);
  // It is read from the corner that everyone looks from.
  ctx.rotate(-Math.PI / 4);
  ctx.globalAlpha = 0.94;
  round(0, 0, 1, 1, '#d8a94e');
  round(0, 0, 0.9, 0.9, white);
  round(0, 0, 0.84, 0.84, '#2f7f88');
  // Head, cheek, beak and eye.
  round(-0.06, 0.16, 0.46, 0.44, white);
  round(0.42, 0.26, 0.3, 0.115, '#e08a35', 0.12);
  round(0.36, 0.36, 0.2, 0.08, '#c96a3a', 0.2);
  round(0.1, 0.1, 0.075, 0.1, '#28404e');
  // The hat, with its brim and its ridge.
  ctx.fillStyle = '#e3a837';
  ctx.beginPath();
  ctx.ellipse(-0.08 * r, -0.12 * r, 0.47 * r, 0.44 * r, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#e3a837';
  ctx.lineWidth = 0.13 * r;
  ctx.beginPath();
  ctx.moveTo(-0.58 * r, -0.11 * r);
  ctx.lineTo(0.6 * r, -0.11 * r);
  ctx.stroke();
  ctx.strokeStyle = '#2f7f88';
  ctx.lineWidth = 0.035 * r;
  ctx.beginPath();
  ctx.moveTo(-0.5 * r, -0.185 * r);
  ctx.lineTo(0.36 * r, -0.185 * r);
  ctx.moveTo(-0.17 * r, -0.2 * r);
  ctx.quadraticCurveTo(-0.17 * r, -0.44 * r, -0.12 * r, -0.54 * r);
  ctx.moveTo(0.03 * r, -0.2 * r);
  ctx.quadraticCurveTo(0.03 * r, -0.44 * r, -0.02 * r, -0.54 * r);
  ctx.stroke();
  ctx.restore();
  ctx.lineCap = 'round';
  // Half a day's traffic crosses it on the same line.
  for (let i = 0; i < 44; i++) {
    const along = p.between(0.45, 1.1) * r * (i % 4 < 2 ? 1 : -1),
      off = (i % 2 ? 0.8 : -0.8) + (p.rng.next() + p.rng.next() - 1) * 0.5;
    p.blob(
      x + along,
      z + off + along * 0.22,
      p.between(0.06, 0.3),
      p.between(0.03, 0.1),
      0.5,
      8,
      3,
    );
    ctx.fillStyle = CONCRETE;
    ctx.fill();
  }
}

function yardFloor(arena: Arena, scale: number, marks: number) {
  const { width: w, depth: d } = arena;
  const p = new Painter(w, d, scale, 907);
  const { ctx } = p;
  const relief = (p.relief = new Relief(w, d, marks, 911));
  const slabs = yardSlabs(w, d);
  p.fill(CONCRETE);
  // The yard was poured as the money came in, and each slab has a mix of its own.
  const mixes = ['#a4a8a6', '#7f8a8f', '#b7b9b5', '#74808a', '#a9a7a4', '#8b969c', '#bdbfbd'];
  slabs.forEach(([x, z, a, b], i) => {
    p.rect(x, z, a, b, mixes[(i * 5 + 2) % mixes.length]);
    // Each has settled at a height of its own.
    relief.rect(x, z, a, b, `rgb(${Math.round(relief.between(108, 150))},0,0)`);
    // Water stands in one corner of it longer than in the others, and grime creeps in from the
    // joints all round.
    const lean =
      i % 2
        ? ctx.createLinearGradient(x, z, x + a, z + b)
        : ctx.createLinearGradient(x + a, z, x, z + b);
    lean.addColorStop(0, 'rgba(58,70,72,0.26)');
    lean.addColorStop(0.45, 'rgba(120,124,128,0)');
    lean.addColorStop(1, 'rgba(240,232,208,0.22)');
    ctx.fillStyle = lean;
    ctx.fillRect(x, z, a, b);
    const reach = 1.1;
    for (const [x0, z0, x1, z1, dx, dz] of [
      [x, z, a, reach, 0, reach],
      [x, z + b, a, -reach, 0, -reach],
      [x, z, reach, b, reach, 0],
      [x + a, z, -reach, b, -reach, 0],
    ]) {
      const grime = ctx.createLinearGradient(x0, z0, x0 + dx, z0 + dz);
      grime.addColorStop(0, 'rgba(62,58,48,0.3)');
      grime.addColorStop(0.35, 'rgba(62,58,48,0.12)');
      grime.addColorStop(1, 'rgba(62,58,48,0)');
      ctx.fillStyle = grime;
      ctx.fillRect(Math.min(x0, x0 + x1), Math.min(z0, z0 + z1), Math.abs(x1), Math.abs(z1));
    }
    // Its rounded edges stand up: two of them look at the sun, the others away from it.
    p.rect(x + 0.1, z + b - 0.3, a - 0.2, 0.2, '#f2efe2', 0.42);
    p.rect(x + 0.1, z + 0.1, 0.2, b - 0.2, '#f2efe2', 0.36);
    p.rect(x + 0.1, z + 0.1, a - 0.2, 0.16, '#3a414c', 0.3);
    p.rect(x + a - 0.26, z + 0.1, 0.16, b - 0.2, '#3a414c', 0.3);
  });
  for (let i = 0; i < 30; i++)
    p.stain(
      p.rng.next() * w,
      p.rng.next() * d,
      p.between(4, 9),
      p.between(2, 5),
      p.pick(['70,82,82', '214,208,184']),
      0.14,
      p.between(0, 3),
    );
  // Where everybody drives it is swept bare by the wheels, and it darkens towards the edges.
  for (const [x, z, a, b, deep] of [
    [0, d, w, -6, 0.42],
    [0, 9, 5.5, d - 9, 0.34],
    [w, 9, -5.5, d - 9, 0.34],
    [0, 9, w, 2.6, 0.26],
  ]) {
    const level = b === d - 9;
    const fade = level
      ? ctx.createLinearGradient(x, 0, x + a, 0)
      : ctx.createLinearGradient(0, z, 0, z + b);
    fade.addColorStop(0, `rgba(66,64,58,${deep})`);
    fade.addColorStop(0.4, `rgba(66,64,58,${deep * 0.45})`);
    fade.addColorStop(1, 'rgba(66,64,58,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(Math.min(x, x + a), Math.min(z, z + b), Math.abs(a), Math.abs(b));
  }
  // Dirt settles along the joints, and rain leaves its tide marks on whatever lies lowest.
  for (const [x, z, a, b] of slabs)
    for (let i = 0; i < 7; i++) {
      const long = p.between(0.8, 2.6),
        wide = p.between(0.14, 0.42);
      if (i % 2) p.stain(x + p.rng.next() * a, z, long, wide, '58,60,68', 0.34);
      else p.stain(x, z + p.rng.next() * b, wide, long, '58,60,68', 0.34);
    }
  p.speckle(['#666d73', '#c9cdc8', '#7f878b'], 4200, 0.03, 0.09, 0.3);

  // The loading strip along the wall: smooth new concrete, marked in bays.
  p.rect(0, 0, w, 9, STRIP);
  for (let i = 0; i < 26; i++)
    p.stain(
      p.rng.next() * w,
      p.rng.next() * 9,
      p.between(2, 5),
      p.between(1, 2.4),
      p.pick(['108,116,124', '196,202,200']),
      0.24,
    );
  // Joints: a dark groove with one lit lip.
  // Some gape, others are packed with sand, and none is as wide at one end as at the other.
  const joint = ([[x0, z0], [x1, z1]]: [number, number][]) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.6),
      open = p.between(0.6, 1.25),
      points: [number, number][] = [
        [x0, z0],
        [x1, z1],
      ];
    for (let i = 0; i < steps; i++) {
      const at = (t: number, off = 0): [number, number] => [
          x0 + ((x1 - x0) * t) / steps + off,
          z0 + ((z1 - z0) * t) / steps + off,
        ],
        wide = open * p.between(0.6, 1.35);
      p.line([at(i, 0.09), at(i + 1.04, 0.09)], '#e3e0cc', 0.1 * wide, 0.6);
      if (p.rng.next() < 0.3) p.line([at(i), at(i + 1.04)], '#a98d63', 0.17 * wide, 0.8);
      else p.line([at(i), at(i + 1.04)], '#4b4a47', 0.12 * wide, 0.82);
    }
    relief.line(points, '#a40000', 0.34, 0.5);
    relief.line(points, '#200000', 0.13);
  };
  for (const [x, z, , b] of slabs)
    if (x)
      joint([
        [x, z],
        [x, z + b],
      ]);
  for (const z of new Set(slabs.map((s) => s[1])))
    if (z > 9 && z < d - 1)
      joint([
        [0, z],
        [w, z],
      ]);
  for (const x of [8, 16, 24, 32, 40, 48, 56])
    joint([
      [x, 0],
      [x, 9],
    ]);
  // What has been mended since: two new slabs, and tar over an old trench.
  for (const i of [3, 17]) newSlab(p, slabs[i]);
  for (const [x, z, rx, rz] of [
    [40.4, 44.4, 2.6, 1.5],
    [28.4, 15.4, 2.3, 1.2],
  ])
    tarPatch(p, x, z, rx, rz);
  const white = '#eceadb';
  let bay = 0;
  for (let i = 0; i < 6; i++) {
    const x = w / 2 - 24 + i * 8 + 4;
    if (Math.abs(x - 33) < 4.4 || x < 8 || x > w - 8) continue;
    const tone = i % 2 ? '#2f8791' : '#c8693c';
    p.rect(x - 3.4, 2.4, 6.8, 5.4, tone, 0.94);
    p.line(
      [
        [x - 3.4, 7.8],
        [x - 3.4, 2.4],
        [x + 3.4, 2.4],
        [x + 3.4, 7.8],
      ],
      white,
      0.3,
      0.95,
    );
    p.text(String(++bay), x, 5, 3.6, white, 0.95);
    // Paint goes where wheels go: in two bands that lead in from the open side, in flakes.
    for (const side of [-1.25, 1.25])
      for (let n = 0; n < 34; n++) {
        const into = p.rng.next() ** 3.4;
        p.blob(
          x + side + (p.rng.next() + p.rng.next() - 1) * 0.5,
          7.9 - into * 4.6,
          p.between(0.04, 0.13) * (1.5 - into),
          p.between(0.08, 0.3) * (1.5 - into),
          0.5,
          8,
          3,
        );
        ctx.fillStyle = STRIP;
        ctx.fill();
      }
  }
  p.wear(0, 1.5, w, 7, STRIP, 60, 0.3);
  hazard(p, 0, 8.72, w, 0.5, 0.95);

  // The tarmac road between the gates, mended more than once.
  const [from, to] = gateSpan(d);
  const road = d * 0.47,
    half = 2.9;
  p.rect(0, road - half - 0.16, w, half * 2 + 0.32, '#3c4048', 0.7);
  p.rect(0, road - half, w, half * 2, '#474f51');
  // Tarmac lies a little higher than the slabs, on a kerb of its own making.
  relief.rect(0, road - half - 0.1, w, half * 2 + 0.2, '#a000ff');
  for (let i = 0; i < 60; i++)
    relief.sink(() =>
      relief.stain(
        relief.rng.next() * w,
        road + relief.between(-1, 1) * half,
        relief.between(0.6, 2.4),
        relief.between(0.2, 0.7),
        '0,255,255',
        0.16,
      ),
    );
  for (let i = 0; i < 40; i++)
    p.stain(
      p.rng.next() * w,
      road + p.between(-1, 1) * half,
      p.between(1.5, 5),
      p.between(0.3, 0.9),
      p.pick(['58,64,76', '146,148,150']),
      0.26,
    );
  for (const [x, z, a, b] of [
    [13, road - 2.6, 4.2, 2.3],
    [25.4, road + 0.3, 6.4, 2.2],
    [45, road - 1.7, 3.4, 3],
    [52.8, road + 0.6, 4.6, 1.7],
  ]) {
    p.rect(x, z, a, b, '#3e4648');
    relief.rect(x - 0.05, z - 0.05, a + 0.1, b + 0.1, '#8600ff');
    relief.rect(x, z, a, b, '#ae00ff');
    ctx.strokeStyle = '#343b43';
    ctx.lineWidth = 0.13;
    ctx.globalAlpha = 0.9;
    ctx.strokeRect(x, z, a, b);
    ctx.globalAlpha = 1;
  }
  for (const s of [-half + 0.28, half - 0.28])
    p.line(
      [
        [0, road + s],
        [w, road + s],
      ],
      '#e0cf9c',
      0.13,
      0.7,
    );
  p.line(
    [
      [2.4, road],
      [w - 2, road],
    ],
    '#e9e3cd',
    0.2,
    0.75,
    [2.6, 2],
  );
  p.wear(0, road - half, w, half * 2, '#666d6a', 700, 0.4);
  // Sand has blown in along both kerbs and lies in tongues over the line.
  for (let i = 0; i < 120; i++) {
    const s = i % 2 ? 1 : -1,
      x = p.rng.next() * w,
      thick = 0.5 + 0.5 * Math.sin(x * 0.42 + s * 2);
    if (p.rng.next() > thick) continue;
    p.stain(
      x,
      road + s * (half + p.between(-0.12, 0.2)),
      p.between(0.7, 2.2),
      p.between(0.14, 0.42) * (0.6 + thick),
      '218,188,136',
      0.5,
    );
  }

  // Loose gravel near the trench: slow going, and it has to look that way.
  const [gx, gw, gz] = [w * 0.38, w * 0.24, d * 0.58];
  p.foot(gx + gw / 2, (gz + d) / 2 + 1, gw + 0.2, d - gz + 2, 0.9, 0.5, '60,48,34');
  p.blob(gx + gw / 2, gz + (d - gz) / 2 + 0.5, gw / 2 + 0.3, (d - gz) / 2 + 0.8, 0.12, 34, 6);
  ctx.fillStyle = '#c4a06c';
  ctx.fill();
  // No tipped load ends in a line: it has slid out over the slabs in tongues, each with an edge that
  // throws a little shade, and beyond them lie loose grains, fewer and fewer.
  const middle = gz + (d - gz) / 2 + 0.5,
    [far, deep] = [gw / 2 + 0.3, (d - gz) / 2 + 0.8];
  // First a veil, so thin that the slab shows through it.
  for (let i = 0; i < 150; i++) {
    const a = Math.PI * p.between(0.92, 2.08),
      [c, k] = [Math.cos(a), Math.sin(a)],
      out = (Math.abs(c) ** 5 + Math.abs(k) ** 5) ** -0.2,
      stray = 1.7 * p.rng.next(),
      [x, z] = [gx + gw / 2 + c * (out * far + stray), middle + k * (out * deep + stray)];
    if (z < road + half + 0.5) continue;
    p.stain(x, z, p.between(0.5, 1.6), p.between(0.3, 0.9), '204,168,112', 0.36, p.between(0, 3));
  }
  for (let i = 0; i < 44; i++) {
    const a = Math.PI + (i / 43) * Math.PI + p.between(-0.05, 0.05),
      [c, k] = [Math.cos(a), Math.sin(a)],
      out = (Math.abs(c) ** 5 + Math.abs(k) ** 5) ** -0.2,
      [x, z] = [gx + gw / 2 + c * out * far, middle + k * out * deep],
      [rx, rz] = [p.between(0.5, 1.5), p.between(0.35, 0.9)];
    p.blob(x + 0.1, z + 0.12, rx, rz, 0.3, 16, 3);
    ctx.fillStyle = 'rgba(86,62,46,0.24)';
    ctx.fill();
    p.blob(x, z, rx, rz, 0.3, 16, 3);
    ctx.fillStyle = p.pick(['#c8a570', '#c2a06b', '#ceac78']);
    ctx.fill();
  }
  for (let i = 0; i < 5200; i++) {
    const a = Math.PI * p.between(0.86, 2.14),
      [c, k] = [Math.cos(a), Math.sin(a)],
      out = (Math.abs(c) ** 5 + Math.abs(k) ** 5) ** -0.2,
      stray = 0.4 + 3.6 * p.rng.next() ** 2.4,
      [x, z] = [gx + gw / 2 + c * (out * far + stray), middle + k * (out * deep + stray)],
      size = p.between(0.04, 0.12);
    // The road is swept by whoever drives on it.
    if (z < road + half + 0.35) continue;
    p.rect(x + 0.03, z + 0.04, size, size * 0.8, '#5c4632', 0.4);
    p.rect(x, z, size, size * 0.8, p.pick(['#dcbb80', '#c9a468', '#e8cd98']), 0.95);
  }
  // Tipped on the slabs and never spread: high at its rim, in soft waves within.
  relief.blob(
    gx + gw / 2,
    gz + (d - gz) / 2 + 0.5,
    gw / 2 + 0.55,
    (d - gz) / 2 + 1.05,
    0.12,
    34,
    6,
  );
  relief.ctx.fillStyle = '#a80000';
  relief.ctx.fill();
  relief.ctx.save();
  relief.ctx.clip();
  for (let i = 0; i < 90; i++) {
    const draw = () =>
      relief.stain(
        gx + relief.rng.next() * gw,
        relief.between(gz, d),
        relief.between(0.7, 2.6),
        relief.between(0.3, 0.8),
        i % 2 ? '0,255,255' : '255,0,0',
        i % 2 ? 0.34 : 0.16,
        relief.between(-0.3, 0.3),
      );
    if (i % 2) relief.sink(draw);
    else relief.add(draw);
  }
  relief.ctx.restore();
  ctx.save();
  p.blob(gx + gw / 2, gz + (d - gz) / 2 + 0.5, gw / 2 + 0.9, (d - gz) / 2 + 0.8, 0.16, 30, 5);
  ctx.clip();
  for (let i = 0; i < 50; i++)
    p.stain(
      gx + p.rng.next() * gw,
      p.between(gz, d),
      p.between(1, 3.4),
      p.between(0.6, 1.8),
      p.pick(['132,92,48', '236,204,142', '160,120,70']),
      0.3,
    );
  swells(p, gx, gz - 0.4, gw, d - gz + 0.4);
  for (let i = 0; i < 2600; i++) {
    const size = p.between(0.06, 0.2),
      x = gx + p.rng.next() * gw,
      z = p.between(gz, d);
    p.rect(x + 0.03, z + 0.05, size, size * 0.75, '#4a3c2a', 0.4);
    p.rect(x, z, size, size * 0.75, p.pick(['#e2c48c', '#b08a55', '#eedbb0', '#98754a']), 0.85);
  }
  p.tracks([gx + 2, d, gx + 4, 40, gx + 6, 34, gx + 3, gz - 2], '#8a6a40', 0.42, {
    width: 0.62,
    gauge: 2,
    tread: false,
    press: 0.6,
  });
  p.tracks([gx + gw - 2, d, gx + 10, 42, gx + 12, 34, gx + 13, gz - 2], '#8a6a40', 0.34, {
    width: 0.62,
    gauge: 2,
    tread: false,
    press: 0.6,
  });
  ctx.restore();

  badge(p, ...BADGE);
  // A square on the right that has to stay clear.
  const [kx, kz, kw, kd] = CLEAR;
  ctx.save();
  ctx.beginPath();
  ctx.rect(kx, kz, kw, kd);
  ctx.clip();
  for (let u = -kd; u < kw; u += 1.7)
    p.line(
      [
        [kx + u, kz + kd],
        [kx + u + kd, kz],
      ],
      '#e3a837',
      0.42,
      0.85,
    );
  ctx.restore();
  ctx.strokeStyle = '#e3a837';
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = 0.46;
  ctx.strokeRect(kx, kz, kw, kd);
  ctx.globalAlpha = 1;
  // Stop lines and arrows where the balloons come in.
  for (const side of [0, 1]) {
    const x = side ? w - 7.6 : 7.2;
    hazard(p, x, from + 0.4, 0.42, road - half - from - 0.8, 0.92);
    hazard(p, x, road + half + 0.4, 0.42, to - road - half - 0.8, 0.92);
  }
  p.wear(kx - 0.4, kz - 0.4, kw + 0.8, kd + 0.8, CONCRETE, 80, 0.5);
  p.wear(6, from, 3, to - from, CONCRETE, 60, 0.4);
  p.wear(w - 9, from, 3, to - from, CONCRETE, 60, 0.4);

  // Slabs give way at their corners, but not in the road, and under the sand nobody would see it.
  const buried = (x: number, z: number, room: number) =>
    Math.abs(z - road) < half + room || (x > gx - room && x < gx + gw + room && z > gz - room);
  slabs.forEach(([x, z, a, b], i) => {
    for (const [cx, cz, sx, sz] of [
      [x, z, 1, 1],
      [x + a, z + b, -1, -1],
    ]) {
      if (cx < 1 || cx > w - 1 || cz > d - 1 || cz < 10 || buried(cx, cz, 1.2)) continue;
      chip(p, cx, cz, sx, sz, p.between(0.5, 1.5));
      if (i % 2) crack(p, cx, cz, Math.atan2(sz, sx) + p.between(-0.3, 0.3), p.between(2.4, 4.4));
    }
  });
  roadPlate(p, 34.6, road - 1.9, 1.9, 3.8);
  roadPlate(p, 36.62, road - 1.75, 1.9, 3.8);
  // Whoever digs here next has sprayed on the ground what lies under it.
  for (const [x, z, turn, color] of [
    [41, 27.4, 0.1, '#ff5a3c'],
    [49.6, 16.6, 0.7, '#ff5a3c'],
  ] as const) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)],
      at = (a: number, b: number): [number, number] => [x + a * c - b * s, z + a * s + b * c];
    p.line([at(0, 0), at(3.2, 0)], color, 0.13, 0.8, [0.7, 0.35]);
    p.line([at(2.8, -0.45), at(3.4, 0), at(2.8, 0.45)], color, 0.13, 0.8);
    p.line([at(-0.7, -0.35), at(-0.1, 0.35)], color, 0.12, 0.75);
    p.line([at(-0.7, 0.35), at(-0.1, -0.35)], color, 0.12, 0.75);
  }
  // Weeds stand in the joints, thickest along the edges where nobody drives.
  for (let i = 0; i < 120; i++) {
    const rim = i < 80,
      side = p.rng.next(),
      [sx, sz, sw, sd] = p.pick(slabs);
    let [x, z] = i % 2 ? [sx, sz + side * sd] : [sx + side * sw, sz];
    if (rim)
      [x, z] =
        side < 0.55
          ? [p.rng.next() * w, d - p.between(0.1, 0.7)]
          : [side < 0.78 ? 0.4 : w - 0.4, 9 + p.rng.next() * (d - 9)];
    if (x < 0.2 || buried(x, z, 0.8)) continue;
    weeds(p, x, z, p.between(0.22, rim ? 0.62 : 0.44));
  }
  // On something as hard as this, wheels leave their rubber and hardly a dent.
  const rubber = '#33383c',
    press = 0.12;
  p.tracks([4, 21, 18, 21, 24, 26, 20, 38], rubber, 0.24, { press });
  p.tracks([60, 24, 48, 24, 42, 16, 46, 4], rubber, 0.24, { press });
  p.tracks([12, 4, 14, 14, 26, 14, 34, 19], rubber, 0.2, { gauge: 1.8, press });
  p.tracks([56, 44, 50, 34, 44, 30, 44, 24], rubber, 0.2, { gauge: 1.8, press });
  p.tracks([8, 44, 24, 44, 14, 28, 8, 28], rubber, 0.14, { gauge: 1.4, tread: false, press });
  for (const [x, z, r] of [
    [22, 13.6, 1.7],
    [47.4, 27.6, 1.3],
    [29, 4.6, 0.9],
  ]) {
    spill(p, x, z, r);
  }
  for (const at of PUDDLES.yard) damp(p, at, '62,54,50');
  for (const at of GRATES.yard) grate(p, at, { collar: '#767f84', dirt: '#8b8d89' });
  for (const [x, z] of [
    [31.6, 12.6],
    [50.2, 43.4],
  ]) {
    p.stain(x, z, 0.95, 0.95, '30,34,38', 0.5);
    ctx.fillStyle = '#6b7276';
    ctx.beginPath();
    ctx.arc(x, z, 0.62, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#a7aeae';
    ctx.lineWidth = 0.08;
    ctx.stroke();
    for (let a = -2; a <= 2; a++) p.rect(x - 0.42, z + a * 0.19 - 0.04, 0.84, 0.07, '#4a5155');
  }
  shade(p, arena, '40,30,46');
  return p;
}

/** Says what each spot is made of: loose stones in red, straw in green, boards and paint in blue. */
function matterMap(arena: Arena) {
  const { width: w, depth: d, kind } = arena;
  const p = new Painter(w, d, 9, 77);
  p.fill('#000000');
  p.ctx.globalCompositeOperation = 'lighter';
  const [from, to] = gateSpan(d);
  if (kind === 'barn') {
    for (let i = 0; i < 60; i++)
      p.stain(
        p.rng.next() * w,
        p.rng.next() * d,
        p.between(0.8, 3),
        p.between(0.5, 1.8),
        '150,0,0',
        0.5,
      );
    // Lime keeps its edges where the bare earth is calmed.
    p.ctx.save();
    p.ctx.translate(w / 2, RING[0]);
    p.ctx.rotate(-Math.PI / 4);
    p.ctx.strokeStyle = p.ctx.fillStyle = '#0000ff';
    p.ctx.lineWidth = RING[1] * 0.17;
    p.ctx.beginPath();
    p.ctx.arc(0, 0, RING[1] * 0.94, 0, 7);
    p.ctx.stroke();
    for (let point = 0; point < 5; point++)
      for (const side of [1, -1] as const) {
        starHalf(p.ctx, RING[1] * 0.77, point, side);
        p.ctx.fill();
      }
    p.ctx.restore();
    p.rect(0, 0, w * 0.34 - 0.6, 1.65, '#0000ff');
    p.rect(w * 0.57 + 0.6, 0, w * 0.43 - 0.6, 1.65, '#0000ff');
    for (const x of [0, w - 5]) p.rect(x, from, 5, to - from, '#0000ff');
    p.rect(0, d - 5.8, w, 5.8, '#00d000');
    p.foot(w / 2, d - 2.9, w, 5.8, 1.6, 0.7, '0,120,0');
    for (const o of arena.obstacles)
      if (o.kind === 'hay' && !o.loose)
        p.stain(o.x, o.z, o.w / 2 + 1.7, o.d / 2 + 1.6, '0,190,0', 0.9);
  } else {
    // Whatever is painted on keeps its edges, wherever the bare floor is calmed.
    p.rect(0, 2, w, 7, '#0000ff');
    p.blob(BADGE[0], BADGE[1], BADGE[2] + 0.2, BADGE[2] + 0.2, 0, 40, 2);
    p.ctx.fillStyle = '#0000ff';
    p.ctx.fill();
    p.rect(CLEAR[0] - 0.4, CLEAR[1] - 0.4, CLEAR[2] + 0.8, CLEAR[3] + 0.8, '#0000ff');
    for (const [x, z, a, b] of yardSlabs(w, d)) {
      if (x) p.rect(x - 0.2, z, 0.5, b, '#0000ff');
      if (z > 9 && z < d - 1) p.rect(0, z - 0.2, x + a, 0.5, '#0000ff');
    }
    for (const [x, z, rx, rz] of PUDDLES.yard) p.stain(x, z, rx * 1.9, rz * 2.1, '0,0,255', 1);
    p.rect(0, d * 0.47 - 2.9, w, 5.8, '#1c0000');
    p.foot(w * 0.5, d * 0.79 + 0.6, w * 0.24, d * 0.42, 1.5, 1, '255,0,0');
    // Grit gathers along the kerbs.
    for (let i = 0; i < 46; i++)
      p.stain(
        p.rng.next() * w,
        i % 2 ? p.between(0, 1) : d - p.between(0, 1),
        p.between(0.8, 2.4),
        p.between(0.3, 0.8),
        '130,0,0',
        0.6,
      );
  }
  const texture = p.texture();
  texture.colorSpace = NoColorSpace;
  return texture;
}

export interface FloorPainting {
  map: CanvasTexture;
  matter: CanvasTexture;
  relief: CanvasTexture;
  size: [number, number];
}
const painted = new Map<string, FloorPainting>();
/** The painted floor of an arena. Its fixed scenery never moves, so one per arena is enough. */
export function floorPainting(arena: Arena, fine: boolean) {
  const key = `${arena.kind}${fine}`;
  let painting = painted.get(key);
  if (!painting) {
    const floor =
      arena.kind === 'barn'
        ? barnFloor(arena, fine ? 42 : 24, fine ? RELIEF.fine : RELIEF.plain)
        : yardFloor(arena, fine ? 38 : 20, fine ? RELIEF.fine : RELIEF.plain);
    const relief = floor.relief!.texture();
    relief.colorSpace = NoColorSpace;
    painting = {
      map: floor.texture(),
      matter: matterMap(arena),
      relief,
      size: [arena.width, arena.depth],
    };
    painted.set(key, painting);
  }
  return painting;
}
