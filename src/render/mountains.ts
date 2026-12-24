import { Color, MathUtils, Vector3 } from 'three';
import { type ArenaKind, Random } from '../sim/data';
import { noise } from './finale-kit';

/** A range of mountains round the arena: distance, height, and how far the haze has taken it. */
interface Range {
  from: number;
  to: number;
  rise: number;
  seed: number;
  haze: number;
  /** Size of its forms: how many metres one peak takes. */
  stride: number;
  /** Rock in the sun and out of it, and what grows on its feet. */
  lit: string;
  shade: string;
  green: string;
  snow: number;
}

const FARM: Range[] = [
  {
    from: 214,
    to: 270,
    rise: 84,
    seed: 3.7,
    haze: 0.18,
    stride: 56,
    lit: '#b9a9a8',
    shade: '#4567ad',
    green: '#5f8fa0',
    snow: 0.54,
  },
  {
    from: 166,
    to: 226,
    rise: 29,
    seed: 11.2,
    haze: 0.2,
    stride: 46,
    lit: '#b59f86',
    shade: '#3f5f97',
    green: '#4f8a62',
    snow: 2,
  },
];
const TOWN: Range[] = [
  {
    ...FARM[0],
    rise: 72,
    seed: 21.4,
    haze: 0.42,
    lit: '#d2b3a4',
    shade: '#6a80ba',
    green: '#8a9cb4',
    snow: 0.54,
  },
  {
    ...FARM[1],
    rise: 19,
    seed: 31.9,
    haze: 0.38,
    lit: '#cfae8c',
    shade: '#6d7fae',
    green: '#8f9f78',
    snow: 2,
  },
];

/** Noise without a grid: two layers, turned against each other. */
const soft = (x: number, z: number) =>
  noise(x, z) * 0.6 + noise(x * 0.8 - z * 0.6 + 31, x * 0.6 + z * 0.8 + 7) * 0.4;

/** A peak hewn from flat faces: where it stands, how high and wide, and which way each face looks. */
interface Peak {
  x: number;
  z: number;
  high: number;
  reach: number;
  /** Direction of a face, and how far out it meets the ground. */
  faces: [number, number, number][];
}

/** Great peaks stand apart from each other, with lesser ones leaning on their shoulders. */
function peaks({ from, to, stride, seed }: Range) {
  const rng = new Random(Math.round(seed * 1000)),
    all: Peak[] = [];
  const hew = (x: number, z: number, high: number, wide: number) => {
    const count = 5 + Math.floor(rng.next() * 3),
      turn = rng.next() * 7;
    const faces = Array.from({ length: count }, (_, i): [number, number, number] => {
      const a = turn + ((i + (rng.next() - 0.5) * 0.7) / count) * Math.PI * 2;
      return [Math.cos(a), Math.sin(a), wide * (0.72 + rng.next() * 0.56)];
    });
    all.push({ x, z, high, reach: wide * 2.4, faces });
  };
  const middle = from + (to - from) * 0.62,
    count = Math.round((middle * Math.PI * 2) / stride);
  for (let i = 0; i < count; i++) {
    const a = ((i + (rng.next() - 0.5) * 0.6) / count) * Math.PI * 2,
      r = middle + (rng.next() - 0.5) * (to - from) * 0.3,
      high = 0.52 + 0.48 * rng.next() ** 1.3,
      wide = stride * (0.78 + 0.5 * high);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    hew(x, z, high, wide);
    for (let n = 0; n < 5; n++) {
      const b = rng.next() * 7,
        out = wide * (0.3 + rng.next() * 0.42);
      hew(
        x + Math.cos(b) * out,
        z + Math.sin(b) * out,
        high * (0.34 + rng.next() * 0.36),
        wide * (0.3 + rng.next() * 0.22),
      );
    }
  }
  return all;
}

/** Sharp crests with round hollows between them: spurs that water has left standing. */
const crest = (x: number, z: number) => 1 - Math.abs(soft(x, z) * 2 - 1);

/** How high a range stands at a place, from 0 to about 1. */
function height({ stride, from, to }: Range, near: Peak[], x: number, z: number) {
  // The edges between two faces wander a little, or it would be cut glass.
  const wander = stride * 0.16;
  const [u, v] = [
    x + (soft(x / 15 + 4, z / 15) - 0.5) * wander,
    z + (soft(x / 15, z / 15 + 9) - 0.5) * wander,
  ];
  let top = 0;
  for (const { x: px, z: pz, high, faces } of near) {
    const [dx, dz] = [u - px, v - pz];
    let out = 0;
    for (const [nx, nz, far] of faces) out = Math.max(out, (dx * nx + dz * nz) / far);
    // Steep at the summit, and easing off toward the ground.
    top = Math.max(top, high * (1 - out) * (1 - 0.3 * Math.min(1, out)));
  }
  // The summit stays whole; below it every face is cut up by gullies, large ones and then small.
  const cut = Math.max(0, top) * (1 - top * 0.45),
    size = stride / 56;
  top +=
    cut *
    ((crest(x / (17 * size) + 3, z / (17 * size)) - 0.72) * 0.62 +
      (crest(x / (6.5 * size), z / (6.5 * size) + 5) - 0.72) * 0.2);
  const t = MathUtils.clamp((Math.hypot(x, z) - from) / (to - from), 0, 1);
  return Math.max(top, 0.05) * Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.5);
}

