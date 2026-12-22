import { BufferAttribute, BufferGeometry, DoubleSide, SphereGeometry, Vector3 } from 'three';
import { mix } from './take';
import { type Look, type Model, painted, type Vec } from './model';
import type { Still } from './props';

/**
 * The foreman: whoever runs this farm. A big cap, a thick braid, work gloves the size of buckets,
 * in the same moulded plastic as the vehicles. Three moods share one body.
 */
const C = {
  skin: '#d9935f',
  blush: '#d8583e',
  hair: '#8a3b1c',
  hairLight: '#a94c24',
  brow: '#6f2d15',
  cap: '#ffb81f',
  capDark: '#e88f10',
  shirt: '#d8392b',
  denim: '#2f5fae',
  denimDark: '#234a8c',
  denimLight: '#4a80d2',
  glove: '#ffb54a',
  gloveCuff: '#b8561f',
  brass: '#f0b93c',
  cream: '#fff4da',
  navy: '#1c2848',
  teal: '#2fa6ad',
  mouth: '#6d1a1c',
  tongue: '#e8605a',
};
type Point = [number, number];

/** A sheet of `columns` by `rows` cells bent to `at(u, v)`, u and v from 0 to 1. */
function sheet(columns: number, rows: number, at: (u: number, v: number) => Vec) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      position.push(...at(i / columns, j / rows));
      uv.push(i / columns, j / rows);
      if (i < columns && j < rows) {
        const a = j * (columns + 1) + i;
        index.push(a, a + 1, a + columns + 2, a, a + columns + 2, a + columns + 1);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// ---- Head. Its middle is the origin, the face looks toward +z. ----
const TALL = 1.0;
/** Half width and half depth of the head at height y: full cheeks, a rounder brow. */
const wide = (y: number) => 0.96 + 0.1 * Math.exp(-(((y + 0.38) / 0.42) ** 2));
const deep = (y: number) => 0.92 + 0.05 * Math.exp(-(((y + 0.42) / 0.4) ** 2));
/** Surface of the face in front of (x, y). */
function face(x: number, y: number, lift = 0): Vec {
  const rest = 1 - (x / wide(y)) ** 2 - (y / TALL) ** 2;
  return [x, y, deep(y) * Math.sqrt(Math.max(0, rest)) + lift];
}

interface Mood {
  /** Middle of each eyebrow and its tilt: positive lifts the inner end. */
  brow: [number, number];
  eyes: 'open' | 'happy' | 'wide';
  gaze: Point;
  mouth(m: Model): void;
  /** Turn of the head: nod, turn, tilt. */
  head: Vec;
}

function curve(points: Point[], n = 40, lift = 0.0): Vec[] {
  // Catmull-Rom through the points, laid on the face.
  const out: Vec[] = [];
  const get = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  for (let k = 0; k <= n; k++) {
    const s = (k / n) * (points.length - 1),
      i = Math.min(points.length - 2, Math.floor(s)),
      t = s - i;
    const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const f = (q: 0 | 1) =>
      0.5 *
      (2 * b[q] +
        (c[q] - a[q]) * t +
        (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
        (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3);
    out.push(face(f(0), f(1), lift));
  }
  return out;
}

/** An open mouth between two curves, with teeth and a tongue. */
function openMouth(m: Model, upper: Point[], lower: Point[], teeth = 0.1) {
  const top = curve(upper),
    low = curve(lower);
  const between = (u: number, v: number, lift: number): Vec => {
    const i = Math.round(u * 40);
    const [a, b] = [top[i], low[i]];
    return face(mix(a[0], b[0], v), mix(a[1], b[1], v), lift);
  };
  m.add(
    sheet(40, 24, (u, v) => between(u, v, 0.006)),
    [0, 0, 0],
    C.mouth,
    { finish: 'gloss' },
  );
  const height = (u: number) => {
    const i = Math.round(u * 40);
    return Math.max(0.001, top[i][1] - low[i][1]);
  };
  m.add(
    sheet(40, 8, (u, v) =>
      between(u, v * Math.min(0.8, teeth / height(u)), 0.03 + 0.02 * Math.sin(v * Math.PI)),
    ),
    [0, 0, 0],
    '#fffdf6',
    { finish: 'gloss', glow: 0.25 },
  );
  m.add(
    sheet(30, 12, (u, v) => {
      const s = 0.24 + u * 0.52;
      const arch = 1 - (2 * u - 1) ** 2;
      return between(s, 1 - (1 - v) * 0.5 * arch, 0.012 + 0.05 * Math.sin(v * Math.PI) * arch);
    }),
    [0, 0, 0],
    C.tongue,
    { finish: 'gloss' },
  );
  // Soft lips.
  m.tube(curve(upper, 40, 0.004), 0.03, '#c07a4c', { finish: 'skin' });
  m.tube(curve(lower, 40, 0.004), 0.034, '#c07a4c', { finish: 'skin' });
}

function drawHead(m: Model, mood: Mood) {
  const skull = new SphereGeometry(1, 96, 64);
  const p = skull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) * TALL;
    p.setXYZ(i, p.getX(i) * wide(y), y, p.getZ(i) * deep(y));
  }
  skull.computeVertexNormals();
  m.add(skull, [0, 0, 0], C.skin, { finish: 'skin' });
  for (const side of [-1, 1]) {
    m.ball(0.23, [side * 1.0, -0.12, -0.02], C.skin, { finish: 'skin', scale: [0.55, 1, 0.8] });
    m.ball(0.13, [side * 1.075, -0.12, 0.05], '#bd6f43', { finish: 'skin', scale: [0.45, 1, 0.8] });
    // Blush, painted on.
    const soft = painted(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, `${C.blush}a8`);
      g.addColorStop(1, `${C.blush}00`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    const blush = m.add(
      sheet(16, 16, (u, v) => face(side * 0.56 + (u - 0.5) * 0.56, -0.3 + (v - 0.5) * 0.42, 0.006)),
      [0, 0, 0],
      '#ffffff',
      { map: soft, finish: 'skin' },
    );
    blush.material.transparent = true;
    blush.castShadow = false;
    for (const [x, y] of [
      [0.44, -0.22],
      [0.57, -0.17],
      [0.66, -0.27],
    ])
      m.ball(0.022, face(side * x, y, 0), '#b3663a', { finish: 'skin', scale: [1, 1, 0.4] });
    // Eyes: glossy beads with a glint, or two happy arcs.
    const [ex, ey] = [0.335, 0.06];
    if (mood.eyes === 'happy')
      m.tube(
        curve(
          [
            [side * ex - 0.16, ey - 0.06],
            [side * ex - 0.09, ey + 0.065],
            [side * ex + 0.09, ey + 0.065],
            [side * ex + 0.16, ey - 0.06],
          ],
          40,
          0.012,
        ),
        0.043,
        C.navy,
        { finish: 'gloss' },
      );
    else {
      const big = mood.eyes === 'wide' ? 1.18 : 1;
      const [gx, gy] = mood.gaze;
      const [x, y, z] = face(side * ex, ey);
      const turn: Vec = [-0.06, side * 0.34, 0];
      m.at([x, y, z - 0.055], turn, () => {
        m.ball(0.2 * big, [0, 0, 0], '#fffdf8', {
          finish: 'gloss',
          glow: 0.22,
          scale: [0.94, 1.2, 0.42],
        });
        m.at([gx, gy, 0], 0, () => {
          m.ball(0.135, [0, 0, 0.05], '#4a2413', { finish: 'gloss', scale: [0.94, 1.16, 0.34] });
          m.ball(0.09, [0, 0, 0.076], '#120b12', { finish: 'gloss', scale: [0.94, 1.14, 0.3] });
          m.ball(0.036, [-0.045, 0.06, 0.1], '#ffffff', {
            finish: 'gloss',
            glow: 1,
            scale: [1, 1.15, 0.4],
          });
          m.ball(0.017, [0.04, -0.055, 0.1], '#ffffff', {
            finish: 'gloss',
            glow: 0.8,
            scale: [1, 1, 0.4],
          });
        });
      });
      // Upper lid: a roll of skin that keeps the look friendly.
      m.tube(
        curve(
          [
            [side * ex - 0.19 * big, ey + 0.07],
            [side * ex - 0.11 * big, ey + 0.215 * big],
            [side * ex + 0.11 * big, ey + 0.215 * big],
            [side * ex + 0.19 * big, ey + 0.07],
          ],
          40,
          0.03,
        ),
        0.036,
        '#b26b41',
        { finish: 'skin' },
      );
    }
    // Bushy brows, thick in the middle of the face.
    const [lift, tilt] = mood.brow;
    const spots: Vec[] = [
      face(side * 0.13, lift + tilt, 0.05),
      face(side * 0.3, lift + 0.075 + tilt * 0.35, 0.07),
      face(side * 0.47, lift + 0.05 - tilt * 0.45, 0.06),
      face(side * 0.62, lift - 0.05 - tilt, 0.03),
    ];
    const brow = m.tube(spots, 0.078, C.brow, { finish: 'rubber' });
    // Tapered toward the temple.
    const bp = brow.geometry.attributes.position;
    const [a, b] = [spots[0], spots[3]];
    const long = b[0] - a[0];
    for (let i = 0; i < bp.count; i++) {
      const s = Math.min(1, Math.max(0, (bp.getX(i) - a[0]) / long));
      const mid = face(bp.getX(i), mix(a[1], b[1], s) + 0.3 * s * (1 - s), 0.05);
      const thin = 1 - 0.55 * s * s;
      bp.setY(i, mid[1] + (bp.getY(i) - mid[1]) * thin);
    }
    brow.geometry.computeVertexNormals();
    m.ball(0.079, spots[0], C.brow, { finish: 'rubber' });
    m.ball(0.036, spots[3], C.brow, { finish: 'rubber' });
  }
  const [nx, ny, nz] = face(0, -0.14);
  m.ball(0.2, [nx, ny, nz + 0.07], '#d77f4e', { finish: 'skin', scale: [1.12, 0.94, 0.95] });
  for (const side of [-1, 1])
    m.ball(0.1, [side * 0.15, ny - 0.05, nz + 0.05], '#d08250', { finish: 'skin' });
  mood.mouth(m);
}

/** Hair under the cap, and the braid over one shoulder. */
function drawHair(m: Model) {
  const lock = (at: Vec, r: number, scale: Vec, rot: Vec, light = false) =>
    m.ball(r, at, light ? C.hairLight : C.hair, { finish: 'rubber', scale, rot });
  for (const side of [-1, 1]) {
    lock([side * 0.86, 0.26, 0.2], 0.3, [0.62, 1.1, 0.9], [0, 0, side * 0.1]);
    lock([side * 0.93, 0.08, 0.16], 0.2, [0.55, 1.25, 0.7], [0, 0, side * -0.12], true);
    lock([side * 0.9, 0.05, -0.3], 0.42, [0.62, 1.2, 1], [0, 0, 0]);
    lock([side * 0.7, -0.35, -0.55], 0.45, [0.9, 1.1, 0.8], [0, 0, 0]);
  }
  lock([0, -0.2, -0.62], 0.8, [1.1, 1, 0.6], [0, 0, 0]);
  // A swept fringe below the brim.
  for (const [x, y, r, turn] of [
    [-0.62, 0.52, 0.2, 0.6],
    [-0.42, 0.6, 0.19, 0.75],
    [-0.2, 0.62, 0.17, 0.95],
  ])
    lock([x, y, face(x, y)[2] - 0.02], r, [1.35, 0.72, 0.55], [0, x * 0.7, turn], x < -0.5);
}
function drawBraid(m: Model) {
  // From behind the ear, over the shoulder and down the front.
  const way: Vec[] = [
    [0.84, 2.02, -0.16],
    [0.98, 1.74, 0.26],
    [0.96, 1.42, 0.7],
    [0.87, 1.1, 0.95],
    [0.8, 0.78, 1.04],
    [0.76, 0.48, 1.08],
  ];
  const n = 9;
  const at = (s: number) => {
    const f = s * (way.length - 1),
      i = Math.min(way.length - 2, Math.floor(f)),
      t = f - i;
    return new Vector3(...way[i]).lerp(new Vector3(...way[i + 1]), t);
  };
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1),
      r = 0.225 - s * 0.055;
    const spot = at(s);
    for (const side of [-1, 1])
      m.ball(
        r,
        [spot.x + side * r * 0.5, spot.y, spot.z + (i % 2 === (side > 0 ? 1 : 0) ? 0.035 : 0)],
        side > 0 ? C.hair : C.hairLight,
        {
          finish: 'rubber',
          scale: [0.86, 1.18, 0.78],
          rot: [-0.3, 0, side * 0.72],
        },
      );
  }
  const end = at(1);
  m.ring(0.14, 0.055, [end.x, end.y - 0.2, end.z], C.teal, {
    rot: [Math.PI / 2 - 0.1, 0, 0],
    finish: 'rubber',
  });
  m.ball(0.15, [end.x, end.y - 0.2, end.z], C.teal, { finish: 'rubber', scale: [1, 0.55, 1] });
  for (const [x, z, turn] of [
    [-0.07, 0.03, -0.3],
    [0.07, 0.03, 0.3],
    [0, 0.07, 0],
  ])
    m.ball(0.12, [end.x + x, end.y - 0.38, end.z + z], turn > 0 ? C.hair : C.hairLight, {
      finish: 'rubber',
      scale: [0.72, 1.5, 0.72],
      rot: [0, 0, turn],
    });
}

