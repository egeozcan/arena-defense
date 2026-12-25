import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { Random } from '../sim/data';

export type TreeKind = 'broad' | 'round' | 'poplar' | 'birch' | 'apple' | 'bush';
export type PlantKind = TreeKind | 'pine' | 'corn' | 'cabbage' | 'sunflower' | 'reed' | 'wheat';
/** A ball of leaves: centre and radius. */
type Lobe = [number, number, number, number];

let atlas: CanvasTexture | undefined;
/**
 * Sprigs drawn once in greys, so that every plant brings its own green: a spray of broad leaves
 * on the left, a second one below it, a bough of needles on the right.
 */
export function sprigTexture() {
  if (atlas) return atlas;
  const SIZE = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * 2;
  const ctx = canvas.getContext('2d')!;
  const rng = new Random(733);
  const leaf = (x: number, y: number, turn: number, long: number, wide: number, tone: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    const blade = (side: number) => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(long * 0.25, side * wide, long * 0.7, side * wide * 0.9, long, 0);
      ctx.closePath();
    };
    const grey = (value: number) => {
      const v = Math.round(Math.min(255, value * 255));
      return `rgb(${v},${v},${v})`;
    };
    // A dark rim keeps the leaves apart, one half catches more light than the other.
    ctx.fillStyle = ctx.strokeStyle = grey(tone * 0.52);
    ctx.lineWidth = long * 0.05;
    ctx.lineJoin = 'round';
    for (const side of [-1, 1]) {
      blade(side);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = grey(tone * 0.84);
    blade(-0.86);
    ctx.fill();
    ctx.fillStyle = grey(tone * 1.06);
    blade(0.86);
    ctx.fill();
    ctx.strokeStyle = grey(tone * 1.2);
    ctx.lineWidth = Math.max(1, long * 0.022);
    ctx.beginPath();
    ctx.moveTo(long * 0.05, 0);
    ctx.lineTo(long * 0.93, 0);
    ctx.stroke();
    ctx.restore();
  };
  // Broad leaves, the outer and darker ones first.
  for (const [left, top, layers] of [
    [0, 0, [15, 13, 9, 5]],
    [0, SIZE, [12, 11, 8, 6]],
  ] as const) {
    const [cx, cy] = [left + SIZE / 2, top + SIZE / 2];
    layers.forEach((count, layer) => {
      const far = [0.2, 0.13, 0.06, 0][layer] * SIZE;
      for (let i = 0; i < count; i++) {
        const turn = ((i + rng.next() * 0.7) / count) * Math.PI * 2;
        leaf(
          cx + Math.cos(turn) * far,
          cy + Math.sin(turn) * far,
          turn + (rng.next() - 0.5) * 0.7,
          SIZE * (0.27 - layer * 0.02) * (0.82 + rng.next() * 0.3),
          SIZE * (top ? 0.07 : 0.095),
          0.62 + layer * 0.11 + rng.next() * 0.09,
        );
      }
    });
  }
  // A bough: side twigs with needles, longest at the trunk (the left edge).
  const needle = (x: number, y: number, turn: number, long: number, tone: number) => {
    const v = Math.round(tone * 255);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  for (const top of [0, SIZE]) {
    const [x0, y0] = [SIZE + 14, top + SIZE / 2];
    for (let pass = 0; pass < 3; pass++)
      for (let s = 0; s < 1; s += 0.045) {
        const x = x0 + s * SIZE * 0.86;
        for (const side of [-1, 1]) {
          const long = SIZE * 0.42 * (1 - s) ** 0.72 + 26,
            turn = side * (0.95 - s * 0.3 + (rng.next() - 0.5) * 0.2);
          for (let t = 0.05; t < 1; t += 0.09) {
            const [px, py] = [x + Math.cos(turn) * long * t, y0 + Math.sin(turn) * long * t];
            const reach = 22 + rng.next() * 16;
            needle(px, py, turn + (rng.next() - 0.5) * 1.5, reach, 0.42 + pass * 0.2 + t * 0.14);
          }
        }
      }
  }
  // The colour of a clear pixel shows at the rims once the picture shrinks: make it leafy.
  const image = ctx.getImageData(0, 0, SIZE * 2, SIZE * 2),
    { data } = image;
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] < 24) data[i] = data[i + 1] = data[i + 2] = 118;
  ctx.putImageData(image, 0, 0);
  atlas = new CanvasTexture(canvas);
  atlas.colorSpace = SRGBColorSpace;
  atlas.anisotropy = 4;
  return atlas;
}

