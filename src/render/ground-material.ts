import {
  type CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
} from 'three';
import { Random } from '../sim/data';
import { DEEP, raisedHead, raisedPlace, type raisedUniforms } from './raised-ground';
import { sunlight } from './sunlight';
import { detailTexture, grains, lattice } from './surface-paint';

// The paintings of floor and land say what is where. Close to the ground they run out of detail:
// here every kind of ground gets its own relief, which light can rake over.

const SIZE = 512;
/** Metres that one copy of the relief covers. */
const TILE = 2.8;

type Field = Float32Array;
const field = (size: number, value: number) => new Float32Array(size * size).fill(value);

/** Drops a rounded stone on a field that wraps around. */
function stone(
  f: Field,
  size: number,
  x: number,
  y: number,
  r: number,
  squash: number,
  turn: number,
  top: number,
) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)],
    reach = Math.ceil(r);
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++) {
      const u = (dx * c + dy * s) / r,
        v = (dy * c - dx * s) / (r * squash);
      // Flat on top, steep at the side: a pebble, not a ball.
      const out = u * u * u * u + v * v * v * v + u * u * v * v;
      if (out >= 1) continue;
      const i = ((y + dy) & (size - 1)) * size + ((x + dx) & (size - 1));
      f[i] = Math.max(f[i], top * (0.35 + 0.65 * Math.sqrt(1 - out)));
    }
}
function pebbles(
  size: number,
  count: number,
  low: number,
  high: number,
  seed: number,
  bed: number,
) {
  const f = field(size, bed),
    rng = new Random(seed);
  const scale = size / SIZE;
  const total = Math.max(1, Math.round(count * scale * scale));
  for (let n = 0; n < total; n++) {
    // Small ones first, so that the large ones lie on top.
    const r = (low + (high - low) * (n / total) ** 2.2 * (0.7 + rng.next() * 0.5)) * scale;
    stone(
      f,
      size,
      Math.floor(rng.next() * size),
      Math.floor(rng.next() * size),
      r,
      0.6 + rng.next() * 0.4,
      rng.next() * 3.14,
      0.45 + rng.next() * 0.55,
    );
  }
  return f;
}
/** A mown lawn from above: blade over blade, dark between the tufts. */
function turf(size: number) {
  const f = field(size, 0.06),
    rng = new Random(61),
    clump = lattice(7, 7, 67);
  const scale = size / SIZE;
  const total = Math.round(9000 * scale * scale);
  for (let n = 0; n < total; n++) {
    const [x, y] = [rng.next() * size, rng.next() * size],
      tuft = clump(x / size, y / size),
      long = (10 + rng.next() * 22) * scale,
      turn = tuft * 9 + rng.next() * 2.2,
      tip = (0.3 + 0.7 * (n / total)) * (0.55 + tuft * 0.6);
    for (let s = 0; s < long; s += 0.7) {
      const t = s / long,
        half = 1.7 * scale * (1 - t);
      for (let w = -half; w <= half; w += 0.8) {
        const px = Math.floor(x + s * Math.cos(turn) - w * Math.sin(turn)) & (size - 1),
          py = Math.floor(y + s * Math.sin(turn) + w * Math.cos(turn)) & (size - 1);
        f[py * size + px] = tip * (0.35 + 0.65 * t);
      }
    }
  }
  return f;
}

