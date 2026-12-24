import { type BufferGeometry, Color, Vector3 } from 'three';
import { PropKit } from './prop-kit';

// The town at the end of the world. No light reaches that far, so it brings its own: gold on the
// side of the sun, blue in the shade, and more air in front of whatever stands further off.

type Hues = { wall: string; glass: string; trim: string };
const PLASTER: Hues[] = [
  { wall: '#edc285', glass: '#2f7ba3', trim: '#ffeec8' },
  { wall: '#d0694a', glass: '#2a668c', trim: '#f9d3a4' },
  { wall: '#ece4cf', glass: '#2a86ad', trim: '#ffffff' },
  { wall: '#6fbab4', glass: '#1f6688', trim: '#eefbe9' },
  { wall: '#f0954f', glass: '#34729a', trim: '#ffe2ae' },
];
const flat = { made: 'plain' as const };

/** Rows of windows between piers, on all four sides. */
function storeys(k: PropKit, y: number, w: number, h: number, d: number, hue: Hues, piers: number) {
  k.box(0, y + h / 2, 0, w, h, d, { color: hue.wall, ...flat });
  const floors = Math.max(2, Math.round(h / 3.1)),
    floor = h / floors;
  for (let f = 0; f < floors; f++) {
    k.box(0, y + (f + 0.52) * floor, 0, w * 0.9, floor * 0.56, d + 0.24, {
      color: hue.glass,
      ...flat,
    });
    k.box(0, y + (f + 0.52) * floor, 0, w + 0.24, floor * 0.56, d * 0.9, {
      color: hue.glass,
      ...flat,
    });
  }
  for (let i = 0; i <= piers; i++) {
    const t = i / piers - 0.5;
    k.box(t * w * 0.94, y + h / 2, 0, w * 0.055, h, d + 0.5, { color: hue.wall, ...flat });
    k.box(0, y + h / 2, t * d * 0.94, w + 0.5, h, d * 0.055, { color: hue.wall, ...flat });
  }
  k.box(0, y + h, 0, w + 0.7, 0.5, d + 0.7, { color: hue.trim, ...flat });
}

/** Three blocks that step back, with a needle on top. */
function stepped(k: PropKit, w: number, h: number, hue: Hues) {
  storeys(k, 0, w, h * 0.5, w * 0.86, hue, 6);
  storeys(k, h * 0.5, w * 0.72, h * 0.3, w * 0.62, hue, 5);
  storeys(k, h * 0.8, w * 0.46, h * 0.16, w * 0.4, hue, 4);
  k.tube(0, h * 1.01, 0, w * 0.04, w * 0.22, h * 0.1, { color: hue.trim, sides: 8, ...flat });
  k.tube(0, h * 1.14, 0, 0.08, 0.26, h * 0.18, { color: hue.trim, sides: 8, ...flat });
}
/** A round tower under a dome. */
function round(k: PropKit, w: number, h: number, hue: Hues) {
  const r = w * 0.46,
    floors = Math.round(h / 3.4);
  k.tube(0, h / 2, 0, r * 0.94, r * 0.94, h, { color: hue.glass, sides: 20, ...flat });
  for (let f = 0; f <= floors; f++)
    k.tube(0, (f * h) / floors, 0, r, r, 1.5, {
      color: f === floors ? hue.trim : hue.wall,
      sides: 20,
      ...flat,
    });
  for (let i = 0; i < 4; i++) {
    const [a, b] = [(i / 4) * 1.5, ((i + 1) / 4) * 1.5];
    k.tube(
      0,
      h + 0.7 + Math.sin((a + b) / 2) * r * 0.7,
      0,
      Math.cos(b) * r,
      Math.cos(a) * r,
      r * 0.7 * (Math.sin(b) - Math.sin(a)) + 0.05,
      {
        color: '#c9583c',
        sides: 20,
        ...flat,
      },
    );
  }
  k.tube(0, h + r * 0.7 + 2, 0, 0.1, 0.2, 4, { color: hue.trim, sides: 6, ...flat });
}
/** A slab with a slanted top. */
function wedge(k: PropKit, w: number, h: number, hue: Hues) {
  storeys(k, 0, w, h * 0.84, w * 0.7, hue, 7);
  k.prism(
    [
      [-w / 2, h * 0.84],
      [w / 2, h * 0.84],
      [w / 2, h * 0.9],
      [-w / 2, h * 1.06],
    ],
    -w * 0.35,
    w * 0.35,
    { color: hue.trim, ...flat },
  );
}
/** A brick warehouse with its water butt. */
function warehouse(k: PropKit, w: number, h: number, hue: Hues) {
  storeys(k, 0, w * 1.5, h, w * 0.9, hue, 8);
  const x = w * 0.36;
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    k.box(x + a * 0.9, h + 1.2, b * 0.9, 0.2, 2.4, 0.2, { color: '#6d6470', ...flat });
  k.tube(x, h + 3.6, 0, 1.5, 1.5, 2.8, { color: '#b57a52', sides: 14, ...flat });
  k.tube(x, h + 5.6, 0, 0, 1.8, 1.3, { color: '#7d5a58', sides: 14, ...flat });
}
/** Two towers joined high up. */
function twins(k: PropKit, w: number, h: number, hue: Hues) {
  for (const s of [-1, 1])
    k.group(s * w * 0.62, 0, 0, 0, () => {
      storeys(k, 0, w * 0.6, h * (s < 0 ? 1 : 0.9), w * 0.6, hue, 4);
      k.tube(0, h * (s < 0 ? 1 : 0.9) + 1.8, 0, 0, w * 0.3, 3.6, {
        color: '#4f8f92',
        sides: 4,
        ry: 0.785,
        ...flat,
      });
    });
  k.box(0, h * 0.62, 0, w * 0.8, 2.2, w * 0.3, { color: hue.trim, ...flat });
}
const TOWERS = [stepped, warehouse, wedge, round, twins, warehouse, stepped];

