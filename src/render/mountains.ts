import { Color, MathUtils, Vector3 } from 'three';
import type { ArenaKind } from '../sim/data';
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
    rise: 66,
    seed: 3.7,
    haze: 0.26,
    stride: 74,
    lit: '#b9a9a8',
    shade: '#4567ad',
    green: '#5f8fa0',
    snow: 0.66,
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
    rise: 58,
    seed: 21.4,
    haze: 0.52,
    lit: '#d2b3a4',
    shade: '#6a80ba',
    green: '#8a9cb4',
    snow: 0.66,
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
/** Sharp on top and wide below, as water leaves a mountain. */
const crest = (x: number, z: number) => 1 - Math.abs(soft(x, z) * 2 - 1);

/** How high a range stands at a place, from 0 to about 1. */
function height({ seed, stride, from, to }: Range, x: number, z: number) {
  const t = MathUtils.clamp((Math.hypot(x, z) - from) / (to - from), 0, 1);
  let [u, v] = [x / stride + seed * 5, z / stride + seed * 3];
  // Ridges wander, or they would run as straight as a wall.
  const wander = soft(u * 1.3 + 4, v * 1.3) - 0.5;
  u += wander * 0.7;
  v -= wander * 0.55;
  let sum = 0,
    size = 0.56,
    weight = 1;
  for (let i = 0; i < 5; i++) {
    const c = crest(u, v) ** 2;
    sum += c * size * weight;
    // Only what already stands high is cut finer: valleys stay smooth.
    weight = MathUtils.clamp(c * 1.7, 0, 1);
    size *= 0.5;
    [u, v] = [u * 1.62 - v * 1.24 + 3.1, u * 1.24 + v * 1.62 + 5.7];
  }
  const rise = Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.5);
  return rise * (0.16 + sum * 0.95) * (0.62 + 0.55 * soft(x / 120 + seed, z / 120));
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
    const [around, rows] = [840, 26];
    const [lit, shade, green] = [range.lit, range.shade, range.green].map((hex) => new Color(hex)),
      snow = SNOW.map((hex) => new Color(hex));
    const spot = (i: number, k: number) => {
      const a = ((i % around) / around) * Math.PI * 2,
        r = from + (to - from) * (k / rows);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      return new Vector3(x, height(range, x, z) * rise - 1, z);
    };
    const grid = Array.from({ length: around }, (_, i) =>
      Array.from({ length: rows + 1 }, (_, k) => spot(i, k)),
    );
    const tones = grid.map((column) =>
      column.map(({ x, y, z }) => {
        const e = 1.1,
          here = y + 1;
        n.set(
          here - height(range, x + e, z) * rise,
          e,
          here - height(range, x, z + e) * rise,
        ).normalize();
        const light = n.dot(slant),
          high = here / rise,
          rough = soft(x / 7 + 3, z / 7);
        // Two clear tones with a short way between them, as one would paint it.
        const day = MathUtils.smoothstep(light + (rough - 0.5) * 0.12, 0.08, 0.42);
        color.copy(shade).lerp(lit, day);
        const strata = Math.sin(here * 1.15 + rough * 5) * 0.5 + 0.5;
        color.multiplyScalar(0.94 + strata * 0.1);
        // Woods climb as far as it is neither high nor steep.
        const wooded = MathUtils.smoothstep(n.y * 0.5 - high + rough * 0.22, 0.02, 0.2);
        tint.copy(green).multiplyScalar(0.62 + day * 0.5);
        color.lerp(tint, wooded * 0.85);
        const lies = MathUtils.smoothstep(
          high + (n.y - 0.6) * 0.34 + (rough - 0.5) * 0.18,
          range.snow,
          range.snow + 0.05,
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
