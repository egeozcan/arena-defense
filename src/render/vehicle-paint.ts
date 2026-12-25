import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { sunlight } from './sunlight';
import { detailTexture } from './surface-paint';

const FINISHES = [
  'enamel',
  'shell',
  'moulded',
  'tank',
  'satin',
  'metal',
  'chrome',
  'trim',
] as const;
/**
 * Glossy enamel, the pale shell of a roof, moulded guards coloured right through, the milky wall
 * of a tank, dull plastic and cast parts, bare metal, plated metal, or rubber and cloth.
 */
export type Finish = (typeof FINISHES)[number];

const vertexHead = /* glsl */ `
  varying vec3 vBody;
  varying vec3 vBodyN;
  varying float vHeight;
  varying vec3 vAbout;`;
const vertexBody = /* glsl */ `
  vBody = position;
  vBodyN = normal;
  vAbout = mat3(modelMatrix) * position;
  vHeight = (modelMatrix * vec4(position, 1.0)).y;`;
const fragmentHead = /* glsl */ `
  uniform vec3 uSun;
  uniform sampler2D uDetail;
  varying vec3 vBody;
  varying vec3 vBodyN;
  varying float vHeight;
  varying vec3 vAbout;
  vec4 around(vec3 p, vec3 w) {
    return texture2D(uDetail, p.zy) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z;
  }
  /** The same relief drawn out into lines: down the walls, and from front to back on what lies flat. */
  vec4 brushed(vec3 p, vec3 w, float across, float along, float shift) {
    return texture2D(uDetail, p.zy * vec2(across, along) + shift) * w.x
      + texture2D(uDetail, p.xz * vec2(across, along) + shift) * w.y
      + texture2D(uDetail, p.xy * vec2(across, along) + shift) * w.z;
  }`;
/**
 * Wear without pictures laid over the parts: the relief is projected from three sides, and where a
 * surface bends sharply, there is a rim that hands and stones have worn.
 */