interface Habit {
  lobes: Lobe[];
  cards: number;
  size: number;
  /** Height and thickness of the trunk, at the foot and at the top. */
  trunk?: [height: number, foot: number, top: number];
  bark?: number;
  fruit?: number;
}
/** What a part of a plant is made of, for its material: 0 leaf, 1 bark, 2 blossom, 3 birch, 4 apple. */
const BARK = 1,
  BIRCH = 3,
  APPLE = 4;
const LOBES: Record<TreeKind, Habit> = {
  broad: {
    lobes: [
      [0, 2.15, 0, 1.05],
      [-0.8, 1.8, 0.2, 0.72],
      [0.84, 1.88, 0.05, 0.76],
      [0.1, 1.72, 0.78, 0.7],
      [-0.12, 1.86, -0.78, 0.7],
      [0.08, 2.86, 0.02, 0.74],
      [0.5, 2.5, 0.52, 0.56],
    ],
    cards: 190,
    size: 0.62,
    trunk: [1.75, 0.2, 0.12],
  },
  round: {
    lobes: [
      [0, 2.05, 0, 1.16],
      [-0.62, 1.72, 0.44, 0.66],
      [0.66, 1.74, -0.3, 0.68],
      [0.12, 2.74, -0.1, 0.72],
    ],
    cards: 150,
    size: 0.6,
    trunk: [1.75, 0.2, 0.12],
  },
  // A tall flame that stands in rows along roads.
  poplar: {
    lobes: [
      [0, 1.15, 0, 0.4],
      [0.06, 1.75, 0.04, 0.52],
      [-0.06, 2.45, -0.02, 0.56],
      [0.05, 3.15, -0.03, 0.48],
      [0, 3.78, 0.02, 0.35],
      [0.01, 4.25, 0, 0.2],
    ],
    cards: 190,
    size: 0.44,
    trunk: [1.2, 0.17, 0.12],
  },
  // White and slender, its leaves in loose clouds with air between them.
  birch: {
    lobes: [
      [0.04, 3.3, 0, 0.5],
      [-0.56, 2.62, 0.16, 0.48],
      [0.58, 2.78, -0.12, 0.5],
      [0.12, 2.22, 0.58, 0.42],
      [-0.14, 2.3, -0.58, 0.42],
      [0.02, 3.86, 0.03, 0.32],
    ],
    cards: 170,
    size: 0.42,
    trunk: [2.9, 0.12, 0.06],
    bark: BIRCH,
  },
  // Low and wide, so that its fruit can be reached.
  apple: {
    lobes: [
      [0, 1.62, 0, 0.88],
      [-0.86, 1.42, 0.12, 0.6],
      [0.86, 1.48, -0.1, 0.62],
      [0.12, 1.4, 0.82, 0.58],
      [-0.12, 1.46, -0.82, 0.58],
      [0.1, 2.16, 0.04, 0.58],
    ],
    cards: 180,
    size: 0.54,
    trunk: [1.3, 0.2, 0.14],
    fruit: 30,
  },
  bush: {
    lobes: [
      [0, 0.32, 0, 0.62],
      [0.55, 0.22, 0.18, 0.46],
      [-0.5, 0.18, 0.12, 0.42],
      [0.05, 0.2, -0.46, 0.4],
    ],
    cards: 64,
    size: 0.46,
  },
};

interface Heap {
  at: number[];
  normal: number[];
  uv: number[];
  /** How much sky a corner sees, a tone of its own, how far it sways, what it is made of. */
  leaf: number[];
}
const heap = (): Heap => ({ at: [], normal: [], uv: [], leaf: [] });
function finish({ at, normal, uv, leaf }: Heap) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setAttribute('aLeaf', new BufferAttribute(new Float32Array(leaf), 4));
  geometry.computeBoundingSphere();
  return geometry;
}

