import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MathUtils,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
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

const RANGES: Record<ArenaKind, Range[]> = { barn: FARM, yard: TOWN };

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
  // The summit stays whole; below it a few broad spurs run down between hollows.
  const cut = Math.max(0, top) * (1 - top * 0.45),
    size = stride / 56;
  top += cut * (crest(x / (23 * size) + 3, z / (23 * size)) - 0.72) * 0.52;
  const t = MathUtils.clamp((Math.hypot(x, z) - from) / (to - from), 0, 1);
  return Math.max(top, 0.05) * Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.5);
}

/** Both ranges as one mesh. `aRock` is the height from 0 to about 1 and the number of the range. */
export function mountainGeometry(kind: ArenaKind) {
  const at: number[] = [],
    normal: number[] = [],
    rock: number[] = [],
    index: number[] = [];
  const n = new Vector3();
  RANGES[kind].forEach((range, layer) => {
    const { from, to, rise } = range,
      [around, rows] = [760, 30],
      first = rock.length / 2;
    const standing = peaks(range);
    for (let i = 0; i < around; i++)
      for (let k = 0; k <= rows; k++) {
        const a = (i / around) * Math.PI * 2,
          r = from + (to - from) * (k / rows);
        const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
        const near = standing.filter((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < p.reach ** 2);
        const e = 1.1,
          here = height(range, near, x, z);
        n.set(
          (here - height(range, near, x + e, z)) * rise,
          e,
          (here - height(range, near, x, z + e)) * rise,
        ).normalize();
        at.push(x, here * rise - 1, z);
        normal.push(n.x, n.y, n.z);
        rock.push(here, layer);
        if (k === rows) continue;
        const [here0, there] = [
          first + i * (rows + 1) + k,
          first + ((i + 1) % around) * (rows + 1) + k,
        ];
        index.push(here0, here0 + 1, there, there, here0 + 1, there + 1);
      }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('aRock', new Float32BufferAttribute(rock, 2));
  geometry.setIndex(index);
  return geometry;
}

const vertexShader = /* glsl */ `
  attribute vec2 aRock;
  varying vec2 vRock;
  varying vec3 vAt;
  varying vec3 vN;
  void main() {
    vRock = aRock;
    vAt = position;
    vN = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const fragmentShader = /* glsl */ `
  uniform vec3 uLit[2];
  uniform vec3 uShade[2];
  uniform vec3 uGreen[2];
  uniform vec3 uHaze;
  uniform vec2 uVeil;
  uniform vec2 uSnow;
  varying vec2 vRock;
  varying vec3 vAt;
  varying vec3 vN;
  float spot(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(spot(i), spot(i + vec2(1.0, 0.0)), f.x),
      mix(spot(i + vec2(0.0, 1.0)), spot(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // The edge of a brush stroke: crisp, whatever the distance.
  float stroke(float at, float value) {
    float soft = max(fwidth(value) * 1.2, 0.012);
    return smoothstep(at - soft, at + soft, value);
  }
  void main() {
    bool front = vRock.y > 0.5;
    vec3 lit = front ? uLit[1] : uLit[0], shade = front ? uShade[1] : uShade[0];
    vec3 green = front ? uGreen[1] : uGreen[0];
    float high = vRock.x;
    vec3 n = normalize(vN);
    // Along the slope and up it, as the eye sees them from the middle of the country.
    vec2 wall = vec2(atan(vAt.z, vAt.x) * 200.0, vAt.y);
    float ragged = noise(wall / vec2(5.0, 9.0)) * 0.6 + noise(wall / vec2(1.9, 3.4) + 7.0) * 0.4;
    // Lit from the side, or they would have no form: three clean tones, cut with a palette knife.
    // Gullies run down every wall and give it ribs, each with a side in the sun.
    float rib = noise(vec2(wall.x / 8.0 + wall.y * 0.09, wall.y / 34.0 + 2.0)) * 0.65
      + noise(vec2(wall.x / 3.4 - wall.y * 0.06, wall.y / 17.0 + 8.0)) * 0.35 - 0.5;
    float light = dot(n, normalize(vec3(-0.8, 0.42, -0.24))) + (ragged - 0.5) * 0.14 + rib * 0.62;
    float day = stroke(0.2, light);
    vec3 half0 = mix(shade, lit, 0.42);
    vec3 color = mix(mix(shade, half0, stroke(0.02, light)), lit, day);
    color = mix(color, lit * 1.12 + 0.015, stroke(0.52, light));
    // A few ledges of darker stone lie across it, tilted like the rest of the land.
    float ledge = noise(vec2(wall.x / 26.0 + 7.0, (wall.y + wall.x * 0.1) / 4.2));
    color *= 1.0 - 0.13 * stroke(0.64, ledge) * (0.4 + 0.6 * day);
    // Woods climb as far as it is neither high nor steep, and end in single trees.
    float wooded = stroke(0.12, n.y * 0.5 - high + (ragged - 0.5) * 0.4);
    color = mix(color, green * (0.66 + 0.5 * day), wooded * 0.86);
    // Snow keeps to the shelves and the shade, and runs down the hollows in tongues.
    float line = front ? uSnow.y : uSnow.x;
    float tongue = noise(vec2(wall.x / 7.5 + 3.0, wall.y / 26.0)) - 0.5;
    float lies = stroke(line, high + tongue * 0.3 - rib * 0.34 + (ragged - 0.5) * 0.1 + (n.y - 0.45) * 0.12);
    vec3 snow = mix(vec3(0.33, 0.51, 0.86), vec3(0.6, 0.74, 0.97), stroke(0.0, light));
    snow = mix(snow, vec3(1.0, 0.95, 0.86), stroke(0.16, light));
    color = mix(color, snow, lies);
    float veil = (front ? uVeil.y : uVeil.x) + max(0.0, 1.0 - high * 2.4) * 0.5;
    gl_FragColor = vec4(mix(color, uHaze, min(0.95, veil)), 1.0);
    #include <colorspace_fragment>
  }`;

/**
 * All their light is painted in: a warm side and a cool one, snow in the hollows, woods at the
 * feet, and haze between the ranges.
 */
export function mountainMaterial(kind: ArenaKind) {
  const [far, front] = RANGES[kind];
  const both = (pick: (range: Range) => string) => ({
    value: [new Color(pick(far)), new Color(pick(front))],
  });
  return new ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: DoubleSide,
    toneMapped: false,
    uniforms: {
      uLit: both((range) => range.lit),
      uShade: both((range) => range.shade),
      uGreen: both((range) => range.green),
      // Air this thick has the colour of the sky behind it.
      uHaze: { value: new Color(kind === 'barn' ? '#a4cdee' : '#d3d3e0') },
      uVeil: { value: new Vector2(far.haze, front.haze) },
      uSnow: { value: new Vector2(far.snow, front.snow) },
    },
  });
}
