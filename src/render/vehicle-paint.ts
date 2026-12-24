import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { detailTexture } from './surface-paint';

/** Glossy enamel, dull plastic and cast parts, bare metal, or rubber and cloth. */
export type Finish = 'enamel' | 'satin' | 'metal' | 'trim';

const vertexHead = /* glsl */ `
  varying vec3 vBody;
  varying vec3 vBodyN;
  varying float vHeight;`;
const vertexBody = /* glsl */ `
  vBody = position;
  vBodyN = normal;
  vHeight = (modelMatrix * vec4(position, 1.0)).y;`;
const fragmentHead = /* glsl */ `
  uniform sampler2D uDetail;
  varying vec3 vBody;
  varying vec3 vBodyN;
  varying float vHeight;
  vec4 around(vec3 p, vec3 w) {
    return texture2D(uDetail, p.zy) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z;
  }`;
/**
 * Wear without pictures laid over the parts: the relief is projected from three sides, and where a
 * surface bends sharply, there is a rim that hands and stones have worn.
 */
const wear: Record<Finish, string> = {
  enamel: /* glsl */ `
    base *= mix(0.95, 1.04, wide4.b);
    // Paint is deep and a little cooler low down, bleached by the sun on top.
    base *= mix(vec3(0.78, 0.76, 0.86), vec3(1.05, 1.04, 0.98), smoothstep(0.25, 2.1, vHeight));
    // Edges wear where something rubs, not evenly all round.
    float rubbed = rim * smoothstep(0.42, 0.62, wide4.b * 0.7 + wide4.a * 0.3);
    base = mix(base, min(base * 1.2 + 0.02, vec3(1.0)), rim * 0.22 + rubbed * 0.25);
    float chip = smoothstep(0.66, 0.74, rubbed * 0.52 + near4.b * 0.34 + wide4.a * 0.24);
    base = mix(base, mix(vec3(0.075, 0.07, 0.07), vec3(0.42, 0.43, 0.43), smoothstep(0.35, 0.7, near4.a)), chip * 0.85);
    float dusty = low * smoothstep(0.24, 0.62, wide4.b * 0.55 + near4.b * 0.35 + low * 0.2);
    dusty = max(dusty, up * smoothstep(0.5, 0.75, wide4.b) * 0.16);
    base = mix(base, vec3(0.42, 0.31, 0.2), dusty * 0.7);
    rough += (near4.a - 0.5) * 0.16 + chip * 0.1 + dusty * 0.5;
    metal = mix(metal, 0.75, chip * 0.8);
    dull = max(chip, dusty);`,
  satin: /* glsl */ `
    base *= mix(0.82, 1.14, near4.b);
    base = mix(base, base * 1.55 + 0.035, rim * 0.5);
    float dusty = low * smoothstep(0.2, 0.65, wide4.b * 0.6 + near4.b * 0.4);
    dusty = max(dusty, up * smoothstep(0.42, 0.75, wide4.b) * 0.22);
    base = mix(base, vec3(0.3, 0.225, 0.145), dusty * 0.6);
    rough += (near4.b - 0.5) * 0.22 + dusty * 0.25;`,
  metal: /* glsl */ `
    base *= mix(0.72, 1.12, smoothstep(0.2, 0.75, near4.a * 0.7 + near4.b * 0.3));
    base = mix(base, min(base * 1.45 + 0.05, vec3(1.0)), rim * 0.55);
    float stain = smoothstep(0.56, 0.74, wide4.b * 0.7 + near4.b * 0.36) * (0.35 + low * 0.65);
    base = mix(base, vec3(0.2, 0.125, 0.075), stain * 0.5);
    rough += (near4.a - 0.5) * 0.4 + stain * 0.32;
    metal *= 1.0 - stain * 0.6;`,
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

const compile: Record<Finish, (shader: WebGLProgramParametersWithUniforms) => void> = {} as never;
const keys: Record<Finish, () => string> = {} as never;
for (const finish of ['enamel', 'satin', 'metal', 'trim'] as const) {
  keys[finish] = () => `body-${finish}`;
  compile[finish] = (shader) => {
    shader.uniforms.uDetail = { value: detailTexture() };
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
        #endif`,
      )
      .replace(
        'vec3 totalSpecular =',
        `// Paint in full light would only turn pale. It keeps its colour, and the shine lies on top.
        float glare = max(totalDiffuse.r, max(totalDiffuse.g, totalDiffuse.b));
        if (glare > 0.5) totalDiffuse *= (0.5 + 0.36 * (1.0 - exp((0.5 - glare) / 0.36))) / glare;
        vec3 totalSpecular =`,
      );
  };
}

/** What a material needs to wear like the part it covers. Spread it over the material's props. */
export const worn = (finish: Finish) => ({
  onBeforeCompile: compile[finish] as Material['onBeforeCompile'],
  customProgramCacheKey: keys[finish],
});