const UP = new Vector3(0, 1, 0);
/** A square sprig around `centre`, looking along `out`, shaded as if it were part of a ball. */
function card(
  h: Heap,
  centre: Vector3,
  out: Vector3,
  spin: number,
  size: number,
  shade: (p: Vector3) => Vector3,
  light: number,
  tone: number,
  sway: number,
  cell: [number, number],
) {
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), out);
  const corner = (u: number, v: number) => {
    const p = new Vector3(u - 0.5, v - 0.5, 0)
      .applyAxisAngle(new Vector3(0, 0, 1), spin)
      .multiplyScalar(size);
    // Cupped, so that a sprig seen from the side still has some body.
    p.z = -Math.hypot(p.x, p.y) * 0.34;
    p.applyQuaternion(turn).add(centre);
    const n = shade(p);
    h.at.push(p.x, p.y, p.z);
    h.normal.push(n.x, n.y, n.z);
    h.uv.push((cell[0] + 0.02 + u * 0.96) / 2, (cell[1] + 0.02 + v * 0.96) / 2);
    h.leaf.push(light, tone, sway, 0);
  };
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ])
    corner(u, v);
}

/** Solid parts read one opaque spot of the sprigs. */
const SOLID: [number, number] = [0.25, 0.75];
function solid(
  h: Heap,
  geometry: BufferGeometry,
  tell: (p: Vector3, n: Vector3) => [light: number, tone: number, sway: number, bark: number],
  keep: (p: Vector3) => boolean = () => true,
) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const { position, normal } = flat.attributes;
  const p = [new Vector3(), new Vector3(), new Vector3()],
    n = new Vector3();
  for (let i = 0; i < position.count; i += 3) {
    p.forEach((v, k) => v.fromBufferAttribute(position, i + k));
    if (!p.some(keep)) continue;
    p.forEach((v, k) => {
      n.fromBufferAttribute(normal, i + k);
      h.at.push(v.x, v.y, v.z);
      h.normal.push(n.x, n.y, n.z);
      h.uv.push(...SOLID);
      h.leaf.push(...tell(v, n));
    });
  }
}

function trunk(
  h: Heap,
  [height, foot, top]: [number, number, number],
  branches: number,
  bark = BARK,
) {
  const post = new CylinderGeometry(top, foot, height, 9, 3, true);
  const { position } = post.attributes;
  for (let i = 0; i < position.count; i++) {
    // Roots flare out, and nothing grows quite straight.
    const y = position.getY(i) / height + 0.5,
      flare = 1 + (y < 0.05 ? 0.55 : 0);
    position.setXYZ(
      i,
      position.getX(i) * flare + Math.sin(y * 3) * 0.05,
      position.getY(i) + height / 2 - 0.05,
      position.getZ(i) * flare + Math.cos(y * 2.4) * 0.04,
    );
  }
  post.computeVertexNormals();
  solid(h, post, (p) => [0.35 + 0.5 * (1 - p.y / height), 0.5, 0, bark]);
  for (let i = 0; i < branches; i++) {
    const a = i * 2.4 + 0.5;
    const limb = new CylinderGeometry(top * 0.3, top * 0.6, height * 0.62, 6, 1, true)
      .translate(0, height * 0.31, 0)
      .rotateZ(0.72)
      .rotateY(a)
      .translate(0, height * 0.62, 0);
    solid(h, limb, () => [0.3, 0.45, 0, bark]);
  }
}

