import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  type InstancedMesh,
  MathUtils,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random, type ArenaKind } from '../sim/data';
import { lump, stalk } from './Debris';
import { noise } from './finale-kit';
import { buildStage } from './finale-props';
import { Grass, type Ground, Plants, useWind } from './Foliage';
import { groundMaterial } from './ground-material';
import { useQuality } from './motion';
import { propPaint } from './surface-paint';

// The set for the title and the victory picture. It is a film set, not the arena: only what
// these cameras see exists, all of it merged. The camera looks toward -z, the floor is y = 0.

/** Back edge of the floor. Behind it lies open country. */
export const EDGE = -13;

const cache = new Map<string, CanvasTexture>();
/** Five metres of floor that repeat without a seam. */
function floorTexture(kind: ArenaKind, rich: boolean) {
  const key = `${kind}${rich}`;
  const known = cache.get(key);
  if (known) return known;
  const px = 1024,
    scale = rich ? 1 : 0.5,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = px * scale;
  const ctx = canvas.getContext('2d')!;
  if (scale !== 1) ctx.scale(scale, scale);
  const rng = new Random(kind === 'barn' ? 91 : 47);
  const barnFloor = kind === 'barn';
  ctx.fillStyle = barnFloor ? '#d3964f' : '#c9c5b8';
  ctx.fillRect(0, 0, px, px);
  // Draw at both sides of an edge so the tile wraps.
  const wrapped = (x: number, y: number, reach: number, draw: () => void) => {
    for (const dx of [-px, 0, px])
      for (const dy of [-px, 0, px])
        if (x + dx > -reach && x + dx < px + reach && y + dy > -reach && y + dy < px + reach) {
          ctx.save();
          ctx.translate(x + dx, y + dy);
          draw();
          ctx.restore();
        }
  };
  const blotches = barnFloor
    ? ['rgba(190,128,62,.10)', 'rgba(250,205,132,.13)', 'rgba(160,100,48,.08)']
    : ['rgba(150,150,146,.10)', 'rgba(228,224,208,.14)', 'rgba(120,124,124,.07)'];
  for (let i = 0; i < 90; i++) {
    const r = 40 + rng.next() * 130;
    const hue = blotches[i % 3];
    wrapped(rng.next() * px, rng.next() * px, r, () => {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, hue);
      g.addColorStop(1, hue.replace(/[\d.]+\)$/, '0)'));
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < (barnFloor ? 1500 : 2200); i++) {
    const s = 0.8 + rng.next() * (barnFloor ? 2.6 : 1.4);
    ctx.fillStyle = barnFloor
      ? ['rgba(140,86,40,.35)', 'rgba(255,224,160,.5)', 'rgba(176,118,60,.4)'][i % 3]
      : ['rgba(110,112,110,.3)', 'rgba(244,242,230,.4)'][i % 2];
    ctx.beginPath();
    ctx.ellipse(rng.next() * px, rng.next() * px, s * 1.3, s, rng.next() * 3, 0, 7);
    ctx.fill();
  }
  if (barnFloor)
    for (let i = 0; i < 260; i++) {
      const length = 8 + rng.next() * 22,
        turn = rng.next() * 6.28,
        bend = (rng.next() - 0.5) * 12,
        hue = ['#f7d987', '#ffe9ab', '#d8a03f'][i % 3];
      wrapped(rng.next() * px, rng.next() * px, 60, () => {
        ctx.rotate(turn);
        ctx.lineCap = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(120,70,28,.2)';
        ctx.beginPath();
        ctx.moveTo(1, 2);
        ctx.quadraticCurveTo(length / 2, bend + 2, length, 2);
        ctx.stroke();
        ctx.lineWidth = 1.9;
        ctx.strokeStyle = hue;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(length / 2, bend, length, 0);
        ctx.stroke();
      });
    }
  else {
    // One expansion joint each way.
    for (const [a, b, w] of [
      ['rgba(96,98,98,.75)', 0, 5],
      ['rgba(246,244,232,.7)', 5, 3],
    ] as const) {
      ctx.fillStyle = a;
      ctx.fillRect(b, 0, w, px);
      ctx.fillRect(0, b, px, w);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = rich ? 8 : 2;
  cache.set(key, texture);
  return texture;
}

/** Broad tones over the repeating floor, so the tile does not show. */
function floorGeometry(kind: ArenaKind) {
  const width = 130,
    depth = 76;
  const geometry = new PlaneGeometry(width, depth, 65, 38).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, EDGE + depth / 2);
  const at = geometry.attributes.position,
    uv = geometry.attributes.uv,
    color = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i),
      z = at.getZ(i);
    uv.setXY(i, x / 5, z / 5);
    const tone = 0.86 + 0.22 * noise(x * 0.16 + 9, z * 0.2) + 0.08 * noise(x * 0.5, z * 0.5 + 4);
    const cool = noise(x * 0.09 + 30, z * 0.12 + 5) * (kind === 'barn' ? 0.08 : 0.04);
    color[i * 3] = tone * (1 + cool * 0.5);
    color[i * 3 + 1] = tone;
    color[i * 3 + 2] = tone * (1 - cool);
  }
  geometry.setAttribute('color', new BufferAttribute(color, 3));
  return geometry;
}

