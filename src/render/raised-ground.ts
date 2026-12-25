import { BufferAttribute, BufferGeometry, Vector2, Vector4 } from 'three';
import type { Arena } from '../sim/data';

// From the seat of a machine a painted rut is only paint. Here the floor is a net that is laid over
// the painting of its heights and pulled along with the driver: fine around the wheels, and twice
// as coarse with every step outward.

/** Metres between two knots of the finest net. */
const FINEST = 0.07;
/** Knots along the side of each net. A multiple of four, so that every net fits into the next. */
const KNOTS = 128;
const NETS = 5;
/** Coarser nets reach a little way in under the finer one, so that no gap opens between them. */
const UNDER = 3;
/** How many slippery or torn patches can lie flat in it. */
export const FLATS = 12;

/**
 * Every corner holds its column, its net and its row. The shader makes a place of them. The finest
 * net lies under the driver, the `far` ones round about.
 */
export function groundNet(far: boolean) {
  const at: number[] = [],
    index: number[] = [],
    half = KNOTS / 2;
  for (let net = far ? 1 : 0; net < (far ? NETS : 1); net++) {
    const first = at.length / 3,
      hole = net ? half / 2 - UNDER : 0;
    for (let z = -half; z <= half; z++) for (let x = -half; x <= half; x++) at.push(x, net, z);
    for (let z = -half; z < half; z++)
      for (let x = -half; x < half; x++) {
        if (x >= -hole && x < hole && z >= -hole && z < hole) continue;
        const a = first + (z + half) * (KNOTS + 1) + x + half,
          b = a + KNOTS + 1;
        // Turned from square to square, so that no slope is combed one way.
        if ((x + z) & 1) index.push(a, b, a + 1, a + 1, b, b + 1);
        else index.push(a, b, b + 1, a, b + 1, a + 1);
      }
  }
  const geometry = new BufferGeometry(),
    corners = at.length / 3;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  const up = new Float32Array(corners * 3);
  for (let i = 0; i < corners; i++) up[i * 3 + 1] = 1;
  geometry.setAttribute('normal', new BufferAttribute(up, 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(corners * 2), 2));
  geometry.setIndex(index);
  return geometry;
}

/** Where the middle of the net is, and what has to stay level in it. */
export function raisedUniforms(arena: Arena) {
  const flats = (arena.surfaces ?? [])
    .slice(0, FLATS)
    .map(({ x, z, w, d }) => new Vector4(x, z, w / 2, d / 2));
  while (flats.length < FLATS) flats.push(new Vector4(-999, -999, 0, 0));
  return { uMiddle: { value: new Vector2() }, uFlats: { value: flats } };
}

/** Metres between the deepest rut and the highest rim, as the painting of the height counts them. */
export const DEEP = 0.26;

/** Needs `uLay` and `uSize`: the painting of the heights, and how many metres it covers. */
export const raisedHead = /* glsl */ `
  uniform sampler2D uLay;
  uniform vec2 uSize;
  uniform vec2 uMiddle;
  uniform vec4 uFlats[${FLATS}];
  float raisedAt(vec2 p, float cell) {
    vec2 uv = vec2(p.x / uSize.x, 1.0 - p.y / uSize.y);
    float texel = uSize.x / float(textureSize(uLay, 0).x);
    float high = (textureLod(uLay, uv, max(0.0, log2(cell / texel))).r - 0.502) * ${DEEP.toFixed(2)};
    // Whatever lies on the floor lies level, and at its edges it meets the land.
    float level = 1.0;
    for (int i = 0; i < ${FLATS}; i++) {
      vec2 off = max(abs(p - uFlats[i].xy) - uFlats[i].zw, 0.0);
      level = min(level, smoothstep(0.0, 0.7, length(off)));
    }
    vec2 rim = min(p, uSize - p);
    level *= smoothstep(0.0, 0.5, min(rim.x, rim.y));
    return min(high, 0.075) * level;
  }`;
export const raisedPlace = /* glsl */ `
    float cell = ${FINEST.toFixed(3)} * exp2(position.y);
    // It moves in steps of two knots, or the ground would crawl under the wheels.
    vec2 knot = position.xz + floor(uMiddle / (cell * 2.0)) * 2.0;
    vec2 off = abs(knot * cell - uMiddle) / (cell * ${(KNOTS / 2).toFixed(1)});
    // Toward its rim every other knot slides onto its neighbour, until it is the next net.
    float blend = smoothstep(0.72, 0.94, max(off.x, off.y));
    knot -= mod(knot, 2.0) * blend;
    vec2 spot = clamp(knot * cell, vec2(0.0), uSize);
    float high = mix(raisedAt(spot, cell), raisedAt(spot, cell * 2.0), blend);
    // Where two nets overlap the finer one is on top.
    vec3 transformed = vec3(spot.x, high - 0.004 * position.y, spot.y);`;
