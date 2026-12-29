import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  Vector3,
} from 'three';
import { Random } from '../sim/data';

/** What a painted solid is made of. The number reaches the shader with every corner. */
export const SURFACES = {
  plain: 0,
  wood: 1,
  painted: 2,
  straw: 3,
  stone: 4,
  metal: 5,
  tin: 6,
  leaf: 7,
} as const;
export type Surface = keyof typeof SURFACES;

const tone = new Color(),
  hsl = { h: 0, s: 0, l: 0 };
const known = new Map<string, Surface>();
/** Most props say what they are made of with their colour alone. */
export function surfaceOf(hex: string): Surface {
  let surface = known.get(hex);
  if (surface) return surface;
  const { h, s, l } = tone.set(hex).getHSL(hsl, 'srgb');
  const hue = h * 360;
  if (hue > 34 && hue < 52 && s > 0.42 && l > 0.38 && l < 0.7) surface = 'straw';
  else if (s < 0.13) surface = l < 0.4 ? 'metal' : 'stone';
  else if (hue > 12 && hue < 48 && s < 0.62 && l < 0.74) surface = 'wood';
  else if (hue > 25 && hue < 60 && l >= 0.74) surface = 'painted';
  else if (hue < 14 || hue > 345) surface = 'painted';
  else surface = 'metal';
  known.set(hex, surface);
  return surface;
}

const SIZE = 512;
/** Smooth noise that repeats after `px` by `py` cells. */
export function lattice(px: number, py: number, seed: number) {
  const rng = new Random(seed),
    dots = Float32Array.from({ length: px * py }, () => rng.next());
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = (((u % 1) + 1) % 1) * px,
      y = (((v % 1) + 1) % 1) * py;
    const [i, j] = [Math.floor(x) % px, Math.floor(y) % py],
      [k, l] = [(i + 1) % px, (j + 1) % py],
      [a, b] = [ease(x - Math.floor(x)), ease(y - Math.floor(y))];
    const low = dots[i + j * px] * (1 - a) + dots[k + j * px] * a,
      high = dots[i + l * px] * (1 - a) + dots[k + l * px] * a;
    return low * (1 - b) + high * b;
  };
}

/**
 * Round grains of many sizes, light and dark, on a square of `size` that wraps around. Noise made
 * on a lattice shows its squares as soon as light rakes over it; this has no direction at all.
 */
export function grains(size: number, count: number, low: number, high: number, seed: number) {
  const rng = new Random(seed),
    f = new Float32Array(size * size);
  for (let n = 0; n < count; n++) {
    const r = low + (high - low) * rng.next() ** 2,
      [x, y] = [rng.next() * size, rng.next() * size],
      weight = rng.next() - 0.5,
      reach = Math.ceil(r);
    for (let dy = -reach; dy <= reach; dy++)
      for (let dx = -reach; dx <= reach; dx++) {
        const [px, py] = [Math.floor(x) + dx, Math.floor(y) + dy],
          out = 1 - ((px - x) ** 2 + (py - y) ** 2) / (r * r);
        if (out > 0) f[(py & (size - 1)) * size + (px & (size - 1))] += weight * out * out;
      }
  }
  let sum = 0;
  for (const value of f) sum += value * value;
  const wide = 4.4 * Math.sqrt(sum / f.length);
  return f.map((value) => Math.min(1, Math.max(0, 0.5 + value / wide)));
}

const details = new Map<boolean, DataTexture>();
/**
 * Four seamless reliefs in one picture, two metres wide: timber grain, straw, mineral and worn
 * metal. The shader reads one of them for both the tint and the bumps.
 */