function drawCap(m: Model) {
  m.at([0, 0.45, -0.07], [-0.2, 0, 0.035], () => {
    // Six panels with a groove between them.
    const crown = sheet(144, 40, (u, v) => {
      const [a, b] = [u * Math.PI * 2, v * Math.PI * 0.5];
      const groove = 1 - 0.018 * Math.abs(Math.cos(a * 3)) ** 24 * Math.cos(b * 0.9);
      const r = Math.cos(b) ** 0.82 * groove;
      return [Math.sin(a) * r * 1.06, Math.sin(b) ** 0.92 * 0.84 * groove, Math.cos(a) * r * 1.04];
    });
    m.add(crown, [0, 0, 0], C.cap, { finish: 'plastic' }).material.side = DoubleSide;
    m.ball(0.085, [0, 0.845, 0], C.capDark, { scale: [1, 0.5, 1] });
    m.ring(1.045, 0.055, [0, 0.03, 0], C.capDark, {
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 0.985, 1.3],
      finish: 'rubber',
    });
    // Visor: a crescent, bent down at its sides.
    const visor = sheet(72, 16, (u, v) => {
      const a = (u - 0.5) * Math.PI * 0.98;
      const inner: Point = [Math.sin(a) * 1.02, Math.cos(a) * 1.0];
      const reach = Math.cos((u - 0.5) * Math.PI) ** 0.62 * 0.5;
      const x = inner[0] * (1 + v * 0.05),
        z = inner[1] + v * reach;
      return [x, 0.07 - 0.17 * x * x - v * 0.13 - v * v * 0.05, z];
    });
    const under = visor.clone().translate(0, -0.055, 0);
    m.add(visor, [0, 0, 0], C.cap, { finish: 'plastic' }).material.side = DoubleSide;
    m.add(under, [0, 0, 0], C.capDark, { finish: 'matte' });
    const edge: Vec[] = [];
    const q = visor.attributes.position;
    for (let i = 0; i <= 72; i += 3) {
      const k = 16 * 73 + i;
      edge.push([q.getX(k), q.getY(k) - 0.028, q.getZ(k)]);
    }
    m.tube(edge, 0.046, C.capDark, { finish: 'rubber' });
    // Badge: the red balloon, on a cream patch.
    m.at([0, 0.4, 0.985], [-0.36, 0, 0], () => {
      m.ball(0.27, [0, 0, 0], C.cream, { scale: [1, 1, 0.2], finish: 'rubber' });
      m.ring(0.262, 0.032, [0, 0, 0.012], C.navy, { finish: 'rubber' });
      m.ball(0.14, [0, 0.035, 0.05], '#ff3b32', { scale: [0.92, 1.12, 0.34], finish: 'gloss' });
      m.ball(0.034, [0, -0.135, 0.05], '#ff3b32', { scale: [1.2, 0.8, 0.5], finish: 'gloss' });
      m.ball(0.03, [-0.05, 0.09, 0.093], '#ffffff', { scale: [0.8, 1.3, 0.3], finish: 'gloss' });
    });
  });
}