function broadleaf(kind: TreeKind, rich: boolean) {
  const { lobes, cards, size, trunk: post, bark, fruit = 0 } = LOBES[kind];
  const rng = new Random(kind.length * 311 + 5),
    h = heap();
  const bush = kind === 'bush';
  const low = Math.min(...lobes.map(([, y, , r]) => y - r)),
    high = Math.max(...lobes.map(([, y, , r]) => y + r));
  const middle = new Vector3(0, low + (high - low) * 0.42, 0);
  const buried = (p: Vector3, self: number, share: number) =>
    lobes.some(
      ([x, y, z, r], i) => i !== self && Math.hypot(p.x - x, p.y - y, p.z - z) < r * share,
    );
  // Every bough is a cushion of its own: bright on top, deep below and where it meets the next.
  const sky = (p: Vector3, n: Vector3, self: number) => {
    const up = (p.y - low) / (high - low);
    let crease = 0;
    lobes.forEach(([x, y, z, r], i) => {
      if (i !== self) crease = Math.max(crease, 1.32 - Math.hypot(p.x - x, p.y - y, p.z - z) / r);
    });
    return Math.min(
      1,
      Math.max(0, 0.02 + up * 0.36 + (n.y * 0.5 + 0.5) ** 1.3 * 0.72 - crease * 0.85),
    );
  };
  if (post) trunk(h, post, rich ? 3 : 0, bark);
  // The dark heart closes the crown behind its leaves.
  lobes.forEach(([x, y, z, r], self) => {
    const core = new IcosahedronGeometry(r * 0.84, rich ? 1 : 2).translate(x, y, z);
    solid(
      h,
      core,
      (p) => {
        const n = p.clone().sub(middle).normalize();
        return [sky(p, n, self) * (rich ? 0.42 : 0.9), rich ? 0.4 : 0.6, 0.5, 0];
      },
      (p) => !buried(p, self, 0.8),
    );
  });
  // Apples hang all round the skirts of the crown, where the sun finds them.
  for (let i = 0; i < fruit; i++) {
    const self = i % lobes.length,
      [x, y, z, r] = lobes[self],
      a = i * 2.39996,
      up = (rng.next() - 0.55) * 1.1,
      side = Math.sqrt(1 - Math.min(1, up * up));
    const p = new Vector3(x + Math.cos(a) * side * r, y + up * r, z + Math.sin(a) * side * r);
    if (buried(p, self, 1)) continue;
    p.sub(new Vector3(x, y, z))
      .multiplyScalar(1.04)
      .add(new Vector3(x, y, z));
    solid(h, new IcosahedronGeometry(0.085, rich ? 1 : 0).translate(p.x, p.y, p.z), (_, n) => [
      0.5 + n.y * 0.5,
      0.5,
      1,
      APPLE,
    ]);
  }
  if (!rich) return finish(h);
  const area = lobes.reduce((sum, [, , , r]) => sum + r * r, 0);
  const out = new Vector3(),
    p = new Vector3();
  lobes.forEach(([x, y, z, r], self) => {
    const count = Math.round((cards * r * r) / area);
    for (let i = 0; i < count; i++) {
      // Evenly over the ball, along a spiral.
      const t = (i + 0.5) / count,
        a = i * 2.39996 + self;
      const up = 1 - 2 * t,
        side = Math.sqrt(1 - up * up);
      out.set(Math.cos(a) * side, up, Math.sin(a) * side);
      p.set(x, y, z).addScaledVector(out, r * (0.86 + rng.next() * 0.2));
      if (buried(p, self, 0.9) || p.y < low + 0.05) continue;
      const lobe = new Vector3(x, y, z);
      const facing = out
        .clone()
        .addScaledVector(UP, 0.28)
        .add(new Vector3(rng.next() - 0.5, rng.next() - 0.5, rng.next() - 0.5).multiplyScalar(0.7))
        .normalize();
      const shade = (at: Vector3) =>
        at
          .clone()
          .sub(lobe)
          .normalize()
          .multiplyScalar(1.5)
          .add(at.clone().sub(middle).normalize())
          .normalize();
      card(
        h,
        p,
        facing,
        rng.next() * 6.28,
        size * (0.82 + rng.next() * 0.42),
        shade,
        sky(p, out, self),
        rng.next(),
        bush ? 0.5 : 1,
        [0, rng.next() < 0.5 ? 0 : 1],
      );
    }
  });
  return finish(h);
}

/**
 * A fir as a woodcarver sees it: skirts of boughs, one over the other, each with a hem of thick
 * drooping tips. Its underside is dark, and every tip catches the sun.
 */