export function detailTexture(rich = true) {
  let detail = details.get(rich);
  if (detail) return detail;
  const size = rich ? SIZE : SIZE / 2;
  const scale = size / SIZE;
  const pixels = new Uint8Array(size * size * 4);
  const fine = lattice(8, 128, 3),
    fibre = lattice(16, 256, 5),
    warp = lattice(4, 6, 7),
    blotch = lattice(9, 9, 11),
    mottle = lattice(31, 31, 13),
    grit = grains(size, Math.round(30000 * scale * scale), Math.max(1, 1.6 * scale), 6 * scale, 17),
    lumps = grains(size, Math.round(2600 * scale * scale), 5 * scale, 22 * scale, 18),
    scratch = lattice(6, 220, 19);
  // Straw is laid stalk by stalk: every stalk covers what is under it, lit along its back.
  const straw = new Float32Array(size * size).fill(0.12),
    rng = new Random(29);
  const stalks = Math.round(5200 * scale * scale);
  for (let n = 0; n < stalks; n++) {
    const [x, y] = [rng.next() * size, rng.next() * size],
      long = (26 + rng.next() * 74) * scale,
      lean = (rng.next() - 0.5) * (rng.next() < 0.2 ? 2.4 : 0.62),
      wide = (1.1 + rng.next() * 1.5) * scale,
      depth = 0.25 + 0.75 * (n / stalks),
      shade = 0.62 + rng.next() * 0.38;
    for (let s = 0; s < long; s += 0.8)
      for (let w = -wide; w <= wide; w += 0.8) {
        const px = Math.floor(x + s * Math.cos(lean) - w * Math.sin(lean)) & (size - 1),
          py = Math.floor(y + s * Math.sin(lean) + w * Math.cos(lean)) & (size - 1);
        straw[py * size + px] = depth * shade * (1 - 0.55 * Math.abs(w / wide) ** 2);
      }
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [u, v] = [x / size, y / size],
        i = (y * size + x) * 4;
      const bend = warp(u, v) * 0.12;
      const rings = 0.5 + 0.5 * Math.sin((v + bend) * Math.PI * 2 * 14);
      const crack = Math.max(0, fibre(u, v + bend * 0.3) - 0.8) * 3.4;
      const wood = 0.3 * rings + 0.42 * fine(u, v + bend) + 0.32 * fibre(u, v + bend) - crack;
      const rough = 0.34 * blotch(u, v) + 0.33 * lumps[y * size + x] + 0.33 * grit[y * size + x];
      const pit = Math.max(0, 0.24 - lumps[x * size + y]) * 1.5;
      const wear = 0.55 * blotch(v, u) + 0.25 * scratch(u, v) + 0.2 * mottle(u + 0.5, v);
      [wood, straw[y * size + x], rough - pit, wear].forEach((value, k) => {
        pixels[i + k] = Math.min(255, Math.max(0, value * 255));
      });
    }
  detail = new DataTexture(pixels, size, size, RGBAFormat);
  detail.wrapS = detail.wrapT = RepeatWrapping;
  detail.minFilter = LinearMipmapLinearFilter;
  detail.magFilter = LinearFilter;
  detail.generateMipmaps = true;
  detail.anisotropy = rich ? 8 : 2;
  detail.needsUpdate = true;
  details.set(rich, detail);
  return detail;
}

const vertexHead = /* glsl */ `
  attribute vec4 aDetail;
  attribute vec4 aEdge;
  varying vec2 vDetail;
  varying vec4 vEdge;
  varying vec3 vPlaceW;
  flat varying float vSurface;
  flat varying float vSeed;`;
const vertexBody = /* glsl */ `
  vDetail = aDetail.xy;
  vSurface = aDetail.z;
  vSeed = aDetail.w;
  vEdge = aEdge;
  vPlaceW = (modelMatrix * vec4(transformed, 1.0)).xyz;`;