// ---- Body: a round barrel, wider than deep. ----
const girth = (y: number) => {
  // Shoulders round over at the top, the belly swells below.
  const shoulder = Math.max(0, Math.min(1, (1.72 - y) / 0.62));
  return (
    (0.36 + 0.68 * Math.sqrt(1 - (1 - shoulder) ** 2)) *
    (1 + 0.1 * Math.exp(-(((y - 0.35) / 0.6) ** 2)))
  );
};
const body = (a: number, y: number, lift = 0): Vec => {
  const r = girth(y);
  return [Math.sin(a) * (r * 1.12 + lift), y, Math.cos(a) * (r * 0.9 + lift)];
};
const FLOOR = -0.75;
/** Upper edge of the trousers, higher toward the bib and the back. */
const waist = (a: number) => 0.34 + 0.2 * Math.cos(a) ** 2;

function drawBody(m: Model) {
  // Checked shirt.
  const check = painted(512, 512, (ctx) => {
    ctx.fillStyle = C.shirt;
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#8c1a1c66';
    for (let i = 0; i < 16; i += 2) {
      ctx.fillRect(i * 32, 0, 32, 512);
      ctx.fillRect(0, i * 32, 512, 32);
    }
    ctx.fillStyle = '#ffe3ae90';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(i * 64 + 45, 0, 5, 512);
      ctx.fillRect(0, i * 64 + 45, 512, 5);
    }
  });
  m.add(
    sheet(120, 60, (u, v) => body(u * Math.PI * 2, mix(FLOOR, 1.72, v))),
    [0, 0, 0],
    '#ffffff',
    { map: check, finish: 'cloth' },
  );
  m.rod([0.36, 0.42], 0.4, [0, 1.78, 0], '#c17c4d', { finish: 'skin' });
  // Collar.
  for (const side of [-1, 1])
    m.at([side * 0.25, 1.68, 0.42], [0.55, side * 0.5, side * 0.42], () =>
      m.box([0.44, 0.13, 0.26], [0, 0, 0], '#b92c22', { finish: 'cloth', r: 0.06 }),
    );
  const denim = painted(256, 256, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = -256; i < 256; i += 5) {
      ctx.strokeStyle = i % 2 ? '#0b1f4a16' : '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
  });
  const cloth: Look = { map: denim, finish: 'cloth' };
  m.add(
    sheet(120, 40, (u, v) => {
      // Trousers up to the waist, higher at the back and in front.
      const a = u * Math.PI * 2;
      return body(a, mix(FLOOR, waist(a), v), 0.022);
    }),
    [0, 0, 0],
    C.denim,
    cloth,
  );
  const belt: Vec[] = [];
  for (let i = 0; i <= 72; i++)
    belt.push(body((i / 72) * Math.PI * 2, waist((i / 72) * Math.PI * 2), 0.02));
  m.tube(belt, 0.034, C.denimDark, { finish: 'cloth' });
  const half = (y: number) => mix(0.72, 0.52, Math.min(1, Math.max(0, (y - 0.1) / 1.0)));
  const bib = (u: number, v: number, lift: number): Vec => {
    const y = mix(0.1, 1.14, v);
    return body((u - 0.5) * 2 * half(y), y, lift);
  };
  m.add(
    sheet(50, 40, (u, v) => bib(u, v, 0.085)),
    [0, 0, 0],
    C.denim,
    cloth,
  );
  const seam: Vec[] = [];
  for (let i = 0; i <= 12; i++) seam.push(bib(0, i / 12, 0.075));
  for (let i = 1; i <= 12; i++) seam.push(bib(i / 12, 1, 0.075));
  for (let i = 1; i <= 12; i++) seam.push(bib(1, 1 - i / 12, 0.075));
  m.tube(seam, 0.035, C.denimDark, { finish: 'cloth' });
  for (const [v, tone] of [[0.9, '#ffcf6a']] as const) {
    const stitch: Vec[] = [];
    for (let i = 0; i <= 12; i++) stitch.push(bib(0.06 + (0.88 * i) / 12, v, 0.09));
    m.tube(stitch, 0.009, tone, { finish: 'matte' });
  }
  // Pocket with a pencil and a spanner.
  const pocket = (u: number, v: number, lift: number) =>
    bib(0.27 + 0.46 * u, 0.16 + 0.42 * v, lift);
  m.at([0.1, 0.84, 1.13], [-0.03, 0, -0.12], () => {
    m.rod(0.042, 0.42, [0, 0, 0], '#ffc62a');
    m.rod([0.045, 0.045], 0.06, [0, 0.2, 0], '#c9d2e0', { finish: 'steel' });
    m.pill(0.042, 0.05, [0, 0.25, 0], '#ef7f86', { finish: 'rubber' });
  });
  m.add(
    sheet(24, 24, (u, v) => pocket(u, v, 0.17 + 0.03 * Math.sin(u * Math.PI))),
    [0, 0, 0],
    C.denimLight,
    cloth,
  );
  const hem: Vec[] = [];
  for (let i = 0; i <= 10; i++) hem.push(pocket(0, 1 - i / 10, 0.14));
  for (let i = 1; i <= 10; i++) hem.push(pocket(i / 10, 0, 0.14));
  for (let i = 1; i <= 10; i++) hem.push(pocket(1, i / 10, 0.14));
  for (let i = 1; i <= 10; i++) hem.push(pocket(1 - i / 10, 1, 0.165));
  m.tube(hem, 0.028, C.denimDark, { finish: 'cloth' });
  // Straps over the shoulders, with their buttons.
  for (const side of [-1, 1]) {
    m.add(
      sheet(8, 40, (u, v) => {
        const y = mix(0.98, 1.69, v);
        const a = side * mix(0.41, 0.95, v ** 1.4) + ((u - 0.5) * 0.2) / Math.max(0.5, girth(y));
        return body(a, y, 0.1);
      }),
      [0, 0, 0],
      C.denimDark,
      cloth,
    );
    const [x, y, z] = body(side * 0.41, 1.0, 0.13);
    m.at([x, y, z], [-0.12, side * 0.42, 0], () => {
      m.ball(0.092, [0, 0, 0], C.brass, { finish: 'steel', scale: [1, 1, 0.45] });
      m.ring(0.07, 0.014, [0, 0, 0.035], '#a8741c', { finish: 'steel' });
    });
  }
}

