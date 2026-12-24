import type { CanvasTexture } from 'three';
import type { ArenaKind } from '../sim/data';
import { gateSpan } from './floor-paint';
import type { Ground } from './Foliage';
import { Painter } from './paint-kit';

/** Metres of land around the arena that are painted in detail. */
export const APRON = 24;
/** Side of the whole square of land. */
export const LAND = 260;

function scatterGrass(p: Painter, count: number, colors: string[], w: number, d: number) {
  for (let i = 0; i < count; i++) {
    const x = p.left + p.rng.next() * p.width,
      z = p.top + p.rng.next() * p.depth;
    if (x > 0 && x < w && z > 0 && z < d) continue;
    const s = p.between(0.12, 0.34);
    p.line(
      [
        [x - s * 0.5, z - s],
        [x, z],
        [x + s * 0.5, z - s],
      ],
      p.pick(colors),
      0.07,
      0.5,
    );
  }
}

/** A rutted track leading away from a gate. */
function lane(p: Painter, w: number, d: number, tones: [string, string, string], half: number) {
  const [from, to] = gateSpan(d);
  const middle = (from + to) / 2;
  const { ctx } = p;
  for (const side of [0, 1]) {
    ctx.save();
    if (side) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    // Wide at the gate, then one cart's width, bending away.
    const shape = (grow: number) => {
      ctx.beginPath();
      ctx.moveTo(0.5, from - grow);
      ctx.bezierCurveTo(-5, from - grow, -6, middle - half - grow, -13, middle - half - 1 - grow);
      ctx.lineTo(-APRON, middle - half - 3 - grow);
      ctx.lineTo(-APRON, middle + half - 3 + grow);
      ctx.lineTo(-13, middle + half - 1 + grow);
      ctx.bezierCurveTo(-6, middle + half + grow, -5, to + grow, 0.5, to + grow);
      ctx.closePath();
    };
    shape(0.7);
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = tones[2];
    ctx.fill();
    shape(0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = tones[0];
    ctx.fill();
    ctx.clip();
    for (let i = 0; i < 60; i++)
      p.stain(
        -p.rng.next() * APRON,
        middle + p.between(-7, 6),
        p.between(0.8, 3),
        p.between(0.4, 1.1),
        p.pick(['255,240,205', '60,40,24']),
        0.16,
      );
    p.tracks([1, middle, -7, middle, -12, middle - 1, -APRON, middle - 3], tones[1], 0.4);
    p.tracks(
      [1, middle + 2.6, -8, middle + 2, -9, middle - 1, -APRON, middle - 3.4],
      tones[1],
      0.3,
    );
    p.tracks(
      [1, middle - 3, -6, middle - 2, -12, middle - 1, -APRON, middle - 2.7],
      tones[1],
      0.26,
    );
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/** Low swells in the meadow: bright where they face the sun, cool and deep behind their backs. */
function swells(p: Painter, barn: boolean) {
  // Across the sunlight, which comes from -x and +z.
  const turn = 0.9,
    [sx, sz] = [-0.78, 0.62];
  for (let row = 0; row < 9; row++)
    for (let i = 0; i < 11; i++) {
      const x = p.left + ((i + p.between(0.1, 0.9)) / 11) * p.width,
        z = p.top + ((row + p.between(0.1, 0.9)) / 9) * p.depth,
        r = p.between(2.2, 4.6);
      const lean = turn + p.between(-0.3, 0.3);
      p.stain(
        x - sx * r * 0.62,
        z - sz * r * 0.62,
        r * 1.25,
        r * 0.5,
        barn ? '24,84,62' : '66,92,52',
        0.5,
        lean,
      );
      p.stain(
        x - sx * r * 0.44,
        z - sz * r * 0.44,
        r,
        r * 0.22,
        barn ? '18,70,56' : '52,78,48',
        0.42,
        lean,
      );
      p.stain(
        x + sx * r * 0.2,
        z + sz * r * 0.2,
        r * 1.15,
        r * 0.62,
        barn ? '190,222,96' : '204,206,112',
        0.5,
        lean,
      );
      p.stain(x + sx * r * 0.02, z + sz * r * 0.02, r * 0.85, r * 0.2, '236,240,150', 0.3, lean);
    }
}

/**
 * Goes over what is painted so far with tufts of grass. Every tuft takes the tone it finds under it,
 * dark at the foot and bright at the tips, so that soft stains become swathes with ragged edges.
 */
function brushGrass(p: Painter, count: number, w: number, d: number) {
  const { ctx, canvas, scale } = p,
    { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const tufts = Array.from({ length: count }, () => ({
    x: p.left + p.rng.next() * p.width,
    z: p.top + p.rng.next() * p.depth,
  })).filter(({ x, z }) => x < 0.5 || x > w - 0.5 || z < 0.5 || z > d - 0.5);
  // The nearer ones stand before those behind them.
  tufts.sort((a, b) => a.x + a.z - b.x - b.z);
  for (const { x, z } of tufts) {
    const at =
      (Math.floor((z - p.top) * scale) * canvas.width + Math.floor((x - p.left) * scale)) * 4;
    const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
    const tone = (much: number, warm: number) =>
      `rgb(${[r * much + warm, g * much + warm * 0.9, b * much - warm * 0.3].map((v) => Math.round(Math.min(255, Math.max(0, v)))).join(',')})`;
    const long = p.between(0.34, 0.72),
      blades = 4 + Math.floor(p.rng.next() * 3);
    for (let i = 0; i < blades; i++) {
      const t = i / (blades - 1) - 0.5,
        // Up on the picture is away from the camera, towards -x and -z.
        turn = -Math.PI * 0.75 + t * 1.5 + p.between(-0.12, 0.12),
        reach = long * (1 - Math.abs(t) * 0.7) * p.between(0.8, 1.15);
      const [fx, fz] = [x + t * 0.2, z - t * 0.2],
        [dx, dz] = [Math.cos(turn), Math.sin(turn)];
      const blade = ctx.createLinearGradient(fx, fz, fx + dx * reach, fz + dz * reach);
      blade.addColorStop(0, tone(0.74, -4));
      blade.addColorStop(0.45, tone(0.98, 0));
      blade.addColorStop(1, tone(i % 2 ? 1.13 : 1.22, 9));
      ctx.fillStyle = blade;
      ctx.beginPath();
      ctx.moveTo(fx - dz * 0.05, fz + dx * 0.05);
      ctx.lineTo(fx + dx * reach, fz + dz * reach);
      ctx.lineTo(fx + dz * 0.05, fz - dx * 0.05);
      ctx.fill();
    }
  }
}

/** Flowers never stand alone: they run through the meadow in drifts, thick along the middle. */
function drifts(p: Painter, count: number, hues: string[][]) {
  for (let i = 0; i < count; i++) {
    const [x, z] = [p.left + p.rng.next() * p.width, p.top + p.rng.next() * p.depth],
      [long, deep, turn] = [p.between(2.2, 6), p.between(0.7, 1.6), p.between(0, 3.14)],
      [c, s] = [Math.cos(turn), Math.sin(turn)],
      tones = hues[i % hues.length];
    // The grass is taller there, and darker at its foot.
    p.stain(x, z, long * 0.9, deep * 1.1, '46,98,48', 0.3, turn);
    for (let n = 0; n < long * deep * 26; n++) {
      const spread = () => (p.rng.next() + p.rng.next() + p.rng.next()) / 1.5 - 1,
        [u, v] = [spread() * long, spread() * deep + Math.sin((n % 9) * 0.4) * 0.2],
        [fx, fz] = [x + u * c - v * s, z + u * s + v * c],
        r = p.between(0.055, 0.12);
      p.blob(fx + 0.05, fz + 0.06, r, r * 0.8, 0.2, 7, 2);
      p.ctx.fillStyle = 'rgba(34,74,40,0.6)';
      p.ctx.fill();
      p.blob(fx, fz, r, r * 0.8, 0.25, 7, 2);
      p.ctx.fillStyle = p.pick(tones);
      p.ctx.fill();
    }
  }
}

/** The land right beside the arena: roads, trodden edges and the arena's own shade. */
function nearGround(kind: ArenaKind, w: number, d: number, scale: number) {
  const p = new Painter(w + APRON * 2, d + APRON * 2, scale, 331, -APRON, -APRON);
  const barn = kind === 'barn';
  p.fill(barn ? '#79b153' : '#86a850');
  for (let i = 0; i < 240; i++)
    p.stain(
      p.left + p.rng.next() * p.width,
      p.top + p.rng.next() * p.depth,
      p.between(2, 8),
      p.between(1.4, 5),
      p.pick(
        barn
          ? ['64,120,58', '164,200,92', '92,150,66', '188,205,110']
          : ['196,172,104', '92,138,62', '178,176,92', '110,150,66'],
      ),
      0.17,
      p.between(0, 3),
    );
  swells(p, barn);
  // Taller grass stands in clumps with an edge to them, darker at the foot.
  for (let i = 0; i < 420; i++) {
    const [x, z] = [p.left + p.rng.next() * p.width, p.top + p.rng.next() * p.depth],
      n = 3 + Math.floor(p.rng.next() * 6);
    for (let j = 0; j < n; j++) {
      const [cx, cz] = [x + p.between(-1.1, 1.1), z + p.between(-0.7, 0.7)],
        r = p.between(0.2, 0.5);
      p.stain(cx + 0.1, cz + 0.12, r * 1.4, r, barn ? '38,86,44' : '58,92,40', 0.5);
      p.stain(cx, cz, r, r * 0.8, barn ? '150,196,84' : '168,186,92', 0.42);
    }
  }
  brushGrass(p, 15000, w, d);
  drifts(
    p,
    barn ? 46 : 26,
    barn
      ? [
          ['#fff6d8', '#fffdf2', '#ffe48a'],
          ['#ffcf3a', '#ffe06a', '#f7b522'],
          ['#e8553f', '#f47a56', '#d83a32'],
          ['#fff6d8', '#fffdf2', '#c9b2ee'],
        ]
      : [
          ['#ffcf3a', '#ffe06a', '#f7b522'],
          ['#fff6d8', '#fffdf2', '#ffe48a'],
        ],
  );
  // Bare earth where the grass gives up.
  const bare = barn ? '178,142,96' : '204,158,98';
  for (let i = 0; i < 190; i++) {
    const t = p.rng.next();
    const around = p.between(-0.6, barn ? 2 : 4.4);
    const along = i % 2 ? w : d;
    const u = t * (along + 4) - 2;
    const [x, z] =
      i % 4 === 0
        ? [-around, u]
        : i % 4 === 1
          ? [u, -around]
          : i % 4 === 2
            ? [w + around, u]
            : [u, d + around];
    p.stain(x, z, p.between(1, 3.2), p.between(0.7, 1.8), bare, barn ? 0.4 : 0.5, p.between(0, 3));
  }
  if (barn) {
    lane(p, w, d, ['#c2a273', '#7a5a38', '#8f9a55'], 2.6);
    // The farm road along the fence.
    p.ctx.lineCap = 'butt';
    p.line(
      [
        [p.left, d + 7.2],
        [w / 2, d + 6.5],
        [w + APRON, d + 7.4],
      ],
      '#97a556',
      4.3,
      0.55,
    );
    p.line(
      [
        [p.left, d + 7.2],
        [w / 2, d + 6.5],
        [w + APRON, d + 7.4],
      ],
      '#c6a87a',
      3.4,
    );
    for (const s of [-0.85, 0.85])
      p.line(
        [
          [p.left, d + 7.2 + s],
          [w / 2, d + 6.5 + s],
          [w + APRON, d + 7.4 + s],
        ],
        '#8d6b45',
        0.42,
        0.4,
      );
    p.ctx.lineCap = 'round';
    p.wear(p.left, d + 5, p.width, 4, '#e2c999', 380, 0.4);
  } else {
    lane(p, w, d, ['#6b757c', '#39424a', '#c49a62'], 3.2);
    // A site road and a gravel hardstanding behind the wall.
    for (let i = 0; i < 70; i++)
      p.stain(
        p.left + (i / 69) * p.width,
        -6 + p.between(-1.6, 1.6),
        p.between(4, 7),
        p.between(4.4, 6.6),
        '202,154,94',
        0.62,
      );
    for (let i = 0; i < 90; i++)
      p.stain(
        p.left + p.rng.next() * p.width,
        -p.rng.next() * 12,
        p.between(1, 4),
        p.between(0.5, 1.6),
        p.pick(['142,98,54', '234,196,136']),
        0.26,
      );
    p.rect(p.left, d + 3.2, p.width, 5.8, '#c49a62', 0.8);
    p.rect(p.left, d + 3.8, p.width, 4.6, '#66717a');
    p.line(
      [
        [p.left, d + 6.1],
        [w + APRON, d + 6.1],
      ],
      '#e9e3cd',
      0.2,
      0.7,
      [2.4, 2.4],
    );
    p.wear(p.left, d + 3.8, p.width, 4.6, '#7d868b', 420, 0.5);
    p.tracks([w * 0.3, -1, w * 0.3, -9, w * 0.45, -9, w + 20, -8], '#6b4726', 0.42);
    p.tracks([w * 0.62, -1, w * 0.6, -8, w * 0.4, -7, -20, -8], '#6b4726', 0.36);
  }
  scatterGrass(
    p,
    2600,
    barn ? ['#4d8f45', '#a4cb62', '#5d9c4a'] : ['#5f8f40', '#b4c062', '#6d9445'],
    w,
    d,
  );
  if (barn)
    for (let i = 0; i < 520; i++) {
      const x = p.left + p.rng.next() * p.width,
        z = p.top + p.rng.next() * p.depth;
      if (z > d + 4 && z < d + 9.5) continue;
      p.rect(x, z, 0.16, 0.16, p.pick(['#fff7dc', '#f7d766', '#f2b8c6']), 0.85);
    }
  // Shade cast on the grass by the raised floor.
  p.foot(w / 2, d / 2, w + 1, d + 1, 3, 0.72, '18,44,36');
  p.foot(w / 2, d / 2, w + 0.6, d + 0.6, 0.9, 0.7, '14,30,28');
  return p;
}

/** Everything further out, kept quiet: large, pale, nearly flat shapes. */
function farGround(kind: ArenaKind, w: number, d: number) {
  const p = new Painter(LAND, LAND, 2048 / LAND, 4021);
  const { ctx } = p;
  const barn = kind === 'barn';
  p.fill(barn ? '#79b153' : '#86a850');
  const cells = barn ? 11 : 9;
  const cell = LAND / cells;
  const tones = barn
    ? ['#7fb45a', '#8bb95d', '#a4b663', '#73aa55', '#b2a966', '#83b45b']
    : ['#93ad56', '#84a64e', '#b3a961', '#7ea04c', '#a3ae58'];
  for (let row = 0; row < cells; row++)
    for (let column = 0; column < cells; column++) {
      const tone = p.pick(tones),
        across = p.rng.next() > 0.5;
      const x = column * cell + 1.1,
        z = row * cell + 1.1,
        s = cell - 2.2;
      // Round the arena lies open meadow. The first fields begin where it can no longer be seen whole.
      if (Math.hypot(x + s / 2 - LAND / 2, z + s / 2 - LAND / 2) < 62) continue;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, z, s, s, 2.4);
      ctx.clip();
      p.rect(x, z, s, s, tone);
      const step = barn ? 1.7 : 5.5;
      for (let i = 0; i < s; i += step)
        if (across) p.rect(x, z + i, s, step * 0.45, '#2f5a35', barn ? 0.07 : 0.035);
        else p.rect(x + i, z, step * 0.45, s, '#2f5a35', barn ? 0.07 : 0.035);
      ctx.restore();
    }
  // Weather has been over them all: patches that dried out, patches that stayed wet.
  for (let i = 0; i < 520; i++)
    p.stain(
      p.rng.next() * LAND,
      p.rng.next() * LAND,
      p.between(1.5, 7),
      p.between(1, 4),
      p.pick(['70,112,52', '178,196,104', '120,146,70', '196,186,116']),
      0.2,
      p.between(0, 3),
    );
  for (let i = 0; i < 2600; i++) {
    const [x, z, r] = [p.rng.next() * LAND, p.rng.next() * LAND, p.between(0.25, 0.75)];
    p.stain(x + r * 0.4, z + r * 0.45, r * 1.5, r, '44,78,42', 0.42);
    p.stain(x, z, r, r * 0.8, barn ? '146,186,88' : '160,176,92', 0.45);
  }
  // Hedges grew along some of the borders, thick here and gone there.
  for (let i = 1; i < cells; i++)
    for (const along of [true, false])
      for (let u = 0; u < LAND; u += 1.1) {
        if (Math.sin(u * 0.13 + i * 2.7) + Math.sin(u * 0.047 + i) < 0.35) continue;
        const [a, b] = [u + p.between(-0.4, 0.4), i * cell + p.between(-0.5, 0.5)],
          [x, z] = along ? [a, b] : [b, a],
          r = p.between(0.6, 1.15);
        p.stain(x + 0.5, z + 0.6, r * 1.5, r * 1.2, '34,62,40', 0.5);
        p.stain(x, z, r, r * 0.9, '66,112,54', 0.8);
        p.stain(x - r * 0.25, z - r * 0.3, r * 0.5, r * 0.4, '142,180,84', 0.6);
      }
  // Both lanes go on to somewhere: they do not end where the painting of the near ground does.
  for (const side of [0, 1]) {
    ctx.save();
    ctx.translate(LAND / 2 + (side ? w / 2 : -w / 2), LAND / 2 - d / 2);
    if (side) ctx.scale(-1, 1);
    const [from, to] = gateSpan(d),
      z = (from + to) / 2;
    const path: [number, number][] = [
      [-10, z - 0.7],
      [-13, z - 1],
      [-24, z - 3],
      [-38, z - 5.4],
      [-56, z - 5.6],
      [-78, z - 1],
      [-104, z + 6],
      [-140, z + 9],
    ];
    p.line(path, barn ? '#97a556' : '#c49a62', barn ? 6.2 : 7.6, 0.6);
    p.line(path, barn ? '#c2a273' : '#6b757c', barn ? 5 : 6.2);
    if (barn)
      for (const s of [-0.9, 0.9])
        p.line(
          path.map(([x, y]) => [x, y + s]),
          '#7a5a38',
          0.5,
          0.4,
        );
    else p.line(path, '#e9e3cd', 0.24, 0.6, [2.4, 2.4]);
    ctx.restore();
  }
  return p;
}

const painted = new Map<string, Painted>();
interface Painted extends Ground {
  texture: CanvasTexture;
}
function once(key: string, paint: () => Painter) {
  let land = painted.get(key);
  if (land) return land;
  const p = paint(),
    { canvas, ctx, scale, left, top } = p;
  const texture = p.texture();
  let pixels: Uint8ClampedArray | null = null;
  land = {
    texture,
    at(x, z) {
      const [u, v] = [Math.floor((x - left) * scale), Math.floor((z - top) * scale)];
      if (u < 0 || v < 0 || u >= canvas.width || v >= canvas.height) return null;
      pixels ??= ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const i = (v * canvas.width + u) * 4;
      return [pixels[i], pixels[i + 1], pixels[i + 2]];
    },
  };
  painted.set(key, land);
  return land;
}
export function groundTextures(kind: ArenaKind, w: number, d: number, fine: boolean) {
  return {
    near: once(`near${kind}${fine}`, () => nearGround(kind, w, d, fine ? 21 : 11)),
    far: once(`far${kind}`, () => farGround(kind, w, d)),
  };
}
