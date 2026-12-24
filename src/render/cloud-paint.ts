import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import { Random } from '../sim/data';
import { lattice } from './surface-paint';

// A cloud is modelled once, as a relief of domes on domes that run into each other, and kept as a
// picture: which way its surface leans, how thick it is and where it ends. The sky colours it.

/** Pictures side by side and one above the other. */
export const CLOUD_GRID: [number, number] = [2, 4];
const [W, H] = [512, 256];
/** Heaps that stand tall, long banks, and scraps of fair weather. */
const KINDS = ['heap', 'heap', 'bank', 'bank', 'puff', 'puff', 'scrap', 'scrap'] as const;
type Kind = (typeof KINDS)[number];

/** Two domes meet in a soft valley, never in a cut. */
function melt(a: number, b: number, soft: number) {
  const h = MathUtils.clamp(0.5 + (0.5 * (a - b)) / soft, 0, 1);
  return b + (a - b) * h + soft * h * (1 - h);
}

const BASE = H * 0.13;
/** Height of the outline over the foot, from the left end (-1) to the right one (1). */
function skyline(kind: Kind, rng: Random) {
  const side = rng.next() < 0.5 ? -1 : 1,
    peak = side * (0.1 + rng.next() * 0.22),
    second = -side * (0.42 + rng.next() * 0.14);
  const hump = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));
  const shapes: Record<Kind, (x: number) => number> = {
    heap: (x) => 0.2 + 0.62 * hump(x, peak, 0.32) + 0.3 * hump(x, second, 0.22),
    bank: (x) => 0.18 + 0.26 * hump(x, peak, 0.34) + 0.2 * hump(x, second, 0.26),
    puff: (x) => 0.13 + 0.4 * hump(x, peak, 0.36) + 0.16 * hump(x, second, 0.2),
    scrap: (x) => 0.08 + 0.16 * hump(x, peak, 0.36) + 0.08 * hump(x, second, 0.2),
  };
  return (x: number) => shapes[kind](x) * Math.max(0, 1 - x * x) ** 0.4;
}

function model(kind: Kind, rng: Random) {
  const relief = new Float32Array(W * H).fill(-1e3);
  const long = W * { heap: 0.42, bank: 0.47, puff: 0.38, scrap: 0.4 }[kind],
    line = skyline(kind, rng);
  const dome = (cx: number, cy: number, r: number, z: number, soft: number) => {
    // The foot of a cloud is level, whatever swells above it.
    for (let y = Math.max(0, Math.floor(BASE - 26)); y < Math.min(H, cy + r); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(W, cx + r); x++) {
        const d = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
        if (d >= 1) continue;
        const i = y * W + x;
        relief[i] = melt(relief[i], z + r * Math.sqrt(1 - d), soft);
      }
  };
  /** Domes grow out of the upper side of a dome, and out of those again. */
  const swell = (cx: number, cy: number, r: number, z: number, depth: number) => {
    dome(cx, cy, r, z, r * 0.3);
    if (!depth || r < 5) return;
    const count = depth > 1 ? 7 : 5,
      from = rng.next() * 0.5;
    for (let i = 0; i < count; i++) {
      const a = Math.PI * (-0.08 + (1.16 * (i + from)) / count),
        out = r * (0.5 + rng.next() * 0.38),
        child = r * (0.3 + rng.next() ** 1.6 * 0.3);
      const [x, y] = [cx + Math.cos(a) * out, cy + Math.sin(a) * out];
      const over = Math.sqrt(Math.max(0, r * r - out * out));
      swell(x, y, child, z + over - child * 0.55, depth - 1);
    }
  };
  // Big domes stand side by side on the foot, and on top of one another where it towers up.
  const step = { heap: 0.2, bank: 0.17, puff: 0.24, scrap: 0.17 }[kind];
  for (let x = -0.9; x <= 0.92; x += step * (0.8 + rng.next() * 0.4)) {
    const top = line(x) * H,
      r = Math.min(top * 0.62, W * step * 0.46);
    if (r < 4) continue;
    for (let y = r * 0.35; ; y += r * 0.85) {
      const last = y + r >= top;
      const [cx, cy] = [W / 2 + x * long + (rng.next() - 0.5) * r * 0.5, Math.min(y, top - r)];
      swell(
        cx,
        BASE + Math.max(r * 0.3, cy),
        r * (0.9 + rng.next() * 0.2),
        rng.next() * r * 0.4,
        2,
      );
      if (last) break;
    }
  }
  return relief;
}

/** The mean of a square around every place, to tell hollows from swells. */
function blurred(f: Float32Array, reach: number) {
  const pass = (from: Float32Array, dx: number, dy: number) => {
    const to = new Float32Array(from.length);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let sum = 0;
        for (let k = -reach; k <= reach; k += 3)
          sum +=
            from[MathUtils.clamp(y + k * dy, 0, H - 1) * W + MathUtils.clamp(x + k * dx, 0, W - 1)];
        to[y * W + x] = sum / (Math.floor((2 * reach) / 3) + 1);
      }
    return to;
  };
  return pass(pass(f, 1, 0), 0, 1);
}

let atlas: DataTexture | undefined;
/** Red and green: lean to the right and up, blue: how open to the sky, alpha: where it is cloud. */
export function cloudAtlas() {
  if (atlas) return atlas;
  const [across, down] = CLOUD_GRID,
    wide = across * W,
    pixels = new Uint8Array(wide * down * H * 4);
  const fray = lattice(22, 11, 91),
    lint = lattice(60, 30, 93);
  KINDS.forEach((kind, n) => {
    const f = model(kind, new Random(311 + n * 17)).map((h) => Math.max(0, h));
    const wideMean = blurred(f, 15);
    const [ox, oy] = [(n % across) * W, Math.floor(n / across) * H];
    let top = 0;
    f.forEach((h, i) => h > 1 && (top = Math.max(top, Math.floor(i / W))));
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x,
          here = f[i];
        const at = (dx: number, dy: number) =>
          f[MathUtils.clamp(y + dy, 0, H - 1) * W + MathUtils.clamp(x + dx, 0, W - 1)];
        const [lx, ly] = [(at(-1, 0) - at(1, 0)) / 2, (at(0, -1) - at(0, 1)) / 2],
          steep = Math.hypot(lx, ly, 1);
        // The edge is firm on top and dissolves toward the foot.
        const low = 1 - MathUtils.smoothstep(y, BASE - 6, BASE + H * 0.07),
          torn = fray(x / W, y / H) * 0.6 + lint(x / W, y / H) * 0.4;
        const cover =
          MathUtils.smoothstep(here, 0.6, 7) *
          MathUtils.smoothstep(y + torn * 15, BASE + 2, BASE + 15);
        const open =
          0.5 +
          MathUtils.clamp((here - wideMean[i]) / 34, -0.32, 0.3) +
          0.42 * (MathUtils.clamp((y - BASE) / Math.max(1, top - BASE), 0, 1) - 0.5) -
          low * 0.12;
        const j = ((oy + y) * wide + ox + x) * 4;
        pixels[j] = (lx / steep) * 127 + 128;
        pixels[j + 1] = (ly / steep) * 127 + 128;
        pixels[j + 2] = MathUtils.clamp(open, 0, 1) * 255;
        pixels[j + 3] = cover * 255;
      }
  });
  atlas = new DataTexture(pixels, wide, down * H, RGBAFormat, UnsignedByteType);
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.magFilter = LinearFilter;
  atlas.generateMipmaps = true;
  atlas.anisotropy = 4;
  atlas.needsUpdate = true;
  return atlas;
}