type Grip = 'point' | 'open' | 'fist' | 'flat';
/** A work glove. The wrist is the origin, fingers go up, the palm looks toward +z. */
function glove(m: Model, grip: Grip, side: number) {
  const look: Look = { finish: 'cloth' };
  m.turned(
    [
      [0.2, -0.36],
      [0.31, -0.34],
      [0.325, -0.24],
      [0.275, -0.06],
      [0.23, 0.02],
    ],
    [0, 0, 0],
    C.gloveCuff,
    look,
  );
  m.ring(0.3, 0.035, [0, -0.33, 0], C.brass, { rot: [Math.PI / 2, 0, 0], finish: 'rubber' });
  m.ball(0.31, [0, 0.26, 0], C.glove, { ...look, scale: [1.02, 1.05, 0.68] });
  /** One soft roll from knuckle to tip, bent toward the palm by `bend` along its length. */
  const finger = (x: number, length: number, bend: number, spread: number, r: number) =>
    m.at([x, 0.4, 0], [0, 0, spread], () => {
      const way: Vec[] = [[0, 0, 0]];
      let [y, z] = [0, 0];
      for (let i = 1; i <= 12; i++) {
        const a = bend * (i / 12) ** 0.8;
        y += (Math.cos(a) * length) / 12;
        z += (Math.sin(a) * length) / 12;
        way.push([0, y, z]);
      }
      m.tube(way, r, C.glove, look);
      m.ball(r, way[0], C.glove, look);
      m.ball(r, way[12], C.glove, look);
    });
  const curled = 3.5;
  const xs = [-0.24, -0.08, 0.08, 0.235].map((x) => x * side);
  const spread = grip === 'open' ? 0.2 : 0.05;
  xs.forEach((x, i) => {
    // The first is the index finger, next to the thumb.
    const straight = grip === 'open' || grip === 'flat' || (grip === 'point' && i === 0);
    const length = [0.46, 0.5, 0.46, 0.38][i];
    finger(
      x,
      straight ? (grip === 'point' ? 0.62 : length) : 0.5,
      straight ? 0.22 : curled,
      (-x / 0.23) * spread,
      i === 3 ? 0.108 : 0.122,
    );
  });
  // Thumb.
  const out = grip === 'open' ? 0.95 : grip === 'flat' ? 0.6 : 0.1;
  m.at(
    [-side * 0.25, 0.16, grip === 'open' || grip === 'flat' ? 0.05 : 0.2],
    [grip === 'open' ? 0 : 0.35, 0, side * out],
    () => {
      m.pill(0.13, 0.22, [0, 0.16, 0], C.glove, look);
      if (grip === 'fist' || grip === 'point')
        m.at([0, 0.3, 0], [0, 0, side * -1.0], () =>
          m.pill(0.126, 0.14, [0, 0.1, 0], C.glove, look),
        );
    },
  );
  // Seams on the back.
  for (const x of [-0.12, 0, 0.12])
    m.tube(
      [
        [x, 0.12, -0.2],
        [x * 1.1, 0.28, -0.215],
        [x * 1.2, 0.42, -0.17],
      ],
      0.012,
      C.gloveCuff,
      { finish: 'matte' },
    );
}