function conifer(rich: boolean) {
  const h = heap(),
    rng = new Random(97);
  trunk(h, [1.1, 0.15, 0.1], 0);
  const [tall, foot, tiers, round] = [3.55, 0.5, rich ? 7 : 4, rich ? 40 : 14];
  // From under the skirt, round the hem and up to the trunk: how far out, how far down.
  const fold: [number, number, number][] = [
    [0.42, 0.8, 0],
    [0.88, 1.02, 0.08],
    [1, 0.98, 0.62],
    [0.93, 0.76, 0.86],
    [0.66, 0.42, 0.66],
    [0.3, 0.06, 0.42],
    [0.04, -0.16, 0.3],
  ];
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1),
      reach = 1.2 * (1 - t) ** 0.86 + 0.2,
      drop = 0.62 * (1 - t) + 0.36,
      top = foot + 0.5 + t * (tall - foot - 0.66),
      tips = Math.round(10 - t * 5),
      turn = rng.next() * 6.28;
    const long = Array.from({ length: tips }, () => 0.86 + rng.next() * 0.28);
    const at = (ring: number, step: number) => {
      const a = (step / round) * Math.PI * 2,
        lobe = (step / round) * tips,
        near = Math.abs(Math.cos(lobe * Math.PI)) ** 0.8,
        [out, down] = fold[ring],
        hem = Math.min(1, out * 1.1) ** 2,
        far =
          reach *
          out *
          (1 - hem * 0.34 * (1 - near)) *
          (1 + (long[Math.round(lobe) % tips] - 1) * hem);
      return new Vector3(
        Math.cos(a + turn) * far,
        top - drop * (down * 0.62 + hem * 0.2 * near) + (1 - near) * hem * 0.05,
        Math.sin(a + turn) * far,
      );
    };
    const tone = rng.next();
    for (let ring = 0; ring < fold.length - 1; ring++)
      for (let step = 0; step < round; step++) {
        const corners = [
          [ring, step],
          [ring + 1, step + 1],
          [ring, step + 1],
          [ring, step],
          [ring + 1, step],
          [ring + 1, step + 1],
        ] as const;
        for (const [r, s] of corners) {
          const p = at(r, s % round),
            along = at(r, (s + 1) % round).sub(at(r, (s + round - 1) % round)),
            up = at(Math.min(fold.length - 1, r + 1), s % round).sub(
              at(Math.max(0, r - 1), s % round),
            ),
            n = up.cross(along).normalize();
          // Half of it is the light on the tree as a whole.
          n.lerp(new Vector3(p.x, 0.5 * reach, p.z).normalize(), r > 1 ? 0.42 : 0).normalize();
          const tip = Math.abs(Math.cos((s / round) * tips * Math.PI)) ** 0.8;
          h.at.push(p.x, p.y, p.z);
          h.normal.push(n.x, n.y, n.z);
          h.uv.push(...SOLID);
          h.leaf.push(
            Math.min(1, fold[r][2] * (0.62 + 0.38 * tip) + t * 0.16),
            tone,
            0.25 + t * 0.6,
            0,
          );
        }
      }
  }
  return finish(h);
}