/** A great wheel: the landmark of the fairground south of the town. */
export function greatWheel(k: PropKit, r: number) {
  const steel = { color: '#fff3dc', ...flat },
    // Whatever stands against bright clouds has to be darker than they are.
    spoke = { color: '#1d4d80', ...flat },
    red = { color: '#cf2f1f', ...flat },
    gold = { color: '#f2a513', ...flat },
    hub = r + 4.6;
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      k.beam([e * r * 0.58, 0, s * 3], [0, hub, s * 1.9], 1.5, red);
      k.box(e * r * 0.58, 0.7, s * 3, 3.4, 1.4, 2.6, { color: '#8a94a8', ...flat });
    }
    k.beam([-r * 0.3, hub * 0.48, s * 2.45], [r * 0.3, hub * 0.48, s * 2.45], 0.9, red);
    // Its rims are painted in turns of cream and red, like everything at a fair.
    const turns = 32;
    for (let i = 0; i < turns; i++) {
      const at = (n: number, out: number): [number, number, number] => {
        const a = (n / turns) * Math.PI * 2;
        return [Math.cos(a) * out, hub + Math.sin(a) * out, s * 1.35];
      };
      k.beam(at(i, r), at(i + 1.04, r), 1.15, i % 4 < 2 ? red : gold);
      // Lamps all along it, and a dark inner edge that gives the rim its thickness.
      const [x, y, z] = at(i + 0.5, r);
      k.ball(x, y, z + s * 0.75, 0.42, { color: '#fff6da', detail: 1, ...flat });
      k.beam(at(i, r - 0.82), at(i + 1.04, r - 0.82), 0.5, { color: '#7c2030', ...flat });
      if (i % 2) continue;
      k.beam(at(i, r * 0.6), at(i + 2.05, r * 0.6), 0.62, spoke);
    }
  }
  k.tube(0, hub, 0, 2.3, 2.3, 4, { color: '#ffc53d', rx: Math.PI / 2, sides: 18, ...flat });
  k.tube(0, hub, 0, 1.2, 1.2, 4.7, { color: '#e5432f', rx: Math.PI / 2, sides: 14, ...flat });
  const cabins = 12;
  for (let i = 0; i < cabins; i++) {
    const a = ((i + 0.25) / cabins) * Math.PI * 2,
      at: [number, number] = [Math.cos(a) * r, hub + Math.sin(a) * r];
    for (const s of [-1.35, 1.35]) k.beam([0, hub, s], [at[0], at[1], s], 0.42, spoke);
    k.box(at[0], at[1], 0, 0.4, 0.4, 3.2, spoke);
    // A tub with a waist, glass all round, and a striped hat.
    const color = ['#e5432f', '#ffc53d', '#2fb4c6', '#6cbf4b'][i % 4];
    k.tube(at[0], at[1] - 3.1, 0, 1.75, 1.35, 1.5, { color, sides: 14, ...flat });
    k.tube(at[0], at[1] - 2.3, 0, 1.9, 1.9, 0.3, { color: '#fff3dc', sides: 14, ...flat });
    k.tube(at[0], at[1] - 1.55, 0, 1.45, 1.45, 1.3, { color: '#4b7690', sides: 14, ...flat });
    k.tube(at[0], at[1] - 0.45, 0, 0.25, 2.2, 1, { color, sides: 14, ...flat });
  }
}