/** Where wheels have gone over the farmyard before the picture was taken, as [x, z]. */
const TRACKS: [number, number][][] = [
  [
    [-19, -5.2],
    [-12, -2.6],
    [-6.5, 0.4],
    [-1.5, 4.6],
    [2, 9],
  ],
  [
    [-20, 3.2],
    [-12, 1.9],
    [-6.4, -1.9],
    [-3.4, -6.6],
    [-2.6, -12],
  ],
];
/**
 * Ruts that stand up from the floor: a lip on either side where the earth was pushed out, and the
 * print of the lugs between them. Built and not painted, so that a low sun can rake over them.
 */
function rutGeometry() {
  const at: number[] = [],
    uv: number[] = [],
    paint: number[] = [],
    index: number[] = [];
  const COLUMNS = 46,
    HALF = 0.62;
  for (const [n, track] of TRACKS.entries()) {
    const curve = new CatmullRomCurve3(track.map(([x, z]) => new Vector3(x, 0, z)));
    const long = curve.getLength(),
      rows = Math.round(long / 0.034);
    for (const wheel of [-1, 1]) {
      const first = at.length / 3;
      for (let i = 0; i <= rows; i++) {
        const t = i / rows,
          p = curve.getPointAt(t),
          along = curve.getTangentAt(t);
        for (let j = 0; j <= COLUMNS; j++) {
          const v = (j / COLUMNS) * 2 - 1,
            out = wheel * 1.05 + v * HALF;
          const [x, z] = [p.x - along.z * out, p.z + along.x * out];
          const rough = noise(x * 2.3 + n * 9, z * 2.3),
            crumb = noise(x * 12, z * 12 + 5),
            // Dry earth breaks: it stands in lumps with cracks between them, not in waves.
            cell = Math.abs(noise(x * 8.5 + 3, z * 8.5) - 0.5) * 2,
            broken = Math.min(1, cell * 3.2) * 0.7 + 0.5 * noise(x * 27, z * 27);
          // Not every wheel pressed as hard all the way.
          const deep = 0.5 + 0.5 * noise(t * 9 + n * 5 + wheel, 3);
          const side = Math.abs(v),
            lip = Math.exp(-(((side - 0.7) / 0.13) ** 2));
          // A tractor's bars take turns left and right of the middle and lean back from it. Each
          // has cut a clean slot; what stands between them is what it left.
          const turn = (t * long) / 0.42 - side * 0.8 + (v < 0 ? 0 : 0.5);
          const lug = MathUtils.smoothstep(
            Math.abs(turn - Math.floor(turn) - 0.5) * 2 + (crumb - 0.5) * 0.16,
            0.42,
            0.52,
          );
          const bed = side < 0.58 ? 1 : 0;
          const edge = MathUtils.smoothstep(1 - side, 0, 0.12);
          at.push(
            x,
            -0.012 +
              edge * 0.02 +
              lip * deep * (0.02 + 0.05 * rough + 0.075 * broken) +
              // What stands between two slots has dried and crumbles along its edges.
              bed * lug * deep * (0.034 + 0.03 * Math.min(1, broken)) +
              bed * 0.012 * noise(x * 21, z * 21 + 9),
            z,
          );
          uv.push(x / 5, z / 5);
          const tone =
            0.9 +
            0.2 * noise(x * 0.16 + 9, z * 0.2) +
            lip * deep * (0.34 * Math.min(1, broken) - 0.14) +
            bed * lug * deep * (0.42 * Math.min(1, broken) - 0.2) -
            bed * (1 - lug * 0.75) * deep * 0.5;
          // Down in it the earth is still damp: browner than what the sun has dried.
          paint.push(tone, tone * (1 - bed * deep * 0.12), tone * (1 - bed * deep * 0.16));
          if (i < rows && j < COLUMNS) {
            const a = first + i * (COLUMNS + 1) + j,
              b = a + COLUMNS + 1;
            index.push(a, a + 1, b, a + 1, b + 1, b);
          }
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(paint, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const LAND = { width: 420, depth: 210 };
function landHeight(x: number, z: number) {
  const away = EDGE - z;
  const rise = Math.max(0, away - 26) / 170;
  const near = noise(x * 0.018 + 3, z * 0.022) * 0.9 + noise(x * 0.041, z * 0.05 + 8) * 0.35;
  return -0.12 + rise ** 1.15 * (9 + near * 25);
}

const fieldsCache = new Map<boolean, CanvasTexture>();
/** Patchwork fields with crop rows and hedges, seen across the hills. */
function fieldTexture(rich: boolean) {
  const cached = fieldsCache.get(rich);
  if (cached) return cached;
  const w = 2048,
    h = 1024,
    scale = rich ? 1 : 0.5,
    canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d')!;
  if (scale !== 1) ctx.scale(scale, scale);
  const rng = new Random(316);
  ctx.fillStyle = '#5f9a3f';
  ctx.fillRect(0, 0, w, h);
  const crops = [
    ['#86c04b', '#79b343'],
    ['#a7cc52', '#99bf49'],
    ['#efcb5b', '#e2ba4a'],
    ['#6eae47', '#63a240'],
    ['#d9b04f', '#cba144'],
    ['#93c85a', '#86bb50'],
    ['#7ab553', '#6fa94a'],
  ];
  // Rows of fields, each cut at different places; the canvas bottom is the near side.
  let y = h;
  for (let row = 0; y > 0; row++) {
    const tall = 118 - row * 3 + rng.next() * 40;
    let x = -rng.next() * 200;
    while (x < w) {
      const wide = 150 + rng.next() * 190;
      const [light, dark] = crops[Math.floor(rng.next() * crops.length)];
      const skew = (rng.next() - 0.5) * 26;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + 5, y - 5);
      ctx.lineTo(x + wide - 5, y - 5 + skew * 0.3);
      ctx.lineTo(x + wide - 5 + skew, y - tall + 5);
      ctx.lineTo(x + 5 + skew, y - tall + 5);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = light;
      ctx.fillRect(x - 40, y - tall - 20, wide + 80, tall + 40);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 5;
      const lean = (rng.next() - 0.5) * 1.6;
      for (let i = -200; i < wide + 200; i += 13) {
        ctx.beginPath();
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i + lean * tall, y - tall);
        ctx.stroke();
      }
      ctx.restore();
      x += wide;
    }
    y -= tall;
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = rich ? 8 : 2;
  fieldsCache.set(rich, texture);
  return texture;
}

function landGeometry() {
  const { width, depth } = LAND;
  const geometry = new PlaneGeometry(width, depth, 70, 42).rotateX(-Math.PI / 2);
  geometry.translate(0, 0, EDGE - depth / 2);
  const at = geometry.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, landHeight(at.getX(i), at.getZ(i)));
  geometry.computeVertexNormals();
  return geometry;
}

/** Trees along the hedges, thinning out toward the hills, and a few loose groups. */
function plantTrees(
  grow: ReturnType<typeof buildStage>['grow'],
  clear: (x: number, z: number) => boolean,
) {
  const rng = new Random(2207);
  let n = 0;
  for (let i = 0; i < 900 && n < TREES; i++) {
    const row = 9 + Math.floor(rng.next() ** 1.4 * 9) * 15;
    const z = EDGE - row - (rng.next() - 0.5) * 3,
      x = (rng.next() - 0.5) * (70 + row * 1.7);
    const size = rng.next(),
      pick = rng.next();
    if (noise(x * 0.07 + row, row * 0.31) < 0.44 || clear(x, z)) continue;
    n++;
    const shape =
      pick < 0.14
        ? 'pine'
        : pick < 0.3
          ? 'poplar'
          : pick < 0.5
            ? 'birch'
            : pick < 0.8
              ? 'broad'
              : 'apple';
    grow(x, z, 1.5 + size * 1.2, shape, i);
    if (pick > 0.55) grow(x + 1.8, z + 0.9, 1.1 + size * 0.7, 'bush', i + 1);
  }
}
const TREES = 84;

interface Piece {
  x: number;
  z: number;
  size: number;
  hue: string;
  high?: number;
}
const EARTH = ['#b27a42', '#9c6636', '#c48f55', '#87552f'],
  STRAW = ['#fff0bd', '#ffe08e', '#f2c566', '#d9a14d'],
  GRAVEL = ['#aaa89d', '#8d8f8b'];

/** Gravel, spread thinly over the yard. */
function gravel() {
  const rng = new Random(640);
  return Array.from({ length: 90 }, (_, i): Piece => {
    const a = rng.next() * 6.28,
      r = 1 + rng.next() ** 0.7 * 15;
    return {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r * 0.8 + 2,
      size: 0.02 + rng.next() * 0.035,
      hue: GRAVEL[i % 2],
    };
  });
}

/**
 * What the wheels broke out of the ground lies crumbled along both lips of every rut, and that is
 * where the wind leaves the straw as well: in drifts, with bare floor between them.
 */
function brokenGround() {
  const rng = new Random(88),
    bell = () => rng.next() + rng.next() + rng.next() - 1.5;
  const clods: Piece[] = [],
    crumbs: Piece[] = [],
    straw: Piece[] = [];
  TRACKS.forEach((track, n) => {
    const curve = new CatmullRomCurve3(track.map(([x, z]) => new Vector3(x, 0, z)));
    for (let i = 0; i < 1500; i++) {
      const t = rng.next(),
        lip = i % 4;
      // Here the earth was dry and broke, a metre on it was damp and held.
      if (noise(t * 17 + n * 7 + lip * 3, lip) < 0.5 + rng.next() * 0.16) continue;
      const p = curve.getPointAt(t),
        along = curve.getTangentAt(t),
        off = bell() * 0.2,
        out = (lip < 2 ? 1 : -1) * 1.05 + (lip % 2 ? 1 : -1) * 0.5 + off;
      const [x, z] = [p.x - along.z * out, p.z + along.x * out],
        near = Math.max(0, 1 - Math.abs(off) / 0.28),
        size = 0.01 + rng.next() ** 4 * 0.1 * (0.35 + 0.65 * near);
      (size > 0.036 ? clods : crumbs).push({
        x,
        z,
        size,
        high: 0.055 * near,
        hue: EARTH[Math.floor(rng.next() * 4)],
      });
    }
  });
  for (let heap = 0; heap < 34; heap++) {
    const beside = heap % 3 !== 0,
      from = clods[Math.floor(rng.next() * clods.length)];
    const [x, z] = beside
      ? [from.x + bell() * 0.4, from.z + bell() * 0.4]
      : [bell() * 14, 2 + bell() * 8];
    const way = rng.next() * 3,
      big = 0.5 + rng.next();
    for (let i = 0; i < 95 * big; i++) {
      const [a, b] = [bell() * 0.8 * big, bell() * 0.34 * big];
      straw.push({
        x: x + Math.cos(way) * a - Math.sin(way) * b,
        z: z + Math.sin(way) * a + Math.cos(way) * b,
        size: 0.08 + rng.next() ** 2 * 0.2,
        high: (beside ? 0.03 : 0) + rng.next() * 0.04 * Math.max(0, 1 - Math.abs(b) * 4),
        hue: STRAW[Math.floor(rng.next() * 4)],
      });
    }
  }
  return { clods, crumbs, straw };
}

function Pieces({
  list,
  shape,
  tumble,
  shadows,
}: {
  list: Piece[];
  shape: () => BufferGeometry;
  tumble: number;
  shadows?: boolean;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(shape, [shape]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useLayoutEffect(() => {
    const litter = mesh.current!,
      rng = new Random(640),
      object = new Object3D(),
      color = new Color();
    list.forEach(({ x, z, size, hue, high = 0 }, i) => {
      object.position.set(x, 0.006 + high, z);
      object.rotation.set(
        (rng.next() - 0.5) * tumble,
        rng.next() * 6.28,
        (rng.next() - 0.5) * tumble,
      );
      object.scale.setScalar(size);
      object.updateMatrix();
      litter.setMatrixAt(i, object.matrix);
      litter.setColorAt(i, color.set(hue).multiplyScalar(0.85 + rng.next() * 0.3));
    });
    litter.instanceMatrix.needsUpdate = true;
    litter.instanceColor!.needsUpdate = true;
    litter.computeBoundingSphere();
  }, [list, tumble]);
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, list.length]}
      castShadow={shadows}
      receiveShadow
    >
      <meshStandardMaterial roughness={0.95} vertexColors={!!geometry.attributes.color} />
    </instancedMesh>
  );
}
const KNOBS = [
  [0.7, 0.5, 0.2],
  [-0.5, 0.7, 0.45],
  [-0.75, 0.1, -0.5],
  [0.2, 0.6, -0.8],
  [0.25, 0.15, 0.95],
  [0.95, -0.1, -0.4],
  [-0.85, 0, 0.5],
].map(([x, y, z], i) => ({ to: new Vector3(x, y, z).normalize(), r: 0.96 + ((i * 7) % 5) * 0.06 }));
/** A handful of damp earth: a few round knobs grown into one, dark in the creases between them. */
function clod() {
  const ball = new IcosahedronGeometry(1, 7);
  ball.deleteAttribute('uv');
  ball.deleteAttribute('normal');
  const g = mergeVertices(ball),
    at = g.attributes.position,
    shade = new Float32Array(at.count * 3),
    way = new Vector3();
  ball.dispose();
  for (let i = 0; i < at.count; i++) {
    way.fromBufferAttribute(at, i).normalize();
    const { x, y, z } = way,
      near = Math.max(...KNOBS.map(({ to, r }) => r - way.distanceToSquared(to) * 0.42)),
      grain =
        Math.sin(x * 11 + y * 5) * Math.sin(z * 13 - y * 7) * 0.024 +
        Math.sin(x * 27 - z * 19) * Math.sin(y * 31 + z * 9) * 0.014,
      out = Math.max(0.68, near) + grain,
      light = Math.min(1, 0.5 + Math.max(0, out - 0.7) * 1.9);
    at.setXYZ(i, x * out, Math.max(-0.12, y * out * 0.66), z * out);
    shade.set([light, light * 0.97, light * 0.93], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(shade, 3));
  g.computeVertexNormals();
  return g;
}
const crumb = () => lump(1);

/** Small things on the floor that give it a crisp grain close to the camera. */
function Litter({ kind }: { kind: ArenaKind }) {
  const lies = useMemo(
    () => (kind === 'barn' ? brokenGround() : { clods: [], crumbs: gravel(), straw: [] }),
    [kind],
  );
  return (
    <group key={kind}>
      {!!lies.clods.length && <Pieces list={lies.clods} shape={clod} tumble={0.8} shadows />}
      <Pieces list={lies.crumbs} shape={crumb} tumble={1} />
      {!!lies.straw.length && <Pieces list={lies.straw} shape={stalk} tumble={0.3} />}
    </group>
  );
}

const clearTitle = (x: number, z: number) =>
  // Nothing dark or busy behind the logo and the menu: only far, small trees there.
  z > EDGE - 14 || (x < (z - 9) * 0.27 && z > EDGE - 75) || (x > -24 && x < 9 && z > EDGE - 62);
const clearFinale = (x: number, z: number) => (x > -30 && x < 20 && z > EDGE - 34) || z > EDGE - 14;

// Grass grows up to the fence and gets shorter toward the fields.
const verge: Ground = {
  at(x, z) {
    if (z > EDGE + 0.5) return null;
    const tone = noise(x * 0.3, z * 0.4) * 34;
    return [88 + tone, 128 + tone * 0.9, 50 + tone * 0.3];
  },
};

/** Where bales stand: x and z of the middle, and how far they reach either way. */
const STACKS: Record<ArenaKind, [number, number, number, number][]> = {
  barn: [
    [-13.4, -8.1, 3.6, 1.7],
    [11, -9, 3.6, 1.7],
  ],
  yard: [[11, -9, 3.6, 1.7]],
};
let dusk: CanvasTexture | undefined;
/** Light finds no way under what lies heavy on the ground: dark at its foot, soft further out. */
function duskTexture() {
  if (dusk) return dusk;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(128, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 128; x++) {
      const far = Math.hypot(
        Math.max(0, Math.abs((x - 63.5) / 63.5) - 0.62) / 0.38,
        Math.max(0, Math.abs((y - 31.5) / 31.5) - 0.42) / 0.58,
      );
      image.data[(y * 128 + x) * 4 + 3] = 255 * Math.max(0, 1 - far) ** 1.7;
    }
  ctx.putImageData(image, 0, 0);
  return (dusk = new CanvasTexture(canvas));
}
function Footing({ kind }: { kind: ArenaKind }) {
  return STACKS[kind].map(([x, z, w, d]) => (
    <mesh key={x} position={[x - 0.35, 0.014, z + 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[w * 2, d * 2]} />
      <meshBasicMaterial
        map={duskTexture()}
        color="#5a2c1c"
        transparent
        opacity={0.72}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  ));
}

/** Floor, buildings, fields, hills and trees of the title and victory pictures. */
export function StageSet({ kind, finale }: { kind: ArenaKind; finale: boolean }) {
  const rich = useQuality() === 'high';
  useWind();
  const parts = useMemo(() => {
    const { kit, grow } = buildStage(kind, finale, EDGE, landHeight);
    plantTrees(grow, finale ? clearFinale : clearTitle);
    const floorMaterial = groundMaterial({
      map: floorTexture(kind, rich),
      bed: kind === 'barn' ? 'earth' : 'concrete',
      rich,
    });
    floorMaterial.vertexColors = true;
    return {
      set: kit.build(),
      plants: kit.plants,
      floor: floorGeometry(kind),
      ruts: kind === 'barn' && !finale ? rutGeometry() : null,
      land: landGeometry(),
      floorMaterial,
      landMaterial: groundMaterial({ map: fieldTexture(rich), bed: 'land', rich }),
    };
  }, [kind, finale, rich]);
  useEffect(
    () => () => {
      for (const part of [
        parts.set,
        parts.floor,
        parts.land,
        parts.floorMaterial,
        parts.landMaterial,
      ])
        part.dispose();
      parts.ruts?.dispose();
    },
    [parts],
  );
  return (
    <>
      {parts.ruts && (
        <mesh geometry={parts.ruts} material={parts.floorMaterial} receiveShadow castShadow />
      )}
      <mesh geometry={parts.set} material={propPaint(rich)} castShadow receiveShadow />
      <mesh geometry={parts.floor} material={parts.floorMaterial} receiveShadow />
      <mesh geometry={parts.land} material={parts.landMaterial} />
      <Plants plants={parts.plants} rich={rich} shadows={false} />
      <Grass
        ground={verge}
        area={[-34, EDGE - 9, 34, EDGE + 0.4]}
        count={rich ? 4200 : 1400}
        y={-0.12}
        close
      />
      <Litter kind={kind} />
      {!finale && <Footing kind={kind} />}
    </>
  );
}
