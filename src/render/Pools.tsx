import { useEffect, useMemo } from 'react';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import { Random } from '../sim/data';
import { wind } from './Foliage';
import { sunlight } from './sunlight';
import { SURROUND, surroundUniforms } from './Surroundings';

/** A pool that fills a rectangle of ground: its middle and whole size. */
export interface PoolPlace {
  x: number;
  z: number;
  w: number;
  d: number;
}

const ROUND = 72;
const RINGS = [0, 0.4, 0.7, 0.84, 0.92, 0.97, 1];

/**
 * Rain gathers in every small dip and runs together: a wide pool in the middle, a smaller one at
 * either end. Says how far its shore lies in every direction, in units of half its width.
 */
function runTogether({ w, d }: PoolPlace, rng: Random) {
  const flat = d / w,
    dips = [
      { x: 0.04, z: 0, r: flat * 0.98 },
      { x: -0.5, z: flat * (0.16 + rng.next() * 0.2), r: flat * 0.74 },
      { x: 0.52, z: -flat * (0.1 + rng.next() * 0.24), r: flat * 0.66 },
      { x: 0.24, z: flat * 0.42, r: flat * 0.6 },
    ];
  let shore = Array.from({ length: ROUND }, (_, i) => {
    const a = (i / ROUND) * Math.PI * 2,
      [c, s] = [Math.cos(a), Math.sin(a)];
    let far = 0;
    for (const { x, z, r } of dips) {
      const along = x * c + z * s,
        off = Math.abs(x * s - z * c);
      if (off < r) far = Math.max(far, along + Math.sqrt(r * r - off * off));
    }
    return Math.min(1, far);
  });
  // Water draws itself together: no corner is left where two of them meet.
  for (let n = 0; n < 9; n++)
    shore = shore.map(
      (far, i) => (shore[(i + ROUND - 1) % ROUND] + far * 2 + shore[(i + 1) % ROUND]) / 4,
    );
  return shore;
}

/**
 * One uneven pool and a few drops thrown clear of it, never past the edges of its rectangle.
 * Every corner knows how far the shore is and which way it lies.
 */
function pour(
  place: PoolPlace,
  rng: Random,
  square: number,
  uneven: number,
  at: number[],
  shore: number[],
  /** How far the shore is in every direction, where several puddles have run together. */
  lobes?: number[],
) {
  const spill = (
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    wobble: number,
    lobed?: number[],
  ) => {
    const waves = [2, 3, 5, 8].map((n) => ({ n, shift: rng.next() * 6.28, size: rng.next() / n }));
    const total = waves.reduce((sum, wave) => sum + wave.size, 0) || 1;
    const rim = Array.from({ length: ROUND }, (_, i) => {
      const a = (i / ROUND) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      const full = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
      const dent = waves.reduce(
        (sum, { n, shift, size }) => sum + size * (0.5 + 0.5 * Math.sin(a * n + shift)),
        0,
      );
      const r = full * (1 - (wobble * dent) / total);
      if (lobed) {
        const far = lobed[i] * (1 - 0.05 * dent);
        return [c * far * rx, s * far * rx];
      }
      return [c * r * rx, s * r * rz];
    });
    const out = rim.map((_, i) => {
      const [a, b] = [rim[(i + ROUND - 1) % ROUND], rim[(i + 1) % ROUND]],
        [dx, dz] = [b[0] - a[0], b[1] - a[1]],
        long = Math.hypot(dx, dz) || 1;
      return [dz / long, -dx / long];
    });
    const corner = (i: number, k: number) => {
      const [x, z] = rim[i % ROUND],
        [nx, nz] = out[i % ROUND],
        t = RINGS[k];
      at.push(cx + x * t, 0, cz + z * t);
      // Metres to the shore, measured square to it.
      shore.push((x * nx + z * nz) * (1 - t), nx, nz);
    };
    for (let i = 0; i < ROUND; i++)
      for (let k = 0; k < RINGS.length - 1; k++) {
        corner(i, k);
        corner(i + 1, k + 1);
        corner(i, k + 1);
        if (!k) continue;
        corner(i, k);
        corner(i + 1, k);
        corner(i + 1, k + 1);
      }
  };
  const { x, z, w, d } = place;
  spill(x, z, w / 2, d / 2, uneven, lobes);
  // The corners that the rounding leaves free catch the splashes.
  for (let n = 0; n < (lobes ? 4 : 9); n++) {
    const r = (lobes ? 0.08 : 0.05) + rng.next() * 0.13,
      sx = n % 2 ? 1 : -1,
      sz = n % 4 < 2 ? 1 : -1;
    spill(
      x + sx * (w / 2 - r - rng.next() * w * 0.07),
      z + sz * (d / 2 - r - rng.next() * d * 0.07),
      r,
      r * (0.7 + rng.next() * 0.3),
      0.12,
    );
  }
}