const reliefs = new Map<boolean, DataTexture>();
/** Trodden earth, poured concrete, loose stones and lawn, one in each channel. */
function groundRelief(rich: boolean) {
  let relief = reliefs.get(rich);
  if (relief) return relief;
  const size = rich ? SIZE : SIZE / 2;
  const scale = size / SIZE;
  const pixels = new Uint8Array(size * size * 4);
  const lump = lattice(12, 12, 5),
    crumb = grains(size, Math.round(5200 * scale * scale), 4 * scale, 15 * scale, 7),
    grit = grains(
      size,
      Math.round(36000 * scale * scale),
      Math.max(1, 1.4 * scale),
      4.4 * scale,
      9,
    ),
    swell = lattice(5, 5, 21),
    pore = grains(size, Math.round(9000 * scale * scale), 2 * scale, 8 * scale, 23),
    sweep = lattice(3, 40, 25);
  const loose = pebbles(size, 190, 3, 11, 31, 0),
    gravel = pebbles(size, 4200, 5, 17, 33, 0.08),
    lawn = turf(size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [u, v] = [x / size, y / size],
        i = y * size + x,
        j = x * size + y;
      const clods = Math.max(0, lump(u, v) * 0.6 + crumb[i] * 0.4 - 0.42) * 1.5;
      const earth = 0.2 + 0.24 * crumb[j] + 0.2 * grit[i] + clods * 0.5;
      const poured =
        0.44 + 0.24 * grit[j] + 0.2 * swell(u, v) + 0.16 * sweep(u + swell(v, u) * 0.2, v);
      const hole = Math.max(0, 0.2 - pore[i]) * 2.6;
      [Math.max(earth, loose[i] * 0.95), poured - hole, gravel[i], lawn[i]].forEach((value, k) => {
        pixels[i * 4 + k] = Math.min(255, Math.max(0, value * 255));
      });
    }
  relief = new DataTexture(pixels, size, size, RGBAFormat);
  relief.wrapS = relief.wrapT = RepeatWrapping;
  relief.minFilter = LinearMipmapLinearFilter;
  relief.magFilter = LinearFilter;
  relief.generateMipmaps = true;
  relief.anisotropy = rich ? 8 : 2;
  relief.needsUpdate = true;
  reliefs.set(rich, relief);
  return relief;
}

const head = /* glsl */ `
  uniform sampler2D uRelief;
  uniform sampler2D uStraw;
  uniform sampler2D uMatter;
  uniform sampler2D uLay;
  uniform vec2 uSize;
  vec2 groundLean = vec2(0.0);
  varying vec3 vPlaceW;
  /** The place that is looked at, once the ground has been given its depth. */
  vec3 groundPlace = vec3(0.0);
  vec2 groundUv = vec2(0.0), groundDx = vec2(0.0), groundDy = vec2(0.0);
  float groundGloss = 0.0;
  /** Two scales, turned against each other, so that no copy shows. */
  vec4 reliefAt(vec2 p) {
    vec4 small = texture2D(uRelief, p / ${TILE.toFixed(2)});
    #ifdef RICH_GROUND
      vec4 large = texture2D(uRelief, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / ${(TILE * 2.6).toFixed(2)} + 0.31);
      return small * 0.68 + large * 0.32;
    #else
      return small;
    #endif
  }
  /** Earth, concrete, stones and lawn, then straw and tarmac: how much of each lies here. */
  vec4 groundKind = vec4(0.0);
  vec2 groundCover = vec2(0.0);
  /** Metres that the ground stands up at a place, for the light to rake over. */
  float groundRise(vec2 p) {
    vec4 h = reliefAt(p);
    float chip = texture2D(uRelief, p / 0.92 + 0.17).b;
    float rise = h.r * 0.026 * groundKind.x + h.g * 0.01 * groundKind.y + chip * 0.0032 * groundCover.y;
    rise = mix(rise, h.b * 0.055, groundKind.z);
    rise = mix(rise, h.a * 0.05, groundKind.w);
    float stalk = texture2D(uStraw, p * 0.44).g * 0.7 + texture2D(uStraw, p.yx * 0.19 + 0.4).g * 0.3;
    return mix(rise, stalk * 0.05, smoothstep(0.3, 0.55, groundCover.x + (stalk - 0.5) * 0.5) * step(0.02, groundCover.x));
  }`;

/** Follows the eye down into ruts and up against their rims, for whoever stands on the ground. */
const parallax = /* glsl */ `
    if (!isOrthographic) {
      vec3 eye = cameraPosition - vPlaceW;
      // At a flat angle the march would step right over a narrow rut and break it into dashes, so
      // the depth runs out before that, and the light alone goes on drawing it.
      float flatly = length(eye.xz) / max(eye.y, 0.1);
      float deep = ${DEEP.toFixed(2)} * (1.0 - smoothstep(2.6, 5.6, flatly));
      if (deep > 0.002 && eye.y > 0.1) {
        vec2 run = -eye.xz / max(eye.y, length(eye.xz) * 0.16) * deep;
        vec2 uvRun = vec2(run.x, -run.y) / uSize;
        float level = 0.8, high = 0.0, before = 0.0, step1 = 0.028;
        for (int i = 0; i < 24; i++) {
          high = textureGrad(uLay, vMapUv + uvRun * (0.5 - level), groundDx * 1.6, groundDy * 1.6).r;
          if (high >= level) break;
          before = level - high;
          level -= step1;
        }
        float past = high - level;
        level += step1 * clamp(past / max(past + before, 1e-4), 0.0, 1.0);
        groundUv += uvRun * (0.5 - level);
        groundPlace.xz += run * (0.5 - level);
      }
    }`;