const wear: Record<Finish, string> = {
  enamel: /* glsl */ `
    base *= mix(0.95, 1.04, wide4.b);
    // Paint is deep and a little cooler low down, bleached by the sun on top.
    base *= mix(vec3(0.62, 0.58, 0.72), vec3(1.1, 1.08, 1.0), smoothstep(0.1, 2.3, vHeight));
    // Edges wear where something rubs, not evenly all round.
    float rubbed = rim * smoothstep(0.42, 0.62, wide4.b * 0.7 + wide4.a * 0.3);
    base = mix(base, min(base * 1.35 + 0.02, vec3(1.0)), rim * 0.26 + rubbed * 0.2);
    // Only down where stones fly has it been knocked off to the metal.
    float chip = smoothstep(0.62, 0.68, rubbed * 0.52 + near4.b * 0.36 + wide4.a * 0.24) * smoothstep(1.9, 0.8, vHeight);
    // On pale trim a dark chip looks like a piece cut out of it.
    chip *= 1.0 - 0.85 * smoothstep(0.35, 0.7, min(base.r, min(base.g, base.b)) * 1.3);
    base = mix(base, mix(vec3(0.075, 0.07, 0.07), vec3(0.42, 0.43, 0.43), smoothstep(0.35, 0.7, near4.a)), chip * 0.85);
    // The day's dust: it covers the lower third, thins out upwards in one broad slope, and rests on
    // whatever is flat. It takes the shine with it.
    float dusty = smoothstep(1.5, 0.2, vHeight + (near4.b - 0.5) * 0.24) * (0.72 + 0.28 * near4.b);
    // Thin dust greys a colour. Mixed like paint, brown would turn red into orange.
    float pigment = dot(base, vec3(0.3, 0.59, 0.11));
    base = mix(base, mix(base, vec3(pigment), 0.3) * 0.66, dusty * 0.5);
    base = mix(base, vec3(0.27, 0.19, 0.12), dusty * dusty * 0.34);
    rough += (near4.a - 0.5) * 0.1 + chip * 0.1 + dusty * 0.55;
    metal = mix(metal, 0.75, chip * 0.8);
    dull = max(chip, dusty);`,
  moulded: /* glsl */ `
    // The colour goes right through, so nothing chips: it is scuffed pale, and grained to the touch.
    vec4 grain = around(vBody * 4.6 + 0.7, w);
    base *= mix(vec3(0.6, 0.56, 0.62), vec3(0.72, 0.7, 0.7), smoothstep(0.1, 2.0, vHeight));
    base *= mix(0.9, 1.08, smoothstep(0.3, 0.7, grain.b));
    float scuff = smoothstep(0.64, 0.78, brushed(vBody, w, 7.0, 0.5, 0.2).b) * smoothstep(0.42, 0.66, wide4.b);
    base = mix(base, base * 1.35, scuff * 0.16 + rim * 0.4);
    // In clouds the dust would look like a stained cloth: it thickens in one slope to the ground.
    float dusty = smoothstep(1.4, 0.25, vHeight + (near4.b - 0.5) * 0.16);
    base = mix(base, mix(base * 0.7, vec3(0.3, 0.205, 0.12), 0.55), dusty * 0.5);
    rough += (grain.b - 0.5) * 0.24 + scuff * 0.08;`,
  shell: /* glsl */ `
    // Glass fibre under a dull coat: it glows rather than shines, greys where rain runs down and
    // lies under a breath of dust.
    vec4 grain = around(vBody * 5.2 + 0.7, w);
    base *= mix(0.965, 1.02, grain.b) * mix(vec3(0.84, 0.83, 0.86), vec3(1.0), smoothstep(-0.3, 0.7, side.y));
    float runs = smoothstep(0.55, 0.75, brushed(vBody, w, 5.0, 0.35, 0.6).b) * (1.0 - up) * 0.5;
    base = mix(base, base * vec3(0.7, 0.66, 0.6), runs * 0.5);
    base = mix(base, vec3(0.62, 0.5, 0.34), up * smoothstep(0.5, 0.8, wide4.b) * 0.16);
    base = mix(base, min(base * 1.1 + 0.03, vec3(1.0)), rim * 0.5);
    rough += (grain.b - 0.5) * 0.1;`,
  tank: /* glsl */ `
    // Milky plastic: what is in it shows through, and stands a little higher at the walls.
    // Merged with the rest of a machine it is measured from the ground, else from its own middle.
    float over = vAbout.y - (vAbout.y > 0.7 ? 1.354 : 0.0) - 0.11 - 0.006 * sin(vAbout.x * 15.0 + vAbout.z * 9.0);
    float wet = smoothstep(0.01, -0.01, over);
    vec3 brew = base * mix(vec3(0.2, 0.46, 0.08), vec3(0.42, 0.8, 0.14), smoothstep(-0.62, 0.0, over));
    base = mix(base * mix(0.92, 1.05, near4.b), brew, wet * 0.86);
    base = mix(base, base * 0.5, smoothstep(0.022, 0.004, abs(over)) * 0.6);
    base = mix(base, base * 1.2 + 0.05, rim * 0.4);
    float dusty = low * smoothstep(0.3, 0.7, wide4.b * 0.6 + near4.b * 0.4);
    base = mix(base, vec3(0.3, 0.22, 0.13), dusty * 0.3);
    rough += (near4.a - 0.5) * 0.2 + dusty * 0.3;`,
  satin: /* glsl */ `
    // Sand castings: an even fine grain, corners rubbed bright, and dust that lies on top.
    vec4 grain = around(vBody * 3.3 + 0.7, w);
    base *= mix(0.94, 1.07, smoothstep(0.25, 0.75, grain.b));
    base = mix(base, base * 1.7 + 0.055, rim * 0.6);
    // Dust thickens evenly towards the ground. In clouds it would look like stained cloth.
    float dusty = low * low * mix(0.55, 1.0, smoothstep(0.3, 0.7, grain.b)) * (1.0 - rim * 0.8);
    base = mix(base, vec3(0.3, 0.225, 0.145), dusty * 0.34);
    rough += (grain.b - 0.5) * 0.16 - rim * 0.16 + dusty * 0.25;
    metal = mix(metal, 0.6, rim * 0.5);`,
  metal: /* glsl */ `
    // Brushed lengthways, with single scratches that go the same way. Broad stains would look
    // like cloth: grime stays low down, and edges are polished by use.
    float brush = brushed(vBody, w, 4.2, 0.16, 0.3).b * 0.6 + brushed(vBody, w, 9.0, 0.4, 0.8).b * 0.4;
    float line = smoothstep(0.6, 0.78, brushed(vBody, w, 13.0, 0.34, 0.1).b);
    base *= mix(0.74, 1.16, smoothstep(0.26, 0.72, brush));
    base = mix(base, min(base * 1.5 + 0.06, vec3(1.0)), line * 0.4 + rim * 0.7);
    float grime = low * low * mix(0.4, 1.0, smoothstep(0.35, 0.7, near4.b)) * (1.0 - rim);
    base = mix(base, vec3(0.2, 0.13, 0.085), grime * 0.55);
    rough += (0.5 - brush) * 0.3 - rim * 0.1 + grime * 0.35;
    metal *= 1.0 - grime * 0.7;`,
  chrome: /* glsl */ `
    // Plating stays clean: a few hairlines, and dust only right above the ground.
    float line = smoothstep(0.62, 0.8, brushed(vBody, w, 11.0, 0.3, 0.1).b);
    float grime = low * low * low * mix(0.6, 1.0, smoothstep(0.3, 0.7, near4.b)) * (1.0 - rim);
    base = mix(base, vec3(0.24, 0.17, 0.11), grime * 0.4);
    rough += line * 0.1 + grime * 0.35;
    metal *= 1.0 - grime * 0.45;`,
  trim: /* glsl */ `
    base *= mix(0.86, 1.1, near4.b);
    base = mix(base, base * 1.35 + 0.02, rim * 0.35);
    float dusty = low * smoothstep(0.3, 0.7, wide4.b * 0.6 + near4.b * 0.4);
    base = mix(base, vec3(0.33, 0.25, 0.16), dusty * 0.5);
    rough += (near4.b - 0.5) * 0.12;`,
};
const tint = (finish: Finish) => /* glsl */ `
  #include <color_fragment>
  float rough = 0.0, metal = metalness, dull = 0.0;
  {
    vec3 side = normalize(vBodyN), w = pow(abs(side), vec3(4.0));
    w /= w.x + w.y + w.z;
    vec4 near4 = around(vBody * 0.74 + 0.13, w), wide4 = around(vBody * 0.21 + 0.41, w);
    // Turns per metre: a flat sheet has none, a drum a few, a rim dozens.
    float bend = length(fwidth(vBodyN)) / max(1e-5, length(fwidth(vBody)));
    float rim = smoothstep(17.0, 42.0, bend);
    float low = smoothstep(0.95, 0.12, vHeight), up = max(0.0, side.y);
    vec3 base = diffuseColor.rgb;
    ${wear[finish]}
    diffuseColor.rgb = base;
  }`;