/** A long leaf that rises, bends over and hangs, in three folded pieces. */
function blade(
  h: Heap,
  from: [number, number, number],
  turn: number,
  long: number,
  wide: number,
  rise: number,
  fall: number,
  light: number,
  tone: number,
) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)],
    parts = 3;
  const spine = (t: number) => {
    const out = long * t,
      up = rise * t - fall * t * t;
    return [out, up, wide * (t < 0.05 ? 0.4 : Math.sin(Math.PI * (0.18 + t * 0.82)) ** 0.7)];
  };
  const point = (t: number, side: number) => {
    const [out, up, w] = spine(t);
    // The midrib lies lower than the two rims.
    const lift = Math.abs(side) * w * 0.35;
    h.at.push(
      from[0] + c * out - s * side * w,
      from[1] + up + lift,
      from[2] + s * out + c * side * w,
    );
    const n = new Vector3(-c * 0.35 + s * side * 0.5, 0.85, -s * 0.35 - c * side * 0.5).normalize();
    h.normal.push(n.x, n.y, n.z);
    h.uv.push(...SOLID);
    h.leaf.push(Math.min(1, light + t * 0.3 - (side ? 0 : 0.16)), tone, 0.3 + t * 0.7, 0);
  };
  for (let i = 0; i < parts; i++) {
    const [a, b] = [i / parts, (i + 1) / parts];
    for (const side of [-1, 1])
      for (const [t, across] of [
        [a, 0],
        [a, side],
        [b, side],
        [a, 0],
        [b, side],
        [b, 0],
      ])
        point(t, across);
  }
}
function stem(h: Heap, height: number, r: number) {
  solid(
    h,
    new CylinderGeometry(r * 0.7, r, height, 5, 1, true).translate(0, height / 2, 0),
    (p) => [0.35 + (p.y / height) * 0.4, 0.4, p.y / height, 0],
  );
}
function crop(kind: Exclude<PlantKind, TreeKind | 'pine'>, rich: boolean) {
  const h = heap(),
    rng = new Random(kind.length * 57);
  if (kind === 'corn') {
    stem(h, 1.35, 0.035);
    const leaves = rich ? 7 : 4;
    for (let i = 0; i < leaves; i++) {
      const t = i / (leaves - 1);
      blade(
        h,
        [0, 0.2 + t * 0.85, 0],
        i * 2.6 + rng.next(),
        0.62 - t * 0.16,
        0.075,
        0.62,
        0.66,
        0.3 + t * 0.4,
        rng.next(),
      );
    }
    // A cob in its husk, and the tassel on top.
    const cob = new CylinderGeometry(0.03, 0.055, 0.26, 6, 1)
      .rotateZ(-0.4)
      .translate(0.1, 0.72, 0.02);
    solid(h, cob, (p) => [0.75, 0.6, 0.5, p.y > 0.78 ? 2 : 0]);
    for (let i = 0; i < 5; i++)
      solid(
        h,
        new CylinderGeometry(0.008, 0.02, 0.3, 4, 1, true)
          .translate(0, 0.15, 0)
          .rotateZ(i ? 0.5 : 0)
          .rotateY(i * 1.57)
          .translate(0, 1.33, 0),
        () => [0.9, 0.5, 1, 2],
      );
  } else if (kind === 'cabbage') {
    for (const [count, long, rise, light] of [
      [7, 0.4, 0.3, 0.42],
      [6, 0.3, 0.52, 0.62],
    ])
      for (let i = 0; i < count; i++)
        blade(
          h,
          [0, 0.03, 0],
          (i / count) * 6.283 + long * 9,
          long,
          0.15,
          rise,
          0.16,
          light,
          rng.next(),
        );
    solid(
      h,
      new IcosahedronGeometry(0.17, rich ? 2 : 1).scale(1, 0.86, 1).translate(0, 0.18, 0),
      (p) => [0.6 + p.y, 0.75, 0, 0],
    );
  } else if (kind === 'sunflower') {
    stem(h, 1.3, 0.035);
    for (let i = 0; i < 5; i++)
      blade(
        h,
        [0, 0.35 + i * 0.16, 0],
        i * 2.4,
        0.36,
        0.12,
        0.3,
        0.42,
        0.42 + i * 0.07,
        rng.next(),
      );
    // The heads all look the same way, into the sun.
    const tilt = (g: BufferGeometry) => g.rotateX(0.95).translate(0, 1.34, 0.1);
    const petals = heap();
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      const g = new BufferGeometry();
      const p = (r: number, turn: number, y: number) => [Math.cos(turn) * r, y, Math.sin(turn) * r];
      const [w, r0, r1] = [0.2, 0.13, 0.33];
      g.setAttribute(
        'position',
        new BufferAttribute(
          new Float32Array([
            ...p(r0, a - w, 0.02),
            ...p(r1, a, 0.05),
            ...p(r0 * 1.7, a - w * 0.9, 0.05),
            ...p(r0, a - w, 0.02),
            ...p(r0, a + w, 0.02),
            ...p(r1, a, 0.05),
            ...p(r0, a + w, 0.02),
            ...p(r0 * 1.7, a + w * 0.9, 0.05),
            ...p(r1, a, 0.05),
          ]),
          3,
        ),
      );
      g.setAttribute(
        'normal',
        new BufferAttribute(
          new Float32Array(27).map((_, n) => (n % 3 === 1 ? 1 : 0)),
          3,
        ),
      );
      solid(petals, tilt(g), () => [0.8 + (i % 2) * 0.2, 0.5, 1, 2]);
    }
    for (const list of ['at', 'normal', 'uv', 'leaf'] as const) h[list].push(...petals[list]);
    solid(h, tilt(new IcosahedronGeometry(0.16, 1).scale(1, 0.45, 1).translate(0, 0.02, 0)), () => [
      0.42, 0.5, 1, 1,
    ]);
  } else if (kind === 'wheat') {
    // A handful of straws, each bowed by its ear, all of them ripe.
    const straws = rich ? 6 : 4;
    for (let i = 0; i < straws; i++) {
      const a = i * 2.4,
        r = 0.34 * Math.sqrt((i + 0.4) / straws),
        tall = 0.72 + rng.next() * 0.2,
        lean = (rng.next() - 0.3) * 0.3,
        light = 0.45 + rng.next() * 0.5;
      const place = (g: BufferGeometry) =>
        g
          .rotateZ(-lean)
          .rotateY(a)
          .translate(Math.cos(a) * r, 0, Math.sin(a) * r);
      solid(
        h,
        place(new CylinderGeometry(0.02, 0.05, tall, 3, 1, true).translate(0, tall / 2, 0)),
        (p) => [0.4 + (p.y / tall) * 0.45, light, p.y, 0],
      );
      solid(
        h,
        place(
          new CylinderGeometry(0.012, 0.052, 0.24, 4, 1, true)
            .rotateZ(-0.5)
            .translate(0.05, tall + 0.08, 0),
        ),
        () => [0.86 + light * 0.14, light, 1, 0],
      );
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      blade(
        h,
        [Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05],
        a,
        0.34,
        0.03,
        1.6,
        0.7,
        0.35,
        rng.next(),
      );
    }
    for (const [x, z, y] of [
      [0, 0, 1.25],
      [0.09, 0.05, 1.02],
    ]) {
      solid(h, new CylinderGeometry(0.012, 0.016, y, 4, 1, true).translate(x, y / 2, z), () => [
        0.5, 0.5, 0.6, 0,
      ]);
      solid(h, new CylinderGeometry(0.04, 0.045, 0.26, 6, 1).translate(x, y, z), () => [
        0.55, 0.5, 0.9, 1,
      ]);
    }
  }
  return finish(h);
}