/** How each kind of ground takes the light. Weights: earth, concrete, stones, lawn and straw. */
const matters = /* glsl */ `
  {
    vec2 p = groundPlace.xz;
    vec4 h = reliefAt(p);
    float straw = 0.0;
    float earth = 0.0, poured = 0.0, stones = 0.0, lawn = 0.0, boards = 0.0, tar = 0.0;
    GROUND_WEIGHTS
    vec3 base = diffuseColor.rgb;
    // The higher one wins where two grounds meet, so that edges crumble instead of ending.
    float stony = smoothstep(0.35, 0.6, stones + (h.b - 0.45) * 0.55 * step(0.02, stones));
    vec3 c = base;
    c = mix(c, base * mix(vec3(0.6, 0.55, 0.52), vec3(1.2, 1.17, 1.12), mix(0.62, smoothstep(0.16, 0.74, h.r), isOrthographic ? 1.0 : 0.5)), earth);
    c = mix(c, base * mix(vec3(0.8, 0.81, 0.84), vec3(1.12, 1.11, 1.08), smoothstep(0.34, 0.86, h.g)), poured);
    c = mix(c, base * mix(vec3(0.52, 0.5, 0.52), vec3(1.26, 1.24, 1.2), smoothstep(0.12, 0.8, h.b)), stony);
    c = mix(c, base * mix(vec3(0.6, 0.7, 0.62), vec3(1.3, 1.26, 0.98), smoothstep(0.08, 0.6, h.a)), lawn * (isOrthographic ? 0.2 : 1.0));
    // Tarmac is a bed of small stones, worn flat and dark in between.
    vec4 chips = texture2D(uRelief, p / 0.92 + 0.17);
    c = mix(c, base * mix(vec3(0.94, 0.94, 0.96), vec3(1.14, 1.14, 1.15), smoothstep(0.1, 0.86, chips.b)), tar);
    // A low sun would turn it as brown as the sand beside it.
    if (!isOrthographic) c *= mix(vec3(1.0), vec3(0.6, 0.71, 0.92), tar * (1.0 - boards));
    groundKind = vec4(earth, poured, stony, lawn);
    groundCover = vec2(straw, tar);
    if (straw > 0.02) {
      float stalk = texture2D(uStraw, p * 0.44).g * 0.7 + texture2D(uStraw, p.yx * 0.19 + 0.4).g * 0.3;
      float laid = smoothstep(0.3, 0.55, straw + (stalk - 0.5) * 0.5);
      c = mix(c, base * mix(vec3(0.5, 0.42, 0.34), vec3(1.26, 1.22, 1.08), smoothstep(0.1, 0.72, stalk)), laid);
    }
    groundGloss = poured * (0.16 + 0.24 * h.g) * (1.0 - stony) + boards * 0.2 + tar * 0.2 * chips.b;
    GROUND_LAY
    if (isOrthographic) {
      // Seen from above the floor is a stage, not a study: large shapes stay, small ones step back.
      // Boards, lines and signs keep their edges.
      vec3 broad = texture2D(map, groundUv, 3.4).rgb;
      c = mix(c, broad, GROUND_CALM);
      c *= GROUND_LIFT;
    } else {
      // From the seat it is a landscape: dry crowns, dark hollows and patches that are still damp.
      float faraway = smoothstep(4.0, 15.0, length(cameraPosition - vPlaceW));
      vec3 wide = textureGrad(map, groundUv, groundDx * 5.0, groundDy * 5.0 + vec2(0.004)).rgb;
      c = mix(c, wide * (c / max(base, vec3(0.03))), faraway * 0.62 * (1.0 - boards));
      float broad = textureLod(uRelief, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 47.0 + 0.13, 4.6).g;
      float mid = textureLod(uRelief, p.yx / 17.0 + 0.57, 4.2).g;
      float crumb = (h.r - 0.45) * 0.09;
      float dry = smoothstep(0.64, 0.8, broad * 0.62 + mid * 0.38 + crumb);
      float damp = smoothstep(0.675, 0.625, mid * 0.6 + broad * 0.4 + crumb * 1.4) * earth * (1.0 - straw);
      vec3 zone = mix(vec3(0.74, 0.62, 0.55), vec3(1.05, 0.93, 0.8), dry);
      c *= mix(vec3(1.0), zone, earth);
      c *= mix(vec3(1.0), mix(vec3(0.8, 0.79, 0.83), vec3(1.08, 1.05, 1.0), dry), max(poured, tar * 0.8));
      c = mix(c, c * vec3(0.62, 0.56, 0.56), damp);
      groundGloss += damp * 0.42 * (0.4 + 0.6 * h.r);
    }
    diffuseColor.rgb = c;
  }`;