const SUN = new Vector3(-0.74, 0.44, 0.5).normalize();
const n = new Vector3(),
  hue = new Color(),
  lit = new Color(),
  shade = new Color();
/** Paints light and air into the corners of what a kit has built, which is then drawn as it is. */
export function daylight(
  geometry: BufferGeometry,
  { haze, from, to, middle }: { haze: string; from: number; to: number; middle: [number, number] },
) {
  const { position: p, normal, color } = geometry.attributes;
  const air = new Color(haze),
    warm = new Color('#ffd79a'),
    cool = new Color('#94b2ec');
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(normal, i);
    hue.fromBufferAttribute(color, i);
    const sun = Math.max(0, n.dot(SUN)),
      up = Math.max(0, n.y);
    lit.copy(hue).multiply(warm).multiplyScalar(1.3);
    shade.copy(hue).multiply(cool).multiplyScalar(0.86);
    hue.lerpColors(shade, lit, Math.min(1, sun * 1.5 + up * 0.35));
    // Air lies thickest over the ground.
    const far = Math.hypot(p.getX(i) - middle[0], p.getZ(i) - middle[1]);
    const veil = 0.01 + 0.17 * Math.min(1, Math.max(0, (far - from) / (to - from)));
    hue.lerp(air, Math.min(0.88, veil + 0.2 * Math.exp(-Math.max(0, p.getY(i)) / 9)));
    color.setXYZ(i, hue.r, hue.g, hue.b);
  }
  return geometry;
}

/** The whole circle of the town: one row of roofs, one of towers, a third that is almost sky. */
export function town(cx: number, cz: number, low: number) {
  const k = new PropKit(61);
  const ring = (
    count: number,
    near: number,
    deep: number,
    tall: (a: number) => number,
    size: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + k.random() * 0.6) / count) * Math.PI * 2,
        out = near + k.random() * deep,
        h = tall(a) * (0.72 + k.random() * 0.5);
      if (h < 5) continue;
      k.group(
        cx + Math.sin(a) * out,
        low,
        cz - Math.cos(a) * out,
        -a + (k.random() - 0.5) * 0.7,
        () =>
          TOWERS[Math.floor(k.random() * TOWERS.length)](
            k,
            size * (0.8 + k.random() * 0.5),
            h,
            PLASTER[i % PLASTER.length],
          ),
      );
    }
  };
  // Downtown lies north and in the south-west; between them the roofs stay low.
  const centre = (a: number) =>
    Math.max(0, Math.cos(a - 0.5)) ** 3 +
    0.8 * Math.max(0, Math.cos(a - 3.75)) ** 5 +
    0.5 * Math.max(0, Math.cos(a - 5.4)) ** 9;
  ring(30, 78, 10, (a) => 6 + centre(a) * 8, 8);
  ring(34, 98, 16, (a) => 8 + centre(a) * 24, 9);
  ring(30, 128, 20, (a) => 8 + centre(a) * 38, 11);
  return k;
}