const isTree = (kind: PlantKind): kind is TreeKind => kind in LOBES;

const made = new Map<string, BufferGeometry>();
/** Shapes are shared by every scene and kept. */
export function plantShape(kind: PlantKind, rich: boolean) {
  const key = `${kind}${rich}`;
  let shape = made.get(key);
  if (!shape)
    made.set(
      key,
      (shape =
        kind === 'pine' ? conifer(rich) : isTree(kind) ? broadleaf(kind, rich) : crop(kind, rich)),
    );
  return shape;
}

/** A tuft of bent blades, one metre tall before it is scaled. */
export function tuftShape(blades: number, bent: boolean) {
  const key = `tuft${blades}${bent}`;
  let shape = made.get(key);
  if (shape) return shape;
  const rng = new Random(61 + blades),
    at: number[] = [],
    high: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = ((i + rng.next() * 0.6) / blades) * Math.PI * 2,
      [c, s] = [Math.cos(a), Math.sin(a)],
      off = 0.05 + rng.next() * 0.22,
      tall = 0.62 + rng.next() * 0.38,
      lean = 0.16 + rng.next() * 0.42,
      wide = 0.05 + rng.next() * 0.03;
    const point = (along: number, across: number) => {
      const out = off + lean * along * along;
      at.push(c * out - s * across, tall * along, s * out + c * across);
      high.push(along);
    };
    const rungs = bent ? [0, 0.5, 1] : [0, 1];
    for (let k = 0; k + 1 < rungs.length; k++) {
      const [low, top] = [rungs[k], rungs[k + 1]],
        w0 = wide * (1 - low * 0.55),
        w1 = wide * (1 - top * 0.55);
      point(low, -w0);
      point(low, w0);
      if (top === 1) point(1, 0);
      else {
        point(top, w1);
        point(low, -w0);
        point(top, w1);
        point(top, -w1);
      }
    }
  }
  shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  shape.setAttribute('aHigh', new BufferAttribute(new Float32Array(high), 1));
  shape.setAttribute(
    'normal',
    new BufferAttribute(
      new Float32Array(high.length * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  made.set(key, shape);
  return shape;
}

/** The sunlit green of a plant, a little different for every one. */
export function varied(hex: string, rng: Random, much = 1) {
  const color = new Color(hex);
  const { h, s, l } = color.getHSL({ h: 0, s: 0, l: 0 });
  return color.setHSL(
    h + (rng.next() - 0.5) * 0.03 * much,
    Math.min(1, s * (1 + (rng.next() - 0.5) * 0.2 * much)),
    l * (1 + (rng.next() - 0.5) * 0.2 * much),
  );
}