/**
 * Sleeve from the shoulder over the elbow to the wrist, and the glove at its end. The glove follows
 * the forearm; `turn` twists it from there.
 */
function arm(m: Model, side: number, elbow: Vec, wrist: Vec, grip: Grip, turn: Vec) {
  const shoulder: Vec = [side * 0.98, 1.24, 0.02];
  const [a, b, c] = [shoulder, elbow, wrist].map((p) => new Vector3(...p));
  m.tube(
    [
      a.toArray() as Vec,
      a.clone().lerp(b, 0.55).toArray() as Vec,
      b.toArray() as Vec,
      b.clone().lerp(c, 0.55).toArray() as Vec,
    ],
    0.3,
    C.shirt,
    { finish: 'cloth' },
  );
  m.ball(0.345, shoulder, C.shirt, { finish: 'cloth' });
  const cuff = b.clone().lerp(c, 0.55);
  const way = c.clone().sub(b).normalize();
  const g = m.at(cuff.toArray() as Vec, 0, () => {
    m.ring(0.28, 0.075, [0, 0, 0], '#b92c22', { rot: [Math.PI / 2, 0, 0], finish: 'cloth' });
    m.ball(0.29, [0, -0.02, 0], '#b92c22', { finish: 'cloth', scale: [1, 0.3, 1] });
  });
  g.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way);
  m.tube(
    [cuff.toArray() as Vec, cuff.clone().lerp(c, 0.5).toArray() as Vec, c.toArray() as Vec],
    0.2,
    C.skin,
    { finish: 'skin' },
  );
  const hand = m.at(wrist, 0, () => m.at([0, 0, 0], turn, () => glove(m, grip, side)), 1.12);
  hand.quaternion.copy(g.quaternion);
}