/**
 * What bare metal mirrors: a bright sky, the dark line of the land under a white haze, and the warm
 * ground. The surroundings that three filters for it are far too soft to tell chrome from grey.
 */
const mirror = (much: string) => /* glsl */ `
  #include <lights_fragment_maps>
  #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
  {
    vec3 seen = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    float h = seen.y + sin(atan(seen.x, seen.z) * 3.0) * 0.035;
    float soft = 0.02 + material.roughness * 0.42;
    vec3 sky = mix(vec3(0.86, 0.87, 0.88), vec3(0.17, 0.27, 0.42), smoothstep(0.02, 0.7, h));
    vec3 land = mix(vec3(0.05, 0.065, 0.1), vec3(0.5, 0.4, 0.3), smoothstep(-0.02, -0.75, h));
    vec3 scene = mix(land, sky, smoothstep(-soft, soft, h));
    // A strip of light overhead gives every bend its hard highlight.
    scene += vec3(1.7, 1.55, 1.3) * smoothstep(soft * 0.7, 0.0, abs(h - 0.52) - 0.035);
    radiance = mix(radiance, scene * 0.85, (${much}) * smoothstep(0.3, 0.7, metal));
  }
  #endif`;
/**
 * A window wide sky lies in enamel like in a car's door. It hangs near enough that the picture
 * wanders over a flat panel, which a mirror of things infinitely far away would leave blank.
 */
