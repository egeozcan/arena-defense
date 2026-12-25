import type { Painter } from './paint-kit';

// How the grass round the arena is laid out: laps of a mower, islands of tall meadow that stand up
// from the lawn, clover, and a ragged lip wherever grass meets a road.

type Point = [x: number, z: number];
type Rgb = [number, number, number];

/** What is painted at a spot right now. Later strokes do not change what it answers. */
export function tonesOf(p: Painter) {
  const { canvas, scale } = p,
    { data } = p.ctx.getImageData(0, 0, canvas.width, canvas.height);
  return (x: number, z: number): Rgb => {
    const u = Math.min(canvas.width - 1, Math.max(0, Math.floor((x - p.left) * scale))),
      v = Math.min(canvas.height - 1, Math.max(0, Math.floor((z - p.top) * scale))),
      at = (v * canvas.width + u) * 4;
    return [data[at], data[at + 1], data[at + 2]];
  };
}
/** A tone made lighter or darker, and warmer or cooler with it. */
export const shift = ([r, g, b]: Rgb, much: number, warm = 0) =>
  `rgb(${[r * much + warm, g * much + warm * 0.9, b * much - warm * 0.3]
    .map((v) => Math.round(Math.min(255, Math.max(0, v))))
    .join(',')})`;

/** Laps round the arena: grass lies the other way on every second one and shines differently. */
export function mown(
  p: Painter,
  w: number,
  d: number,
  laps: number,
  wide: number,
  tones: [string, string],
) {
  const { ctx } = p;
  for (let lap = laps; lap > 0; lap--) {
    const out = lap * wide;
    ctx.fillStyle = tones[lap % 2];
    ctx.beginPath();
    ctx.roundRect(-out, -out, w + out * 2, d + out * 2, out * 0.75);
    ctx.fill();
    // Where one lap overlaps the next a thin darker seam is left.
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#2f6a34';
    ctx.lineWidth = 0.16;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** A closed outline with a few broad lobes, like a cushion of moss. */
function cushion(p: Painter, x: number, z: number, rx: number, rz: number, turn: number) {
  const [a, b, c] = [p.between(0, 6), p.between(0, 6), p.between(0, 6)],
    steps = Math.ceil((rx + rz) * 9),
    [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return Array.from({ length: steps }, (_, i): Point => {
    const t = (i / steps) * Math.PI * 2,
      r = 1 + 0.15 * Math.sin(t * 2 + a) + 0.1 * Math.sin(t * 3 + b) + 0.05 * Math.sin(t * 7 + c);
    const [u, v] = [Math.cos(t) * r * rx, Math.sin(t) * r * rz];
    return [x + u * cos - v * sin, z + u * sin + v * cos];
  });
}
function trace(p: Painter, outline: Point[], dx = 0, dz = 0) {
  p.ctx.beginPath();
  outline.forEach(([x, z], i) => (i ? p.ctx.lineTo(x + dx, z + dz) : p.ctx.moveTo(x + dx, z + dz)));
  p.ctx.closePath();
}

export interface Island {
  outline: Point[];
  top: string;
}
/** An island of tall grass. Its edge, which shows how tall it is, comes later with `islandEdge`. */
export function island(
  p: Painter,
  at: [x: number, z: number, rx: number, rz: number, turn: number],
  top: string,
): Island {
  const outline = cushion(p, ...at);
  // It keeps the sun, which comes from -x and +z, from the lawn behind it.
  p.ctx.globalAlpha = 0.5;
  p.ctx.fillStyle = '#1d5238';
  trace(p, outline, 0.62, -0.46);
  p.ctx.fill();
  p.ctx.globalAlpha = 1;
  p.ctx.fillStyle = top;
  trace(p, outline);
  p.ctx.fill();
  return { outline, top };
}

/** One blade from `a`, bent by nothing: a triangle with a foot of `wide`. */
function blade(p: Painter, x: number, z: number, dx: number, dz: number, wide: number) {
  const long = Math.hypot(dx, dz) || 1,
    [nx, nz] = [(-dz / long) * wide, (dx / long) * wide];
  p.ctx.moveTo(x - nx, z - nz);
  p.ctx.lineTo(x + dx, z + dz);
  p.ctx.lineTo(x + nx, z + nz);
}

/** The wall of stalks that the camera sees at the near side of an island, and the light on its far rim. */
export function islandEdge(p: Painter, { outline }: Island, tone: (x: number, z: number) => Rgb) {
  const { ctx } = p,
    n = outline.length;
  const middle = outline.reduce(([a, b], [x, z]) => [a + x / n, b + z / n], [0, 0]);
  const near = outline.filter(([x, z]) => x - middle[0] + z - middle[1] > -0.35);
  near.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  // First the shaded stalks, a hand further down than the tips.
  for (const [i, [x, z]] of near.entries()) {
    const ground = tone(x - 0.12, z - 0.12);
    for (let k = 0; k < 3; k++) {
      const [u, v] = [x + p.between(-0.16, 0.16), z + p.between(-0.16, 0.16)],
        reach = p.between(0.38, 0.62);
      ctx.fillStyle = shift(ground, 0.42 + 0.12 * ((i + k) % 2), -8);
      ctx.beginPath();
      blade(p, u, v, reach * p.between(0.7, 1), reach * p.between(0.7, 1), 0.075);
      ctx.fill();
    }
  }
  for (const [x, z] of near)
    for (let k = 0; k < 2; k++) {
      const ground = tone(x - 0.16, z - 0.16),
        reach = p.between(0.1, 0.24);
      ctx.fillStyle = shift(ground, p.between(1, 1.16), 6);
      ctx.beginPath();
      blade(
        p,
        x + p.between(-0.2, 0.1),
        z + p.between(-0.2, 0.1),
        reach * p.between(0.6, 1.1),
        reach * p.between(0.6, 1.1),
        0.08,
      );
      ctx.fill();
    }
  // The far rim stands against its own shade, and its tips catch the sun.
  for (const [x, z] of outline) {
    if (x - middle[0] + z - middle[1] > -0.35) continue;
    const ground = tone(x + 0.2, z + 0.2),
      reach = p.between(0.2, 0.42);
    ctx.fillStyle = shift(ground, p.between(1.16, 1.32), 16);
    ctx.beginPath();
    blade(p, x + 0.1, z + 0.1, -reach * p.between(0.5, 1), -reach * p.between(0.5, 1), 0.07);
    ctx.fill();
  }
}

/** Clover: a low dark mat full of small round leaves and pale heads. */
export function clover(p: Painter, x: number, z: number, rx: number, rz: number, heads: string[]) {
  const { ctx } = p,
    outline = cushion(p, x, z, rx, rz, p.between(0, 3));
  ctx.save();
  trace(p, outline);
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = '#4d9a4c';
  ctx.fill();
  ctx.globalAlpha = 1;
  const reach = Math.max(rx, rz) * 1.25;
  for (let i = 0; i < rx * rz * 60; i++) {
    const [u, v] = [x + p.between(-reach, reach), z + p.between(-reach, reach)];
    if (!ctx.isPointInPath((u - p.left) * p.scale, (v - p.top) * p.scale)) continue;
    const r = p.between(0.05, 0.1),
      head = p.rng.next() < 0.13;
    dots.push([u, v, r, head ? p.pick(heads) : p.pick(['#3f8a48', '#66b355', '#7cc25d'])]);
  }
  for (const [u, v, r, color] of dots) {
    ctx.fillStyle = 'rgba(28,78,44,.5)';
    ctx.beginPath();
    ctx.arc(u + 0.04, v + 0.05, r, 0, 7);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(u, v, r, 0, 7);
    ctx.fill();
  }
  dots.length = 0;
  ctx.restore();
}
const dots: [number, number, number, string][] = [];

/**
 * The lip of grass along a road: cushions of it hang over the edge, each with its own shade below.
 * `points` run along the edge, and `side` tells on which hand the grass is.
 */
export function verge(
  p: Painter,
  points: Point[],
  side: 1 | -1,
  tone: (x: number, z: number) => Rgb,
) {
  const { ctx } = p;
  const spots: [x: number, z: number, nx: number, nz: number, r: number][] = [];
  let left = 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, z0] = points[i - 1],
      [x1, z1] = points[i],
      long = Math.hypot(x1 - x0, z1 - z0);
    if (!long) continue;
    const [nx, nz] = [(-(z1 - z0) / long) * side, ((x1 - x0) / long) * side];
    for (; left < long; left += p.between(0.2, 0.42)) {
      const t = left / long,
        out = 0.16 * Math.sin((x0 + z0 + left) * 0.9) + p.between(0, 0.16);
      spots.push([
        x0 + (x1 - x0) * t + nx * out,
        z0 + (z1 - z0) * t + nz * out,
        nx,
        nz,
        p.between(0.2, 0.36),
      ]);
    }
    left -= long;
  }
  ctx.fillStyle = 'rgba(46,38,26,.5)';
  for (const [x, z, , , r] of spots) {
    ctx.beginPath();
    ctx.ellipse(x + 0.09, z + 0.12, r * 1.12, r, 0, 0, 7);
    ctx.fill();
  }
  for (const [x, z, nx, nz, r] of spots) {
    const ground = tone(x + nx * 0.9, z + nz * 0.9);
    ctx.fillStyle = shift(ground, 0.86, -4);
    ctx.beginPath();
    ctx.ellipse(x, z, r, r * 0.86, 0, 0, 7);
    ctx.fill();
  }
  for (const [x, z, nx, nz, r] of spots) {
    const ground = tone(x + nx * 0.9, z + nz * 0.9);
    for (let k = 0; k < 4; k++) {
      const t = p.between(0, 6.28),
        reach = r * p.between(0.7, 1.2);
      ctx.fillStyle = shift(ground, k % 2 ? 1.12 : 1, k % 2 ? 9 : 2);
      ctx.beginPath();
      blade(p, x + nx * r * 0.4, z + nz * r * 0.4, Math.cos(t) * reach, Math.sin(t) * reach, 0.07);
      ctx.fill();
    }
  }
}