const SMILE: Mood = {
  brow: [0.44, -0.02],
  eyes: 'open',
  gaze: [-0.045, -0.02],
  head: [0.02, -0.16, 0.05],
  mouth: (m) =>
    openMouth(
      m,
      [
        [-0.42, -0.4],
        [-0.2, -0.47],
        [0.06, -0.485],
        [0.3, -0.45],
        [0.46, -0.36],
      ],
      [
        [-0.42, -0.4],
        [-0.22, -0.64],
        [0.04, -0.73],
        [0.3, -0.63],
        [0.46, -0.36],
      ],
      0.1,
    ),
};
const JOY: Mood = {
  brow: [0.5, 0.0],
  eyes: 'happy',
  gaze: [0, 0],
  head: [-0.12, 0.06, -0.05],
  mouth: (m) =>
    openMouth(
      m,
      [
        [-0.48, -0.34],
        [-0.24, -0.4],
        [0, -0.415],
        [0.24, -0.4],
        [0.48, -0.34],
      ],
      [
        [-0.48, -0.34],
        [-0.32, -0.68],
        [0, -0.84],
        [0.32, -0.68],
        [0.48, -0.34],
      ],
      0.12,
    ),
};
const WORRY: Mood = {
  brow: [0.43, 0.13],
  eyes: 'wide',
  gaze: [0.03, 0.03],
  head: [0.03, 0.12, -0.07],
  mouth: (m) => {
    // Teeth pressed together in a crooked line.
    openMouth(
      m,
      [
        [-0.34, -0.56],
        [-0.18, -0.47],
        [0.02, -0.46],
        [0.2, -0.47],
        [0.36, -0.55],
      ],
      [
        [-0.34, -0.56],
        [-0.2, -0.65],
        [0.0, -0.61],
        [0.2, -0.65],
        [0.36, -0.55],
      ],
      0.4,
    );
    m.tube(
      curve(
        [
          [-0.32, -0.558],
          [-0.12, -0.54],
          [0.1, -0.53],
          [0.34, -0.55],
        ],
        40,
        0.055,
      ),
      0.008,
      '#a99a86',
      { finish: 'matte' },
    );
    // A drop of sweat.
    const [x, y, z] = face(0.72, 0.18, 0.05);
    m.turned(
      [
        [0, -0.1],
        [0.06, -0.085],
        [0.085, -0.03],
        [0.07, 0.03],
        [0.03, 0.11],
        [0, 0.17],
      ],
      [x, y, z],
      '#8fdcff',
      { finish: 'gloss' },
    );
  },
};