const sheen = /* glsl */ `
  #include <lights_fragment_maps>
  {
    vec3 seen = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    seen = normalize(seen * 3.2 + vAbout);
    float graze = pow(1.0 - clamp(dot(geometryViewDir, geometryNormal), 0.0, 1.0), 2.5);
    float sky = smoothstep(-0.05, 0.9, seen.y);
    // A long lamp with a crisp lower edge that fades upward. Hard on all sides it would look like a
    // picture of too few pixels wherever the panel is round.
    float soft = 0.03 + 0.8 * fwidth(seen.y);
    float strip = smoothstep(0.25 - soft, 0.25 + soft, seen.y) * smoothstep(0.66, 0.3, seen.y);
    float horizon = smoothstep(0.1, 0.0, abs(seen.y - 0.03));
    float ground = smoothstep(0.02, -0.4, seen.y);
    // An upright panel sees no window but the floor: dark where that meets the wall, and paler
    // towards its own foot. This is what gives a flat side its slope from top to bottom.
    float floorward = smoothstep(-0.26, -0.08, -abs(seen.y + 0.36));
    // Whatever is broad and faint comes back in the colour of the paint, or red would turn pink.
    vec3 hue = diffuseColor.rgb / max(0.04, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
    vec3 broad = vec3(0.62, 0.76, 1.0) * sky * 0.08 + vec3(0.9, 0.95, 1.0) * horizon * 0.07
      + vec3(0.95, 0.9, 0.92) * floorward * smoothstep(-0.18, -0.54, seen.y) * 0.16;
    // A second, narrow lamp hangs above the first. Two parallel edges are what tells lacquer from
    // plastic.
    float thin = smoothstep(soft, 0.0, abs(seen.y - 0.76) - 0.022);
    vec3 light = broad * mix(hue, vec3(1.0), 0.14) + vec3(1.0, 0.95, 0.84) * (strip * 0.5 + thin * 0.34);
    // At a flat angle it would lie over the whole panel like chalk, so it grows only a little.
    reflectedLight.indirectSpecular += light * (0.5 + 0.75 * graze) * (1.0 - dull);
    float skirting = smoothstep(0.02, -0.06, seen.y) * smoothstep(-0.4, -0.16, seen.y);
    reflectedLight.indirectDiffuse *= 1.0 - 0.32 * ground - 0.25 * skirting;
    reflectedLight.directDiffuse *= 1.0 - 0.16 * skirting;
  }`;
/** Moulded roofs have no lacquer: the same lamp lies on them as one broad soft light. */
const silk = /* glsl */ `
  #include <lights_fragment_maps>
  {
    vec3 seen = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    seen = normalize(seen * 3.2 + vAbout);
    float strip = smoothstep(0.12, 0.4, seen.y) * smoothstep(0.78, 0.5, seen.y);
    float ground = smoothstep(0.05, -0.45, seen.y);
    reflectedLight.indirectSpecular += vec3(1.0, 0.96, 0.88) * strip * 0.2;
    reflectedLight.indirectDiffuse *= 1.0 - 0.36 * ground;
  }`;
const mirrors: Partial<Record<Finish, string>> = {
  shell: silk,
  enamel: sheen,
  metal: mirror('0.72'),
  chrome: mirror('0.9'),
};

/**
 * Under the clear coat the paint shines in its own colour. Only the coat itself mirrors white, and
 * that stays small and sharp: a broad pale sheen would turn red into pink.
 */
const deepShine = /* glsl */ `
  {
    vec3 hue = diffuseColor.rgb / max(0.04, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
    material.specularColor *= hue * hue;
    material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);
    material.specularF90 *= 0.4;
  }`;