const vertexShader = /* glsl */ `
  attribute vec3 aShore;
  varying vec3 vShore;
  varying vec3 vAt;
  #include <fog_pars_vertex>
  void main() {
    vShore = aShore;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vAt = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const fragmentShader = /* glsl */ `
  ${SURROUND}
  uniform float uWind;
  uniform vec3 uSun;
  varying vec3 vShore;
  varying vec3 vAt;
  #include <fog_pars_fragment>
  float dot2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float puff(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(dot2(i), dot2(i + vec2(1, 0)), f.x), mix(dot2(i + vec2(0, 1)), dot2(i + vec2(1, 1)), f.x), f.y);
  }
  /** The painted sky, as the pool sees it: clouds drift over whatever is overhead. */
  vec3 skyAt(vec3 r, vec2 at) {
    vec3 c = mix(vec3(1.0, 0.93, 0.76), vec3(0.6, 0.83, 0.96), smoothstep(0.0, 0.3, r.y));
    c = mix(c, vec3(0.25, 0.56, 0.9), smoothstep(0.25, 0.95, r.y));
    vec2 p = at * 0.34 + r.xz / max(r.y, 0.16) * 1.3 + uWind * vec2(0.03, 0.012);
    float cloud = puff(p) * 0.6 + puff(p * 2.3 + 5.0) * 0.28 + puff(p * 5.1) * 0.12;
    return mix(c, vec3(1.0, 0.98, 0.94), smoothstep(0.5, 0.64, cloud) * 0.9);
  }
  void main() {
    vec3 v = isOrthographic ? normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])) : normalize(cameraPosition - vAt);
    float shore = vShore.x;
    vec2 p = vAt.xz;
    // The skin of the liquid bends down to the ground at its rim.
    float bend = 1.0 - smoothstep(0.0, RIM, shore);
    vec2 lean = normalize(vShore.yz + 1e-4) * bend * bend * STEEP;
    vec2 w = vec2(puff(p * 1.7 + uWind * 0.25) - 0.5, puff(p.yx * 1.9 - uWind * 0.2 + 9.0) - 0.5);
    float calm = isOrthographic ? 1.0 : 0.22;
    vec3 n = normalize(vec3(lean.x * (calm + 0.1) + w.x * RIPPLE * calm, 1.0, lean.y * (calm + 0.1) + w.y * RIPPLE * calm));
    float facing = max(dot(n, v), 0.0);
    float fresnel = pow(1.0 - facing, 4.0);
    vec3 r = reflect(-v, n);
    r.y = abs(r.y);
    vec3 sky = skyAt(r, p);
    // Near the ground the real surroundings lie in it.
    // Read softly: a slick is no looking glass, and sharp pieces of a picture would only be noise.
    // Its ripples tip the picture up: more sky than fence.
    if (!isOrthographic) sky = around(normalize(r + vec3(0.0, 0.16, 0.0)), sky, SOFT);
    float sun = max(dot(r, uSun), 0.0);
    BODY
    gl_FragColor = vec4(c, a);
    #include <fog_fragment>
  }`;

const OIL = /* glsl */ `
    // From the ground one sees that it lies in dirt, which has soaked it up all round. It is too
    // thick to run into every crack: its rim is a smooth swelling line.
    float soaked = shore;
    if (!isOrthographic) {
      shore -= 0.03 + 0.2 * puff(p * 1.5 + 40.0) + 0.05 * puff(p * 5.0);
    }
    // Colours of a film no thicker than light is long, drawn out into swirls.
    vec2 q = p * vec2(0.42, 0.75);
    q += vec2(puff(q * 1.3 + 3.0), puff(q * 1.1 + 11.0)) * 1.9;
    float film = puff(q * 1.2) * 1.5 + puff(q * 2.9) * 0.5 + facing * 0.7 - smoothstep(0.0, 0.7, shore) * 0.55;
    vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (film * 1.35 + vec3(0.02, 0.36, 0.66)));
    rainbow = mix(vec3(dot(rainbow, vec3(0.333))), rainbow, 1.25);
    float shows = smoothstep(0.42, 0.75, puff(q * 0.8 + 21.0)) * 0.75 + (1.0 - smoothstep(0.02, 0.5, shore)) * 0.6;
    vec3 c = mix(vec3(0.1, 0.065, 0.1), vec3(0.17, 0.11, 0.2), puff(q));
    // From overhead only the thin places show it, or a puddle would outshine every balloon.
    if (isOrthographic)
      shows = smoothstep(0.35, 1.0, shows) * 0.62
        + 0.75 * smoothstep(0.05, 0.16, shore) * smoothstep(0.52, 0.2, shore)
          * smoothstep(0.36, 0.62, puff(p * 0.9 + 4.0));
    c += rainbow * shows * (0.2 + 0.3 * fresnel);
    if (!isOrthographic) {
      // From the driver's seat it is black and wet: what stands behind it hangs in it upside down,
      // and the colours of the film only float along the shore and in a few torn sheets.
      float hue = shore * 1.1 + film * 0.55;
      vec3 band = 0.5 + 0.5 * cos(6.2832 * (hue + vec3(0.0, 0.33, 0.67)));
      float sheet = smoothstep(0.5, 0.72, puff(p * vec2(0.5, 0.9) + 17.0) + 0.16 * (puff(q * 3.0) - 0.5));
      float veil = max(sheet * 0.8, smoothstep(0.03, 0.1, shore) * smoothstep(0.5, 0.16, shore));
      c = mix(vec3(0.034, 0.024, 0.028), vec3(0.055, 0.036, 0.05), puff(q)) + band * veil * 0.13;
      // White clouds hang in it, and between them it is as deep as the sky.
      vec2 drift = vec2(p.x * 0.55, p.y * 1.25) + 9.0;
      float cloud = puff(drift) * 0.62 + puff(drift * 2.3 + 4.0) * 0.26 + puff(drift * 5.0) * 0.12;
      sky = mix(sky * vec3(0.62, 0.66, 0.76), vec3(0.98, 0.95, 0.92), smoothstep(0.46, 0.6, cloud) * 0.72);
      sky = mix(sky, sky * (0.5 + 0.95 * band), 0.5 * veil);
    }
    c = mix(c, sky, isOrthographic ? clamp(0.13 + 0.95 * fresnel + bend * 0.16, 0.0, 0.82)
      : clamp(0.1 + 1.25 * fresnel, 0.0, 0.78) * smoothstep(-0.02, 0.07, shore));
    // The swollen edge gleams on the side of the sun.
    if (!isOrthographic)
      c += vec3(1.0, 0.92, 0.76) * smoothstep(0.13, 0.06, shore) * smoothstep(0.01, 0.045, shore)
        * smoothstep(0.2, 0.6, puff(p * 2.3 + 31.0)) * (0.22 + 0.6 * max(0.0, dot(normalize(vShore.yz + 1e-4), normalize(uSun.xz))));
    c += vec3(1.0, 0.93, 0.78) * (pow(sun, 260.0) * 1.6 + pow(sun, 24.0) * 0.26) * (isOrthographic ? 1.0 - bend : 1.0);
    if (isOrthographic) {
      // A pale piece of sky drifts across the middle, so that no slick looks like a hole.
      float cloud = puff(p * 0.55 + uWind * 0.04) * 0.7 + puff(p * 1.7 - uWind * 0.03) * 0.3;
      c = mix(c, vec3(0.36, 0.45, 0.6), 0.5 * smoothstep(0.36, 0.66, cloud) * smoothstep(0.1, 0.7, shore));
      // The thick rim catches the light on the side of the sun.
      c += rainbow * 0.15 * shows;
      float rim = smoothstep(0.2, 0.11, shore) * smoothstep(0.015, 0.07, shore);
      rim *= smoothstep(0.3, 0.66, puff(p * 1.5 + 31.0));
      c += vec3(1.0, 0.94, 0.86) * rim * (0.06 + 0.66 * max(0.0, dot(normalize(vShore.yz + 1e-4), normalize(uSun.xz))));
    }
    // Thin at the very edge, where the ground looks through.
    float a = isOrthographic ? mix(0.62, 0.985, smoothstep(0.0, 0.1, shore)) : smoothstep(0.0, 0.025, shore) * 0.97;
    if (!isOrthographic) {
      float wet = 0.42 * smoothstep(0.0, 0.24, soaked + 0.12 * (puff(p * 5.0) - 0.5));
      c = mix(vec3(0.24, 0.14, 0.08), c, a);
      a = max(a, wet);
    }`;
const RAIN = /* glsl */ `
    float deep = smoothstep(0.0, 0.55, shore);
    vec3 c = mix(vec3(0.3, 0.27, 0.25), vec3(0.2, 0.25, 0.29), deep);
    float mirror = clamp(0.4 + 0.7 * fresnel + bend * 0.12, 0.0, 0.92);
    if (isOrthographic) {
      // From overhead a pool is a faint piece of the sky, and shallow mud all round it.
      float cloud = puff(p * 0.9 + uWind * 0.05) * 0.7 + puff(p * 2.4 - uWind * 0.04) * 0.3;
      sky = mix(vec3(0.17, 0.29, 0.4), vec3(0.34, 0.54, 0.68), smoothstep(0.1, 0.9, puff(p * 0.6) + shore * 0.5));
      sky = mix(sky, vec3(0.8, 0.87, 0.9), smoothstep(0.5, 0.72, cloud) * 0.5);
      c = mix(vec3(0.2, 0.165, 0.15), vec3(0.17, 0.2, 0.24), deep);
      mirror = 0.88 * smoothstep(0.03, 0.34, shore);
      // On the side of the sun the skin of the water draws one thin bright line.
      c += vec3(0.9, 0.86, 0.74) * smoothstep(0.13, 0.08, shore) * smoothstep(0.03, 0.07, shore)
        * max(0.0, dot(normalize(vShore.yz + 1e-4), -normalize(uSun.xz))) * 0.7;
    }
    c = mix(c, sky, mirror) + vec3(1.0, 0.95, 0.84) * (pow(sun, 420.0) * 1.8 + pow(sun, 30.0) * 0.2);
    // A bright line where the water clings to the ground.
    c += vec3(0.22) * smoothstep(0.05, 0.02, shore) * smoothstep(0.0, 0.02, shore);
    float a = mix(isOrthographic ? 0.12 : 0.35, 0.88, smoothstep(0.0, isOrthographic ? 0.16 : 0.3, shore)) * smoothstep(0.0, 0.012, shore);`;

function liquid(kind: 'oil' | 'rain') {
  const oil = kind === 'oil';
  return new ShaderMaterial({
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      ...surroundUniforms,
      uWind: wind,
      uSun: sunlight.uSun,
    },
    vertexShader,
    fragmentShader: fragmentShader.replace('BODY', oil ? OIL : RAIN),
    defines: oil
      ? { RIM: '0.24', STEEP: '1.15', RIPPLE: '0.05', SOFT: '3.2' }
      : { RIM: '0.1', STEEP: '0.4', RIPPLE: '0.055', SOFT: '1.0' },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
    toneMapped: false,
  });
}

/** Standing liquid that mirrors the sky, all pools of one kind in one draw call. */
export function Pools({
  kind,
  places,
  y,
}: {
  kind: 'oil' | 'rain';
  places: PoolPlace[];
  y: number;
}) {
  const geometry = useMemo(() => {
    const at: number[] = [],
      shore: number[] = [];
    for (const place of places) {
      const rng = new Random(Math.round(place.x * 13 + place.z * 101) + 7);
      if (kind === 'oil') pour(place, rng, 3, 0.2, at, shore);
      else pour(place, rng, 2.3, 0.36, at, shore, runTogether(place, rng));
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(at, 3));
    g.setAttribute('aShore', new Float32BufferAttribute(shore, 3));
    return g;
  }, [places, kind]);
  const material = useMemo(() => liquid(kind), [kind]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} position={[0, y, 0]} raycast={() => null} />;
}