const fragmentHead = /* glsl */ `
  uniform sampler2D uDetail;
  varying vec2 vDetail;
  varying vec4 vEdge;
  varying vec3 vPlaceW;
  flat varying float vSurface;
  flat varying float vSeed;
  float surfaceRelief = 0.0;
  // Bumps as fine as a pixel need their slope pixel by pixel, not by blocks of four.
  vec2 surfaceSlope = vec2(0.0);
  float surfaceGloss = 0.0;
  bool isSurface(float id) { return abs(vSurface - id) < 0.5; }
  vec4 reliefMask() {
    if (isSurface(1.0) || isSurface(2.0)) return vec4(1.0, 0.0, 0.0, 0.0);
    if (isSurface(3.0)) return vec4(0.0, 1.0, 0.0, 0.0);
    if (isSurface(4.0) || isSurface(7.0)) return vec4(0.0, 0.0, 1.0, 0.0);
    return vec4(0.0, 0.0, 0.0, 1.0);
  }
  vec2 reliefPlace() {
    vec2 shift = vec2(vSeed * 7.31, vSeed * 3.17);
    if (isSurface(3.0)) return vDetail * 0.72 + shift;
    if (isSurface(4.0) || isSurface(7.0)) return vDetail * 0.42 + shift;
    return vDetail * 0.5 + shift;
  }`;
/** Tints the paint: grain and gaps, flaking, stalks, stains and worn edges. */
const tint = /* glsl */ `
  {
    vec2 at = reliefPlace();
    vec4 mask = reliefMask();
    vec4 near4 = texture2D(uDetail, at);
    vec4 wide4 = texture2D(uDetail, at * 0.23 + 0.37);
    float grain = dot(near4, mask);
    #ifdef RICH_SURFACE
      vec2 along = dFdx(at), down = dFdy(at);
      vec2 climb = vec2(
        dot(textureGrad(uDetail, at + along, along, down), mask),
        dot(textureGrad(uDetail, at + down, along, down), mask)) - grain;
    #else
      vec2 climb = vec2(0.0);
    #endif
    float broad = wide4.b;
    vec3 base = diffuseColor.rgb;
    // How close the nearest rim of a board or block is, in metres.
    vec2 toRim = vEdge.zw - abs(vEdge.xy);
    float rim = vEdge.z > 0.0 ? min(toRim.x, toRim.y) : 1.0;
    float worn = smoothstep(0.075, 0.0, rim - (near4.b - 0.45) * 0.07);
    if (isSurface(1.0)) {
      base *= mix(vec3(0.56, 0.5, 0.47), vec3(1.16, 1.13, 1.06), smoothstep(0.12, 0.88, grain));
      base = mix(base, base * vec3(0.86, 0.9, 0.96) + 0.018, smoothstep(0.45, 0.75, broad));
      base = mix(base, min(base * 1.5 + 0.05, vec3(1.0)), worn * 0.42);
      surfaceSlope = climb * 0.022;
    } else if (isSurface(2.0)) {
      base *= mix(0.8, 1.08, smoothstep(0.15, 0.8, grain));
      base *= mix(0.86, 1.07, broad);
      // Old paint lets go along the grain, first at the rims.
      float flake = smoothstep(0.6, 0.7, broad * 0.62 + (1.0 - grain) * 0.34 + worn * 0.26);
      vec3 bare = mix(vec3(0.21, 0.13, 0.075), vec3(0.46, 0.33, 0.2), grain);
      base = mix(base, bare, flake * 0.82);
      surfaceSlope = climb * 0.012;
      surfaceGloss = 0.22 * (1.0 - flake);
    } else if (isSurface(3.0)) {
      // Stalks over tufts of stalks, so it is straw from across the yard as well.
      #ifdef RICH_SURFACE
        float tuft = textureGrad(uDetail, at * 0.4 + 0.21, along * 0.4, down * 0.4).g;
      #else
        float tuft = texture2D(uDetail, at * 0.4 + 0.21).g;
      #endif
      float stalks = grain * 0.6 + tuft * 0.4;
      vec3 under = base * vec3(0.4, 0.31, 0.22);
      base = mix(under, base * vec3(1.2, 1.17, 1.02), smoothstep(0.16, 0.66, stalks));
      base *= mix(0.9, 1.08, smoothstep(0.35, 0.7, tuft));
      base = mix(base, base * vec3(0.9, 1.0, 0.72), smoothstep(0.6, 0.8, broad) * 0.5);
      base = mix(base, min(base * 1.25 + 0.03, vec3(1.0)), worn * 0.4);
      surfaceSlope = climb * 0.03;
    } else if (isSurface(4.0)) {
      base *= mix(0.74, 1.14, smoothstep(0.18, 0.72, grain));
      base *= mix(vec3(0.84, 0.87, 0.9), vec3(1.07, 1.05, 1.0), broad);
      base = mix(base, min(base * 1.24 + 0.03, vec3(1.0)), worn * 0.5);
      surfaceSlope = climb * 0.026;
    } else if (isSurface(5.0) || isSurface(6.0)) {
      base *= mix(0.86, 1.08, smoothstep(0.25, 0.7, grain));
      float rust = smoothstep(0.62, 0.78, wide4.a * 0.75 + near4.b * 0.3 + worn * 0.17);
      vec3 oxide = mix(vec3(0.17, 0.066, 0.03), vec3(0.4, 0.17, 0.065), near4.b);
      base = mix(base, oxide, rust * 0.62);
      base = mix(base, min(base * 1.35 + 0.05, vec3(1.0)), worn * (1.0 - rust) * 0.4);
      surfaceRelief = -rust * 0.006;
      surfaceGloss = 0.42 * (1.0 - rust);
      if (isSurface(6.0)) {
        // Folded sheet: standing ribs that run down the slope, with drips under the seams.
        float fold = abs(fract(vDetail.y / 0.42) - 0.5) * 2.0;
        float rib = smoothstep(0.8, 0.94, fold);
        base *= mix(1.0, 1.16, rib) * mix(1.0, 0.82, smoothstep(0.66, 0.8, fold) * (1.0 - rib));
        surfaceRelief += rib * 0.045;
      }
    } else if (isSurface(7.0)) {
      base *= mix(0.8, 1.16, near4.b);
    } else {
      base *= mix(0.95, 1.03, near4.b);
    }
    // Dirt settles where two blocks meet.
    if (vEdge.z > 0.0) base *= mix(0.72, 1.0, smoothstep(-0.004, 0.03, rim));
    diffuseColor.rgb = base;
  }`;