/** What was pressed into the floor: ruts and their lips, joints, boards and cracks. */
const lay = /* glsl */ `
    {
      vec2 texel = 1.0 / vec2(textureSize(uLay, 0));
      vec3 here = texture2D(uLay, groundUv).rgb;
      // Cracks wander a little, or they would show the grid they are painted on.
      vec2 stray = (vec2(h.g, chips.b) + vec2(chips.g, h.b) - 1.0) * texel * 1.9;
      #ifdef RICH_GROUND
        float e = texture2D(uLay, groundUv + vec2(texel.x, 0.0)).r, w = texture2D(uLay, groundUv - vec2(texel.x, 0.0)).r;
        float n = texture2D(uLay, groundUv + vec2(0.0, texel.y)).r, s = texture2D(uLay, groundUv - vec2(0.0, texel.y)).r;
        groundLean = vec2(e - w, s - n) / (2.0 * texel * uSize) * ${DEEP.toFixed(2)};
        // Read wide, or the steps of the painting show along every crack.
        float line = 0.0;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 0.785;
          line += texture2D(uLay, groundUv + stray + vec2(cos(a), sin(a)) * texel * (i % 2 == 0 ? 0.55 : 1.15)).g * 0.125;
        }
      #else
        float line = texture2D(uLay, groundUv + stray).g;
      #endif
      // Hollows lie in their own shade and hold the damp; rims are dry and pale.
      float around = texture2D(uLay, groundUv, 3.5).r;
      float cavity = clamp((here.r - around) * 3.6, -1.0, 1.0);
      // From above it is a drawing of a floor, and heavy lines would only be in the way.
      // And far away it is broad shapes again: whatever is thin there only flickers.
      float yonder = isOrthographic ? 0.0 : smoothstep(5.0, 17.0, length(cameraPosition - vPlaceW));
      float heavy = isOrthographic ? 0.32 : 1.0 - 0.72 * yonder;
      c = mix(c, cavity < 0.0 ? mix(c, c * vec3(0.5, 0.47, 0.48), -cavity) : mix(c, c * vec3(1.26, 1.24, 1.18), cavity), heavy);
      #ifdef RICH_GROUND
        // Rims throw a shade of their own, away from the sun.
        float hidden = 0.0;
        for (int i = 1; i <= 7; i++) {
          float off = 0.012 + 0.0105 * float(i * i);
          float rim = textureLod(uLay, groundUv + uSunFlat * off / uSize, 0.0).r;
          hidden = max(hidden, (rim - here.r) * ${DEEP.toFixed(2)} - off * 0.27);
        }
        c *= mix(vec3(1.0), vec3(0.56, 0.56, 0.68), smoothstep(0.0, 0.016, hidden) * heavy);
      #endif
      // A crack is cut where the painting only says that there is one.
      float split = line * 1.3 + (h.g - 0.6) * 0.4 + (chips.b - 0.5) * 0.2;
      float open = smoothstep(0.48, 0.66, split) * smoothstep(0.1, 0.24, line);
      float lip = smoothstep(0.16, 0.48, split) * (1.0 - open) * smoothstep(0.04, 0.16, line);
      // From high up a crack is a thin grey line, not a black one.
      float near = 1.0 - smoothstep(0.02, 0.05, max(length(dFdx(vPlaceW.xz)), length(dFdy(vPlaceW.xz))));
      c = mix(c * (1.0 + lip * 0.16), base * mix(vec3(0.62, 0.6, 0.6), vec3(0.24, 0.23, 0.25), near), open);
      groundGloss *= 1.0 - open;
    }`;

