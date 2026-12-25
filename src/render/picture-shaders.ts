/** Shaders of the finishing pass, see `Picture`. All of them read and write display colours. */

export const COVER = /* glsl */ `
  varying vec2 at;
  void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const VIEW_AT = /* glsl */ `
  uniform sampler2D uDepth;
  uniform mat4 uUnproject;
  vec3 viewAt(vec2 p) {
    // Depth is known at the middle of a pixel. Anywhere else, flat ground would shade itself.
    vec2 size = vec2(textureSize(uDepth, 0));
    p = (floor(p * size) + 0.5) / size;
    vec4 v = uUnproject * vec4(vec3(p, texture2D(uDepth, p).r) * 2.0 - 1.0, 1.0);
    return v.xyz / v.w;
  }`;

/** How much sky every spot sees, from the depths around it. */
export const OCCLUSION = /* glsl */ `
  varying vec2 at;
  uniform vec2 uTexel;
  uniform float uReach;
  /** Screen heights per metre, at one metre of distance unless the camera is flat. */
  uniform float uScale;
  uniform float uFlat;
  ${VIEW_AT}
  void main() {
    float depth = texture2D(uDepth, at).r;
    if (depth >= 0.99999) { gl_FragColor = vec4(1.0); return; }
    vec3 p = viewAt(at);
    // Of each pair of neighbours the one that lies on the same face.
    vec3 r = viewAt(at + vec2(uTexel.x, 0.0)) - p, l = p - viewAt(at - vec2(uTexel.x, 0.0));
    vec3 u = viewAt(at + vec2(0.0, uTexel.y)) - p, d = p - viewAt(at - vec2(0.0, uTexel.y));
    vec3 across = abs(r.z) < abs(l.z) ? r : l, up = abs(u.z) < abs(d.z) ? u : d;
    vec3 n = normalize(cross(across, up));
    float far = uFlat > 0.5 ? 1.0 : 1.0 / max(0.05, -p.z);
    float wide = min(uReach * uScale * far, 0.16);
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
    float turn = mod(cell.x * 5.0 + cell.y * 11.0, 16.0) / 16.0 * 6.2832;
    float hidden = 0.0;
    const int COUNT = 14;
    for (int i = 0; i < COUNT; i++) {
      float t = (float(i) + 0.6) / float(COUNT);
      float a = float(i) * 2.39996 + turn;
      // Dense close by, where things touch.
      vec2 way = vec2(cos(a), sin(a)) * t * mix(0.35, 1.0, t) * wide;
      vec3 v = viewAt(at + way * vec2(uTexel.x / uTexel.y, 1.0)) - p;
      float vv = dot(v, v) + 1e-5;
      hidden += max(0.0, dot(v, n) / sqrt(vv) - 0.08) * max(0.0, 1.0 - vv / (uReach * uReach));
    }
    gl_FragColor = vec4(vec3(1.0 - min(1.0, hidden / float(COUNT) * 2.1)), 1.0);
  }`;

/** Averages the sixteen turns of the pattern, keeping to one surface. */
export const SMOOTH = /* glsl */ `
  varying vec2 at;
  uniform sampler2D uMap;
  uniform vec2 uTexel;
  uniform float uReach;
  ${VIEW_AT}
  void main() {
    float here = viewAt(at).z, sum = 0.0, weight = 0.0;
    for (int x = -2; x < 2; x++)
      for (int y = -2; y < 2; y++) {
        vec2 p = at + (vec2(x, y) + 0.5) * uTexel;
        float w = max(0.02, 1.0 - abs(viewAt(p).z - here) / (uReach * 0.6));
        sum += texture2D(uMap, p).r * w;
        weight += w;
      }
    gl_FragColor = vec4(vec3(sum / weight), 1.0);
  }`;

/** Multiplied over everything solid: corners darken, and clouds draw across the land. */
export const SHADE = /* glsl */ `
  varying vec2 at;
  uniform sampler2D uMap;
  uniform float uOn;
  uniform float uDeep;
  uniform vec3 uShade;
  uniform float uClouds;
  uniform float uTime;
  /** Half the size of the piece of land the light is on. Zero: it lies on everything. */
  uniform vec2 uStage;
  uniform mat4 uWorld;
  ${VIEW_AT}
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float puff(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec3 shade = vec3(1.0);
    if (uOn > 0.5) {
      float open = texture2D(uMap, at).r;
      shade = mix(uShade, vec3(1.0), clamp(1.0 - (1.0 - open) * uDeep, 0.0, 1.0));
      if ((uClouds > 0.0 || uStage.x > 0.0) && texture2D(uDepth, at).r < 0.99999) {
        vec3 w = (uWorld * vec4(viewAt(at), 1.0)).xyz;
        // Along the sun, so that a tower and the ground under its shadow agree.
        vec2 p = (w.xz + vec2(0.63, -0.5) * w.y) * 0.052 + vec2(uTime * 0.012, uTime * 0.005);
        float cloud = puff(p) * 0.62 + puff(p * 2.1 + 7.0) * 0.27 + puff(p * 4.7 + 3.0) * 0.11;
        float drawn = smoothstep(0.5, 0.68, cloud) * uClouds;
        if (uStage.x > 0.0) {
          // The sun has found a gap over the arena. Round it the land lies under a thin cloud,
          // and what is drawn there stays behind what happens in the light.
          float away = length(max(abs(w.xz) - uStage, 0.0));
          float round = smoothstep(0.6, 9.0, away) * 0.72 + smoothstep(9.0, 30.0, away) * 0.28;
          drawn *= mix(0.3, 0.9, round);
          shade *= mix(vec3(1.0), vec3(0.88, 0.89, 0.94), round);
          // Its edge is soft, so the corners of the floor are a little cooler than its middle.
          vec2 across = w.xz / uStage;
          shade *= mix(vec3(1.0), vec3(0.9, 0.93, 0.98), smoothstep(0.7, 1.5, length(across)) * (1.0 - round));
        }
        shade *= mix(vec3(1.0), uStage.x > 0.0 ? vec3(0.7, 0.72, 0.84) : vec3(0.6, 0.7, 0.88), min(1.0, drawn));
      }
    }
    gl_FragColor = vec4(shade, 1.0);
  }`;

/** What shines brighter than paint can. */
export const BRIGHT = /* glsl */ `
  varying vec2 at;
  uniform sampler2D uMap;
  uniform vec2 uTexel;
  uniform float uFrom;
  void main() {
    vec3 sum = vec3(0.0);
    for (int x = 0; x < 2; x++)
      for (int y = 0; y < 2; y++) {
        vec3 c = texture2D(uMap, at + (vec2(x, y) - 0.5) * uTexel * 2.0).rgb;
        float top = max(c.r, max(c.g, c.b));
        sum += c * smoothstep(uFrom, 1.0, top) * smoothstep(uFrom - 0.25, 1.0, dot(c, vec3(0.3, 0.55, 0.15)));
      }
    gl_FragColor = vec4(sum * 0.25, 1.0);
  }`;

export const SPREAD = /* glsl */ `
  varying vec2 at;
  uniform sampler2D uMap;
  uniform sampler2D uAdd;
  uniform vec2 uTexel;
  uniform float uKeep;
  void main() {
    vec3 sum = texture2D(uMap, at).rgb * 4.0;
    for (int x = -1; x < 2; x += 2)
      for (int y = -1; y < 2; y += 2) sum += texture2D(uMap, at + vec2(x, y) * uTexel).rgb * 2.0;
    sum += texture2D(uMap, at + vec2(uTexel.x * 2.0, 0.0)).rgb + texture2D(uMap, at - vec2(uTexel.x * 2.0, 0.0)).rgb;
    sum += texture2D(uMap, at + vec2(0.0, uTexel.y * 2.0)).rgb + texture2D(uMap, at - vec2(0.0, uTexel.y * 2.0)).rgb;
    gl_FragColor = vec4(sum / 16.0 + texture2D(uAdd, at).rgb * uKeep, 1.0);
  }`;

/** Lens and colour: soft out of focus, glow, contrast, split tones and a darker rim. */
export const DEVELOP = /* glsl */ `
  varying vec2 at;
  uniform sampler2D uMap;
  uniform sampler2D uGlow;
  uniform vec2 uTexel;
  uniform mat4 uWorld;
  uniform float uBloom;
  /** Near start and end, far start and end of the soft parts, in metres. */
  uniform vec4 uFocus;
  uniform float uBlur;
  /** Half the size of the sharp piece of land. Zero: distance from the camera decides. */
  uniform vec2 uSharp;
  uniform float uMiddle;
  uniform float uContrast;
  uniform float uVibrance;
  uniform vec3 uLow;
  uniform vec3 uHigh;
  uniform float uRim;
  uniform float uAir;
  /** How far the ground is brushed flat, and how broad the brush is in pixels. */
  uniform float uCalm;
  uniform float uStroke;
  /** The colour of the air by day, and whether it is that at all. */
  uniform vec4 uHaze;
  ${VIEW_AT}
  float soft(vec2 p) {
    vec3 v = viewAt(p);
    float far = -v.z;
    if (uSharp.x > 0.0) {
      vec3 w = (uWorld * vec4(v, 1.0)).xyz;
      far = length(max(abs(w.xz) - uSharp, 0.0));
    }
    return max(smoothstep(uFocus.z, uFocus.w, far), 1.0 - smoothstep(uFocus.x, uFocus.y, far));
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  /**
   * Seen from above, the ground and the land round it are brushed flat the way a matte painter would
   * do it: what differs little from its neighbours joins them, and every real edge stays. Whatever
   * stands up on the floor is left alone, so that it is the one thing with small detail on it.
   */
  vec3 brushed(vec3 c) {
    vec3 w = (uWorld * vec4(viewAt(at), 1.0)).xyz;
    float away = length(max(abs(w.xz) - uSharp, 0.0));
    float much = max(smoothstep(0.3, 1.2, away), 1.0 - smoothstep(0.12, 0.3, w.y)) * uCalm;
    if (much < 0.02) return c;
    vec3 sum = c;
    float weight = 1.0;
    for (int i = 1; i < 22; i++) {
      float a = float(i) * 2.39996;
      vec3 other = texture2D(uMap, at + vec2(cos(a), sin(a)) * sqrt(float(i) / 21.0) * uStroke * uTexel).rgb;
      vec3 d = other - c;
      float k = exp(-dot(d, d) * 26.0);
      sum += other * k;
      weight += k;
    }
    return mix(c, sum / weight, much);
  }
  void main() {
    vec3 c = texture2D(uMap, at).rgb;
    if (uCalm > 0.0 && uSharp.x > 0.0 && texture2D(uDepth, at).r < 0.99999) c = brushed(c);
    if (uBlur > 0.0) {
      float here = soft(at);
      if (here > 0.02) {
        vec3 sum = c;
        float weight = 1.0;
        for (int i = 1; i < 26; i++) {
          float r = sqrt(float(i) / 26.0), a = float(i) * 2.39996;
          vec2 p = at + vec2(cos(a), sin(a)) * r * here * uBlur * uTexel;
          // What is sharp does not smear into what is not.
          float w = max(0.004, soft(p));
          sum += texture2D(uMap, p).rgb * w;
          weight += w;
        }
        c = sum / weight;
      }
    }
    if (uHaze.a > 0.5 && texture2D(uDepth, at).r < 0.99999) {
      // From the ground, what lies beyond the fence steps back in planes: first the crowd, then
      // the houses, then the trees behind them. What lies further has its haze painted on.
      vec3 w = (uWorld * vec4(viewAt(at), 1.0)).xyz;
      float away = length(max(abs(w.xz) - uSharp, 0.0));
      float air = (smoothstep(0.4, 1.6, away) * 0.4 + smoothstep(5.0, 11.0, away) * 0.25 + smoothstep(16.0, 40.0, away) * 0.35)
        * uAir * (1.0 - smoothstep(60.0, 95.0, away));
      float tone = dot(c, vec3(0.3, 0.59, 0.11));
      c = mix(c, mix(vec3(tone), c, 0.8), air);
      c = mix(c, c * 0.72 + uHaze.rgb * 0.27, air);
    } else if (uHaze.a < 0.5 && uAir > 0.0 && uSharp.x > 0.0) {
      // The arena is the stage, and the light is on it. Around it everything is a stop darker.
      vec3 w = (uWorld * vec4(viewAt(at), 1.0)).xyz;
      float away = length(max(abs(w.xz) - uSharp, 0.0));
      float air = (smoothstep(0.6, 5.0, away) * 0.55 + smoothstep(4.0, 24.0, away) * 0.45) * uAir;
      float tone = dot(c, vec3(0.3, 0.59, 0.11));
      // Lights come down more than shadows do, which takes contrast away without any veil.
      c = mix(c, mix(vec3(tone), c, 0.9), air);
      c = mix(c, c * mix(vec3(0.9, 0.93, 0.98), vec3(0.76, 0.8, 0.84), smoothstep(0.1, 0.75, tone)), air);
    }
    vec3 glow = texture2D(uGlow, at).rgb * uBloom;
    c = 1.0 - (1.0 - c) * (1.0 - min(glow, 1.0));
    float light = dot(c, vec3(0.3, 0.59, 0.11));
    float rich = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = mix(vec3(light), c, 1.0 + uVibrance * (1.0 - rich));
    c = pow(max(c, 0.0), vec3(uMiddle));
    c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
    c += uLow * (1.0 - smoothstep(0.0, 0.55, light)) + uHigh * smoothstep(0.45, 1.0, light);
    vec2 off = (at - 0.5) * vec2(1.0, 0.86);
    c *= mix(vec3(1.0), vec3(0.5, 0.56, 0.68), smoothstep(0.34, 0.86, length(off)) * uRim);
    gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
  }`;