const relief = /* glsl */ `
  #include <normal_fragment_maps>
  {
    vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
    // The finest bumps fade before they turn to noise in the distance.
    float pixel = max(length(px), length(py));
    float keep = 1.0 - smoothstep(0.012, 0.075, pixel);
    if (keep > 0.0) {
      vec2 lean = (vec2(dFdx(surfaceRelief), dFdy(surfaceRelief)) + surfaceSlope) * keep;
      vec3 across = cross(-py, normal), down = cross(normal, -px);
      float det = dot(-px, across);
      vec3 pull = sign(det) * (lean.x * across + lean.y * down);
      normal = normalize(abs(det) * normal - pull);
    }
  }`;

/**
 * Paint for everything a `PropKit` builds: vertex colours, with the grain, wear and relief of what
 * the part is made of. On low quality the tint stays, and only the light gets simpler.
 */
export function propMaterial(rich: boolean) {
  const material = rich
    ? new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })
    : new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = { value: detailTexture(rich) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${vertexHead}`)
      .replace('#include <project_vertex>', `${vertexBody}\n#include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${rich ? '#define RICH_SURFACE' : ''}${fragmentHead}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>${tint}`);
    if (rich)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_maps>', relief)
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = clamp(roughness - surfaceGloss, 0.2, 1.0);',
        );
  };
  material.customProgramCacheKey = () => `props${rich}`;
  return material;
}

const kept = new Map<boolean, ReturnType<typeof propMaterial>>();
/** The shared instance: all scenery looks alike and costs one shader. */
export function propPaint(rich: boolean) {
  let material = kept.get(rich);
  if (!material) kept.set(rich, (material = propMaterial(rich)));
  return material;
}

const span = new Vector3();
/** Lays the relief over a triangle in part space, its grain along `axis`. */
export function detailPlace(p: Vector3, n: Vector3, axis: number): [number, number] {
  const face = span.set(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z));
  const out = face.x > face.y && face.x > face.z ? 0 : face.y > face.z ? 1 : 2;
  const value = [p.x, p.y, p.z];
  const first = out === axis ? (axis + 1) % 3 : axis,
    second = 3 - out - first;
  return [value[first], value[second]];
}