/** Brushed steel spreads the glare of a lamp. Flat pieces would shine like white card instead. */
const unglazed = /* glsl */ `
        vec3 flash = reflectedLight.directSpecular;
        reflectedLight.directSpecular = flash / (1.0 + 2.6 * max(flash.r, max(flash.g, flash.b)));`;

const compile: Record<Finish, (shader: WebGLProgramParametersWithUniforms) => void> = {} as never;
const keys: Record<Finish, () => string> = {} as never;
for (const finish of FINISHES) {
  keys[finish] = () => `body-${finish}`;
  compile[finish] = (shader) => {
    shader.uniforms.uDetail = { value: detailTexture() };
    shader.uniforms.uSun = sunlight.uSun;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${vertexHead}`)
      .replace('#include <project_vertex>', `${vertexBody}\n#include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${fragmentHead}`)
      .replace('#include <color_fragment>', tint(finish))
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(roughness + rough, 0.06, 1.0);',
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= 1.0 - dull * 0.9;
        #endif
        ${finish === 'enamel' || finish === 'moulded' ? deepShine : ''}`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        mirrors[finish] ?? '#include <lights_fragment_maps>',
      )
      .replace(
        '#include <opaque_fragment>',
        `if (!isOrthographic) {
          // With the sun behind it a machine is drawn by the light that spills round its edges.
          vec3 toward = normalize(vViewPosition), sunward = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
          float behind = smoothstep(0.1, 0.75, -dot(toward, sunward));
          float edge = pow(1.0 - clamp(dot(toward, normal), 0.0, 1.0), 3.0) * smoothstep(-0.25, 0.5, dot(normal, sunward));
          outgoingLight += vec3(1.0, 0.8, 0.52) * edge * behind * 0.9 * (0.35 + 0.65 * diffuseColor.rgb);
        }
        #include <opaque_fragment>`,
      )
      .replace(
        'vec3 totalSpecular =',
        `// Paint in full light would only turn pale. It keeps its colour, and the shine lies on top.
        float glare = max(totalDiffuse.r, max(totalDiffuse.g, totalDiffuse.b));
        ${
          finish === 'enamel' || finish === 'moulded'
            ? `if (glare > 0.56) totalDiffuse *= (0.56 + 0.4 * (1.0 - exp((0.56 - glare) / 0.4))) / glare;
        // Yellow and orange in the shade lean to red, or they would look like mud.
        float warm = clamp((totalDiffuse.r - totalDiffuse.b) / max(glare, 0.001), 0.0, 1.0);
        float shaded = 1.0 - smoothstep(0.06, 0.52, glare);
        totalDiffuse *= mix(vec3(1.0), vec3(1.34, 1.04, 0.9), warm * shaded);`
            : `if (glare > 0.5) totalDiffuse *= (0.5 + 0.36 * (1.0 - exp((0.5 - glare) / 0.36))) / glare;`
        }
        ${
          finish === 'enamel' || finish === 'moulded'
            ? `// The more light falls on it, the richer it looks, up to a point.
        float grey = dot(totalDiffuse, vec3(0.3, 0.59, 0.11));
        totalDiffuse = max(vec3(0.0), mix(vec3(grey), totalDiffuse, 1.0 + 0.2 * smoothstep(0.08, 0.4, glare)));`
            : ''
        }
        ${
          finish === 'enamel'
            ? `// The room lies in the coat, but not like milk: its soft parts take on the paint.
        #ifdef USE_CLEARCOAT
          vec3 coat = diffuseColor.rgb / max(0.04, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
          clearcoatSpecularIndirect *= mix(coat, vec3(1.0), 0.3 + 0.5 * smoothstep(0.5, 1.4, clearcoatSpecularIndirect.r));
        #endif`
            : ''
        }
        ${finish === 'metal' ? unglazed : ''}
        vec3 totalSpecular =`,
      );
  };
}

/** What a material needs to wear like the part it covers. Spread it over the material's props. */
export const worn = (finish: Finish) => ({
  onBeforeCompile: compile[finish] as Material['onBeforeCompile'],
  customProgramCacheKey: keys[finish],
});
