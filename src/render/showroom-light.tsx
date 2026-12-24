import type { BakeLight } from './showroom-kit';

/** A solid that blocks baked light: x0, y0, z0, x1, y1, z1 in room space. */
export type Blocker = readonly [number, number, number, number, number, number];

interface Lamp {
  at: readonly [number, number, number];
  color: readonly [number, number, number];
  /** Distance at which the light has dropped to half. */
  reach: number;
  /** Spreads the ray origins to soften the shadow edge. */
  size: number;
}

const WARM = [1, 0.76, 0.5] as const;
const tint = (color: readonly number[], power: number) =>
  color.map((c) => c * power) as unknown as [number, number, number];

export const WALL_LAMPS = [-1.55, 0.95, 3.75, 6.25] as const;
export const CEILING_LAMPS = [-3.7, 3.9] as const;

const LAMPS: Lamp[] = [
  ...WALL_LAMPS.map((x) => ({
    at: [x, 4.28, -5.2] as const,
    color: tint(WARM, 3.4),
    reach: 1.25,
    size: 0.25,
  })),
  ...CEILING_LAMPS.map((x) => ({
    at: [x, 5.7, -1.6] as const,
    color: tint(WARM, 2.6),
    reach: 2.6,
    size: 0.4,
  })),
  { at: [9.4, 5.2, -4.2], color: tint(WARM, 2.4), reach: 1.9, size: 0.3 },
  // The same sun behind the door windows and in the high window.
  { at: [-5.4, 2.6, -5.3], color: tint([1, 0.76, 0.46], 0.9), reach: 1.6, size: 0.5 },
  { at: [0.2, 6.6, -5.2], color: tint([1, 0.86, 0.66], 1.2), reach: 2.2, size: 0.6 },
  // A lamp nobody sees throws a pool on the wall right behind the stand: the vehicle stands out
  // against it with its whole outline.
  { at: [0.4, 2.9, -3.9], color: tint([1, 0.8, 0.56], 1.5), reach: 1.9, size: 0.6 },
  // Open side of the garage.
  { at: [-9, 7, 8], color: tint([0.55, 0.72, 1], 0.62), reach: 16, size: 1.4 },
  { at: [6, 7, 11], color: tint([1, 0.86, 0.7], 0.6), reach: 16, size: 1.4 },
];
// Kept low: the room is a backdrop, and the lamps pick out what is worth a look.
const SKY = [0.22, 0.275, 0.39] as const;
const GROUND = [0.29, 0.265, 0.27] as const;
const BACK_WALL = -6.2;

/** Whether any of the solids lies between a point and the point (dx, dy, dz) further. */
function blocked(
  solids: Float64Array,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
) {
  const ex = x + dx,
    ey = y + dy,
    ez = z + dz;
  for (let i = 0; i < solids.length; i += 6) {
    const x0 = solids[i],
      y0 = solids[i + 1],
      z0 = solids[i + 2],
      x1 = solids[i + 3],
      y1 = solids[i + 4],
      z1 = solids[i + 5];
    // Most solids have both ends of the ray on the same side.
    if (x <= x0 ? ex <= x0 : x >= x1 && ex >= x1) continue;
    if (z <= z0 ? ez <= z0 : z >= z1 && ez >= z1) continue;
    if (y <= y0 ? ey <= y0 : y >= y1 && ey >= y1) continue;
    // Points inside a solid belong to it: do not let it shade itself.
    if (x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1) continue;
    const ax = (x0 - x) / dx,
      bx = (x1 - x) / dx,
      ay = (y0 - y) / dy,
      by = (y1 - y) / dy,
      az = (z0 - z) / dz,
      bz = (z1 - z) / dz;
    const near = Math.max(Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz), 0);
    const far = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz), 1);
    if (near < far) return true;
  }
  return false;
}

// Fixed directions for ambient occlusion, bent towards the surface normal.
const OPEN = [
  [0.02, 1, 0.03],
  [0.86, 0.35, 0.36],
  [-0.83, 0.33, 0.42],
  [0.31, 0.38, -0.87],
  [-0.03, 0.29, 0.95],
] as const;
const JITTER = [
  [0.7, 0.2, -0.6],
  [-0.8, -0.1, 0.4],
  [0.1, 0.6, 0.9],
  [-0.2, -0.7, -0.8],
] as const;

/** Lamp light with ray traced shadows plus occluded sky light, per vertex. */
export function lampLight(blockers: readonly Blocker[], soft: boolean): BakeLight {
  const samples = soft ? JITTER.length : 1;
  const solids = Float64Array.from(blockers.flat());
  const vertex = (position: Float32Array, normal: Float32Array, i: number, out: Float32Array) => {
    const nx = normal[i],
      ny = normal[i + 1],
      nz = normal[i + 2];
    const x = position[i] + nx * 0.03,
      y = position[i + 1] + ny * 0.03,
      z = position[i + 2] + nz * 0.03;
    let open = 0;
    for (const [ox, oy, oz] of OPEN) {
      const dx = (ox + nx * 1.1) * 0.9 + 1e-5,
        dy = (oy * 0.5 + ny * 1.1) * 0.9 + 1e-5,
        dz = (oz + nz * 1.1) * 0.9 + 1e-5;
      if (y + dy > 0 && z + dz > BACK_WALL && !blocked(solids, x, y, z, dx, dy, dz)) open += 0.2;
    }
    const sky = ny * 0.5 + 0.5;
    const ambient = 0.25 + 0.75 * open;
    let r = (GROUND[0] + (SKY[0] - GROUND[0]) * sky) * ambient,
      g = (GROUND[1] + (SKY[1] - GROUND[1]) * sky) * ambient,
      b = (GROUND[2] + (SKY[2] - GROUND[2]) * sky) * ambient;
    for (const lamp of LAMPS) {
      const lx = lamp.at[0] - x,
        ly = lamp.at[1] - y,
        lz = lamp.at[2] - z;
      const distance = Math.sqrt(lx * lx + ly * ly + lz * lz);
      const facing = (lx * nx + ly * ny + lz * nz) / distance;
      const strength = Math.max(0, facing * 0.85 + 0.15) / (1 + (distance / lamp.reach) ** 2);
      if (strength < 0.012) continue;
      let lit = 0;
      for (let sample = 0; sample < samples; sample++) {
        const [jx, jy, jz] = JITTER[sample];
        const size = soft ? lamp.size : 0;
        if (!blocked(solids, x, y, z, lx + jx * size + 1e-5, ly + jy * size, lz + jz * size)) lit++;
      }
      const amount = (strength * lit) / samples;
      r += lamp.color[0] * amount;
      g += lamp.color[1] * amount;
      b += lamp.color[2] * amount;
    }
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
  };
  return (position, normal, from, to, out) => {
    for (let i = from; i < to; i += 3) vertex(position, normal, i, out);
  };
}