const bumps = /* glsl */ `
  #include <normal_fragment_maps>
  // The floor is level, so its lean in the world is the lean of its normal.
  normal = normalize(normal - (viewMatrix * vec4(groundLean.x, 0.0, groundLean.y, 0.0)).xyz);
  {
    // Measured on the ground and not from pixel to pixel, which would print its little squares.
    vec2 p = groundPlace.xz;
    float pixel = max(length(dFdx(vPlaceW.xz)), length(dFdy(vPlaceW.xz)));
    float keep = 1.0 - smoothstep(0.05, 0.22, pixel);
    if (keep > 0.0) {
      float reach = max(0.011, pixel * 0.35), here = groundRise(p);
      vec2 lean = vec2(groundRise(p + vec2(reach, 0.0)), groundRise(p + vec2(0.0, reach))) - here;
      lean *= keep / reach;
      normal = normalize(normal - (viewMatrix * vec4(lean.x, 0.0, lean.y, 0.0)).xyz);
    }
  }`;

export interface GroundParts {
  map: CanvasTexture;
  /** Red: loose stones, green: straw, blue: boards and paint, on the same place as the map. */
  matter?: CanvasTexture;
  /** Height, cracks and tarmac on the same place, see `Relief`, and the size of it in metres. */
  relief?: CanvasTexture;
  size?: [number, number];
  /** What lies there where `matter` says nothing. */
  bed: 'earth' | 'concrete' | 'land';
  rich: boolean;
  /** The height is real: this goes on a `groundNet` instead of a plane. */
  raised?: ReturnType<typeof raisedUniforms>;
  /** GLSL that replaces the plain lookup of the map. */
  lookup?: {
    head: string;
    body: string;
    uniforms: Record<string, { value: unknown }>;
    key: string;
  };
}

export function groundMaterial({
  map,
  matter,
  relief,
  size,
  bed,
  rich,
  raised,
  lookup,
}: GroundParts) {
  const material = rich
    ? new MeshStandardMaterial({ map, roughness: 0.96, metalness: 0 })
    : new MeshLambertMaterial({ map });
  const weights =
    bed === 'land'
      ? // Whatever is green on the painting of the land is grass.
        `lawn = smoothstep(-0.004, 0.05, base0.g - base0.r);
         earth = 1.0 - lawn;`
      : `vec3 m = texture2D(uMatter, groundUv).rgb;
         stones = m.r; straw = m.g; boards = m.b;
         tar = texture2D(uLay, groundUv).b;
         ${bed === 'earth' ? 'earth' : 'poured'} = (1.0 - boards) * (1.0 - tar);`;
  // The land has a painting of its own for what is near, and calms that one itself.
  const calm = lookup ? '0.0' : '0.68 * (earth + poured) * (1.0 - straw) + 0.6 * straw',
    lift =
      bed === 'land'
        ? 'vec3(1.0)'
        : 'mix(vec3(1.0), vec3(1.07, 0.98, 0.86), earth) * mix(vec3(1.0), vec3(0.95, 0.94, 0.96), poured)';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lookup?.uniforms, raised, {
      uRelief: { value: groundRelief(rich) },
      uStraw: { value: detailTexture(rich) },
      uMatter: { value: matter ?? null },
      uLay: { value: relief ?? null },
      uSize: { value: size ?? [1, 1] },
      uSunFlat: sunlight.uSunFlat,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlaceW;')
      .replace(
        '#include <project_vertex>',
        'vPlaceW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>',
      );
    if (raised)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${raisedHead}`)
        .replace('#include <uv_vertex>', '')
        .replace(
          '#include <begin_vertex>',
          `${raisedPlace}\nvMapUv = vec2(spot.x / uSize.x, 1.0 - spot.y / uSize.y);`,
        );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${rich ? '#define RICH_GROUND' : ''}
        uniform vec2 uSunFlat;
        ${head}${lookup?.head ?? ''}`,
      )
      .replace(
        '#include <map_fragment>',
        `groundPlace = vPlaceW; groundUv = vMapUv;
        groundDx = dFdx(vMapUv); groundDy = dFdy(vMapUv);
        ${rich && relief && !raised ? parallax : ''}
        diffuseColor *= textureGrad(map, groundUv, groundDx, groundDy);
        ${lookup?.body ?? ''}
        ${matters
          .replace('GROUND_WEIGHTS', `vec3 base0 = diffuseColor.rgb;\n${weights}`)
          .replace('GROUND_LAY', relief ? lay : '')
          .replace('GROUND_CALM', calm)
          .replace('GROUND_LIFT', lift)}`,
      );
    if (rich)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_maps>', bumps)
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = clamp(roughness - groundGloss, 0.3, 1.0);',
        );
  };
  material.customProgramCacheKey = () => `ground${bed}${rich}${!!raised}${lookup?.key ?? ''}`;
  return material;
}