export function foreman(name: string): Still {
  const mood = { point: SMILE, cheer: JOY, worry: WORRY }[name]!;
  return {
    view: {
      from: [-0.75, 2.15, 11],
      to: [name === 'point' ? -0.24 : 0, 1.78, 0],
      fov: { point: 27, cheer: 26, worry: 24.5 }[name]!,
    },
    build(m) {
      drawBody(m);
      drawBraid(m);
      m.at([0, 2.62, 0.08], mood.head, () => {
        drawHead(m, mood);
        drawHair(m);
        drawCap(m);
      });
      if (name === 'point') {
        // Out to the side at what is explained; the other hand rests on the hip.
        arm(m, -1, [-1.62, 0.86, 0.36], [-1.66, 1.56, 0.62], 'point', [0.1, 0.3, 0.42]);
        arm(m, 1, [1.86, 0.5, 0.0], [1.5, 0.06, 0.42], 'fist', [0, -1.9, 0]);
      } else if (name === 'cheer') {
        arm(m, -1, [-1.6, 1.62, 0.1], [-1.55, 2.4, 0.22], 'open', [0, 0.25, 0.12]);
        arm(m, 1, [1.62, 1.6, 0.1], [1.6, 2.35, 0.22], 'fist', [0, -0.3, -0.05]);
      } else {
        // Both hands to the cheeks.
        arm(m, -1, [-1.5, 0.86, 0.6], [-1.24, 1.62, 0.86], 'flat', [0, 1.1, 0]);
        arm(m, 1, [1.5, 0.86, 0.6], [1.28, 1.6, 0.82], 'flat', [0, -1.1, 0]);
      }
    },
  };
}