const SNOW = ['#fffaf0', '#9dbdee'];

/**
 * Adds the mountains to a list of corners and their colours. All light is painted in: a warm side
 * and a cool one, snow that runs down the gullies, woods at the feet, and haze between the ranges.
 */
export function mountains(kind: ArenaKind, at: number[], paint: number[]) {
  // Air this thick has the colour of the sky behind it.
  const haze = new Color(kind === 'barn' ? '#a4cdee' : '#d3d3e0');
  // They are lit from the side, or they would have no form.
  const slant = new Vector3(-0.8, 0.42, -0.24).normalize();
  const [color, tint, n] = [new Color(), new Color(), new Vector3()];
  for (const range of kind === 'barn' ? FARM : TOWN) {
    const { from, to, rise } = range;
    const [around, rows] = [1040, 32];
    const standing = peaks(range);
    const close = (x: number, z: number) =>
      standing.filter((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < p.reach ** 2);
    const [lit, shade, green] = [range.lit, range.shade, range.green].map((hex) => new Color(hex)),
      snow = SNOW.map((hex) => new Color(hex));
    const spot = (i: number, k: number) => {
      const a = ((i % around) / around) * Math.PI * 2,
        r = from + (to - from) * (k / rows);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      return new Vector3(x, height(range, close(x, z), x, z) * rise - 1, z);
    };
    const grid = Array.from({ length: around }, (_, i) =>
      Array.from({ length: rows + 1 }, (_, k) => spot(i, k)),
    );
    const tones = grid.map((column) =>
      column.map(({ x, y, z }) => {
        const e = 1.1,
          here = y + 1,
          near = close(x, z);
        n.set(
          here - height(range, near, x + e, z) * rise,
          e,
          here - height(range, near, x, z + e) * rise,
        ).normalize();
        const light = n.dot(slant),
          high = here / rise,
          rough = soft(x / 7 + 3, z / 7);
        // Two clear tones with a short way between them, as one would paint it.
        const day = MathUtils.smoothstep(light + (rough - 0.5) * 0.06, 0.06, 0.5);
        color.copy(shade).lerp(lit, day);
        color.multiplyScalar(0.95 + rough * 0.1);
        // Bands of darker stone lie across it, tilted like the rest of the land.
        const band = noise(x / 40 + 7, (y + x * 0.12 - z * 0.08) / 3.4);
        color.multiplyScalar(1 - 0.17 * MathUtils.smoothstep(band, 0.52, 0.7));
        // Woods climb as far as it is neither high nor steep.
        const wooded = MathUtils.smoothstep(n.y * 0.5 - high + rough * 0.22, 0.02, 0.2);
        tint.copy(green).multiplyScalar(0.62 + day * 0.5);
        color.lerp(tint, wooded * 0.85);
        // Its edge is drawn in teeth: long ones down the gullies, short ones on the ribs.
        const teeth = Math.abs(((x * 0.7 + z * 0.9) / 7 + rough * 1.4) % 1) * 2 - 1;
        const lies = MathUtils.smoothstep(
          high + (Math.abs(teeth) - 0.5) * 0.13 + (rough - 0.5) * 0.12,
          range.snow - 0.02,
          range.snow + 0.02,
        );
        color.lerp(tint.copy(snow[1]).lerp(snow[0], MathUtils.smoothstep(light, -0.06, 0.4)), lies);
        const foot = Math.max(0, 1 - high * 2.4) * 0.5;
        return color.clone().lerp(haze, Math.min(0.95, range.haze + foot));
      }),
    );
    const corner = (i: number, k: number) => {
      const p = grid[i % around][k],
        c = tones[i % around][k];
      at.push(p.x, p.y, p.z);
      paint.push(c.r, c.g, c.b);
    };
    for (let i = 0; i < around; i++)
      for (let k = 0; k < rows; k++) {
        // The far side of the last crest is never seen.
        corner(i, k);
        corner(i, k + 1);
        corner(i + 1, k);
        corner(i + 1, k);
        corner(i, k + 1);
        corner(i + 1, k + 1);
      }
  }
}
