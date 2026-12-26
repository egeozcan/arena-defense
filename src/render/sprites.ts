import {
  AddEquation,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
} from 'three';

/** Shapes the sprite shader can draw. Order matches the fragment shader. */
export const SHAPE = {
  glow: 0,
  ring: 1,
  sparkle: 2,
  burst: 3,
  shadow: 4,
  marker: 5,
  dashes: 6,
  dot: 7,
  streak: 8,
  slash: 9,
  halo: 10,
  plus: 11,
  chevrons: 12,
  slab: 13,
  /** A footprint: the parameter is depth by width, negative where nothing may stand. */
  pad: 14,
  /** An arrow toward +y: the parameter is half its length by half its width. */
  arrow: 15,
  /** A ring that runs out clockwise: the parameter is the share left. */
  timer: 16,
  no: 17,
  /** The front of a blast: a hard rim that runs out inward. The parameter is its age. */
  wave: 18,
  /** The print of a tyre or a track over one stretch of ground, along its length. */
  tread: 19,
  /** A cloud of smoke or dust; its parameter comes from `smoke()`. Leave its angle at 0. */
  smoke: 20,
  /** The same cloud with fire in it, that burns out as it ages. */
  blast: 21,
  /**
   * Paint that came down on the floor: a ragged splat with drops thrown clear of it. Its parameter
   * comes from `smoke()`: which splat it is, and how far it has dried.
   */
  powder: 22,
  /**
   * What a fan or a nozzle blows over the floor, from its foot toward +y. Its parameter comes from
   * `jet()`: half the angle it opens to and its age.
   */
  gust: 23,
  /** The same with water in it. */
  spray: 24,
} as const;
/**
 * Which of many clouds it is, a whole number, and its age from 0 to 1, as one parameter. It is never
 * quite whole itself: on its way through the shader it could end up as the number before.
 */
export const smoke = (seed: number, age: number) =>
  (Math.abs(Math.floor(seed)) % 61) + Math.min(0.99, Math.max(0.01, age));
/** Half the opening angle of a jet, in radians, and its age from 0 to 1. */
export const jet = (cone: number, age: number) =>
  Math.round(cone * 100) + Math.min(0.99, Math.max(0.01, age));
/**
 * How a sprite is placed: facing the camera, flat on the floor, hanging down from its point,
 * or facing the camera behind whatever is round the point, as shade on the things beyond.
 */
export const LAY = { face: 0, floor: 1, drop: 2, behind: 3 } as const;

/** Split a billboard where its lower edge meets the floor. Above that line
 * it keeps its normal depth. Below it only the depth follows the floor, so
 * the picture stays whole without bringing it forward through a cab. */
export function spritePlane() {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  return geometry;
}

export const floorBillboard = /* glsl */ `
  vec3 aboveFloor(inout vec2 p, vec2 limits, vec2 size, float angle, float height, float forward) {
    // Include the small ridges of sand and stone on top of the arena floor.
    const float ground = 0.32;
    vec2 side = vec2(cos(angle), sin(angle)) * size.x;
    vec2 up = vec2(-sin(angle), cos(angle)) * size.y;
    vec3 rise = viewMatrix[1].xyz;
    float base = height + p.x * dot(rise.xy, side) + forward * rise.z;
    float stepUp = dot(rise.xy, up);
    if (position.y == 0.0)
      p.y = clamp((ground - base) / max(stepUp, 0.0001), limits.x, limits.y);
    float below = max(0.0, ground - base - p.y * stepUp);
    return vec3(side * p.x + up * p.y, forward + below / max(rise.z, 0.01));
  }`;

// Display-space colour channels. Sprites and balloons are painted after tone mapping,
// so a balloon has exactly the colour of its icon in the interface.
const parsed = new Map<string, readonly [number, number, number]>();
export function rgb(hex: string) {
  let value = parsed.get(hex);
  if (!value) {
    const n = parseInt(hex.slice(1), 16);
    value = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    parsed.set(hex, value);
  }
  return value;
}

const vertexShader = /* glsl */ `
  ${floorBillboard}
  attribute vec3 aAt;
  attribute vec3 aSize;
  attribute vec4 aColor;
  attribute vec4 aStyle;
  varying vec2 vP;
  varying vec4 vColor;
  varying vec3 vStyle;
  void main() {
    vP = position.xy;
    vColor = aColor;
    vStyle = aStyle.xyz;
    float s = sin(aSize.z), c = cos(aSize.z);
    vec2 corner = position.xy * aSize.xy;
    vec4 view;
    if (aStyle.w < 0.5 || aStyle.w > 2.5) {
      view = modelViewMatrix * vec4(aAt, 1.0);
      if (isOrthographic && aStyle.w > 2.5)
        view.xyz += aboveFloor(vP, vec2(-1.0, 1.0), aSize.xy, aSize.z, aAt.y, 0.0);
      else view.xy += vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y);
    } else if (aStyle.w < 1.5) {
      view = modelViewMatrix * vec4(aAt + vec3(c, 0.0, -s) * corner.x + vec3(s, 0.0, c) * corner.y, 1.0);
    } else {
      view = modelViewMatrix * vec4(aAt - vec3(0.0, (0.5 - position.y * 0.5) * aSize.y, 0.0), 1.0);
      view.x += corner.x;
      // Dashes keep one length however long the line is.
      vP.y = (0.5 - position.y * 0.5) * aSize.y;
    }
    gl_Position = projectionMatrix * view;
    if (aStyle.w < 0.5) {
      // Sort a facing sprite by its near side, so the floor does not cut through it.
      vec4 near = projectionMatrix * (view + vec4(0.0, 0.0, min(max(aSize.x, aSize.y), -view.z * 0.5 + 1e3 * float(isOrthographic)), 0.0));
      gl_Position.z = near.z / near.w * gl_Position.w;
    }
  }`;
const fragmentShader = /* glsl */ `
  varying vec2 vP;
  varying vec4 vColor;
  varying vec3 vStyle;
  const vec3 INK = vec3(0.09, 0.12, 0.23);
  // 1 inside, 0 outside, one pixel soft.
  float inside(float d) { return clamp(0.5 - d / max(fwidth(d), 1e-5), 0.0, 1.0); }
  float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return max(d.x, d.y); }
  float luck(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float cloudy(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(luck(i), luck(i + vec2(1.0, 0.0)), f.x),
      mix(luck(i + vec2(0.0, 1.0)), luck(i + 1.0), f.x), f.y);
  }
  float chevron(vec2 p) {
    p.x = abs(p.x);
    return max(abs(p.y + p.x * 0.6) - 0.15, p.x - 0.74);
  }
  /** A splat: round in the middle, with tongues that were thrown out further than the rest. */
  float splatReach(vec2 p, float seed) {
    vec2 way = p / max(length(p), 1e-3);
    return 0.46 + 0.2 * cloudy(way * 1.7 + seed) + 0.34 * smoothstep(0.52, 0.78, cloudy(way * 3.6 - seed));
  }
  void main() {
    int shape = int(vStyle.x + 0.5);
    float param = vStyle.y;
    float r = length(vP);
    vec3 color = vColor.rgb;
    float a = 0.0;
    if (shape == 0) {
      a = 1.0 - smoothstep(0.0, 1.0, r);
      a *= a;
    } else if (shape == 1) {
      a = inside(abs(r - 1.0 + param * 0.5) - param * 0.5);
    } else if (shape == 2) {
      vec2 p = abs(vP);
      a = inside(pow(p.x, 0.5) + pow(p.y, 0.5) - 0.98);
    } else if (shape == 3) {
      // A blast as a comic draws it: a few broad points, white in the middle, then yellow, then the
      // colour of what burst, with a clean step between them.
      float turn = atan(vP.y, vP.x) * 0.1591549 * 11.0 + param;
      float point = mod(floor(turn), 11.0);
      float luck = fract(sin(point * 12.9 + vColor.g * 7.0) * 43758.5);
      float tall = (mod(point, 2.0) < 0.5 ? 0.82 : 0.6) + 0.18 * luck;
      float way = 1.0 - abs(fract(turn) - 0.5) * 2.0;
      // It bursts from the middle: a hole opens, until only the points are left flying outward.
      float spent = 1.0 - vColor.a;
      float edge = mix(0.46 - 0.12 * spent, tall, pow(way, 1.25 + spent * 1.2));
      float hole = smoothstep(0.25, 1.0, spent) * 0.8;
      float along = r / edge;
      a = inside(r - edge) * inside(hole * (0.9 + 0.2 * luck) - r + 0.001);
      vec3 flame = mix(vec3(1.0, 0.72, 0.12), vColor.rgb, 0.14);
      float step1 = smoothstep(0.8, 0.77, along), step2 = smoothstep(0.55, 0.5, along + spent * 0.7);
      vec3 star = mix(mix(vColor.rgb, vec3(0.92, 0.2, 0.08), 0.35), flame, step1);
      star = mix(star, vec3(1.0, 0.985, 0.86), step2);
      // The air around it lights up, brightest close by.
      float halo = max(0.0, 1.0 - r);
      color = mix(mix(vColor.rgb, flame, 0.4), star, a);
      a = max(a / max(vColor.a, 0.05) * smoothstep(1.0, 0.9, spent), halo * halo * 0.22);
    } else if (shape == 4) {
      a = 1.0 - smoothstep(0.45, 1.0, r);
    } else if (shape == 5) {
      // A bright band between two dark ones reads on straw, concrete and grass alike.
      float band = abs(r - 0.86);
      a = inside(band - 0.115);
      color = mix(INK, color, inside(band - 0.06));
    } else if (shape == 6) {
      float dash = abs(fract(vP.y * 1.3 - param) - 0.5);
      float across = abs(vP.x);
      a = inside(dash - 0.33) * inside(across - 1.0);
      color = mix(INK, color, inside(across - 0.6));
    } else if (shape == 7) {
      a = inside(r - 0.95);
      color = mix(INK, color, inside(r - 0.62));
    } else if (shape == 8) {
      float t = vP.y * 0.5 + 0.5;
      a = smoothstep(1.0, 0.2, abs(vP.x) / max(t, 0.02)) * t * t;
    } else if (shape == 9) {
      // A tapering crescent swept across the reach of a blade or bucket.
      float angle = atan(vP.x, vP.y);
      float head = param * 2.0 - 1.0;
      float t = clamp((angle / 1.25 - head + 1.1) / 1.1, 0.0, 1.0) * step(angle / 1.25, head);
      a = smoothstep(1.0, 0.95, r) * smoothstep(1.0 - 0.34 * t - 0.02, 1.0 - 0.1 * t, r) * t;
      // Drawn with a dry brush: it breaks up into lines that end one after the other.
      float line = cloudy(vec2(r * 34.0, 3.0));
      a *= 0.25 + 0.75 * smoothstep(0.75 - 0.75 * t, 1.0 - 0.75 * t, line);
    } else if (shape == 10) {
      // A thin rim, a turning track of segments inside it and light that gathers at both.
      float turn = (atan(vP.y, vP.x) + param) * 0.1591549;
      float slot = abs(fract(turn * 6.0) - 0.5);
      float track = inside(abs(r - 0.865) - 0.032) * smoothstep(0.1, 0.13, 0.5 - slot);
      float tick = inside(abs(r - 0.79) - 0.02) * step(0.42, abs(fract(turn * 36.0) - 0.5));
      a = max(inside(abs(r - 0.965) - 0.014), max(track * 0.92, tick * 0.6));
      float inner = smoothstep(0.3, 0.95, r) * step(r, 0.965);
      a = max(a, inner * inner * 0.34);
    } else if (shape == 11) {
      float d = min(box(vP, vec2(0.78, 0.26)), box(vP, vec2(0.26, 0.78)));
      a = inside(d - 0.2);
      color = mix(INK, color, inside(d));
    } else if (shape == 13) {
      // A soft-edged slab: shade under something square. The parameter is its softness.
      vec2 q = abs(vP) - vec2(1.0 - param);
      a = 1.0 - smoothstep(0.0, param, length(max(q, 0.0)));
      a *= a;
    } else if (shape == 14) {
      float deep = abs(param);
      vec2 p = vP * (vec2(1.0, deep) + 0.16);
      vec2 q = abs(p) - vec2(1.0, deep) + 0.3;
      float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.3;
      float stripe = param < 0.0 ? inside(abs(fract((p.x + p.y) * 1.1) - 0.5) - 0.25) : 0.6;
      a = mix(0.3, 0.85, stripe);
      a = mix(a, 1.0, inside(-0.16 - d)) * inside(d - 0.12);
      color = mix(INK, color, max(inside(d - 0.02) * (1.0 - inside(d + 0.1)), inside(d + 0.16)));
    } else if (shape == 15) {
      vec2 p = vec2(abs(vP.x), vP.y * param);
      float head = max(dot(p - vec2(0.0, param - 0.1), normalize(vec2(1.75, 1.0))), param - 1.75 - p.y);
      float shaft = max(p.x - 0.36, max(p.y - param + 1.6, 0.1 - param - p.y));
      float d = min(head, shaft);
      a = inside(d);
      color = mix(INK, color, inside(d + 0.13));
    } else if (shape == 16) {
      float turn = fract(atan(vP.x, vP.y) / 6.2831853);
      float band = abs(r - 0.86);
      a = inside(band - 0.14) * mix(0.8, 1.0, step(turn, param));
      color = mix(INK, color, inside(band - 0.085) * step(turn, param));
    } else if (shape == 17) {
      vec2 q = abs(vec2(vP.x + vP.y, vP.x - vP.y)) * 0.7071;
      a = inside(r - 0.96);
      color = mix(INK, vec3(1.0, 0.965, 0.863), inside(r - 0.88));
      color = mix(color, vColor.rgb, inside(r - 0.74));
      color = mix(color, vec3(1.0), inside(max(min(q.x, q.y) - 0.13, max(q.x, q.y) - 0.48)));
    } else if (shape == 18) {
      float angle = atan(vP.y, vP.x);
      // Thick arcs with tapering ends, that thin out and part as they run.
      float sweep = angle * 0.4774648 + vColor.r * 3.0 + vColor.b * 5.0;
      float arc = abs(fract(sweep) - 0.5) * 2.0;
      float reach = 1.0 - 0.55 * param;
      float taper = sqrt(max(0.0, 1.0 - pow(arc / reach, 2.6)));
      float wide = (0.3 - 0.2 * param) * taper;
      float outer = 0.97 - 0.04 * (1.0 - taper);
      a = inside(r - outer) * inside(outer - wide - r) * step(arc, reach);
      // Behind the front the air is still full of light.
      float trail = smoothstep(outer - wide - 0.34, outer - wide * 0.5, r) * inside(r - outer);
      color = mix(color, vec3(1.0, 0.99, 0.93), smoothstep(outer - wide * 0.72, outer - wide * 0.66, r) * 0.86);
      a = max(a * 0.94, trail * trail * 0.2 * (1.0 - param));
    } else if (shape == 19) {
      // Lugs that lean out from the middle, pressed deeper than the band between them.
      float across = abs(vP.x);
      // Near by, the parameter puts as many of them into it as a tyre really has.
      float lug = abs(fract(vP.y * param + across * 0.32 * param) - 0.5);
      float soft = max(fwidth(vP.y) * param, 0.03);
      a = smoothstep(1.0, 0.72, across) * (0.42 + 0.58 * smoothstep(0.25 + soft, 0.25 - soft, lug));
    } else if (shape == 20 || shape == 21) {
      // A cloud as a comic draws it: billows that melt into one body, one side in the sun and the
      // other in a deep shade of the same colour. With age it opens out and is eaten into curls.
      float seed = floor(param), old = fract(param);
      float top = 0.0, all = 0.0;
      vec3 n = vec3(0.0);
      for (int i = 0; i < 12; i++) {
        float f = float(i);
        float luck = fract(sin(seed * 17.31 + f * 43.71) * 43758.5);
        float turn = f * 2.399 + seed;
        vec2 at = vec2(cos(turn), sin(turn) * 0.82) * step(0.5, f) * (0.3 + 0.022 * f + 0.1 * luck) * (0.8 + 0.3 * old);
        float wide = i == 0 ? 0.46 : 0.31 - 0.012 * f + 0.09 * luck;
        vec2 q = (vP - at) / wide;
        float h = 1.0 - dot(q, q);
        if (h <= 0.0) continue;
        h = sqrt(h);
        // Each keeps a roundness of its own, with a crease where it meets the next.
        float weight = exp(h * wide * 34.0);
        top = max(top, h * wide);
        n += vec3(q, h) * weight;
        all += weight;
      }
      n = normalize(n / max(all, 1e-4) + vec3(0.0, 0.0, 1e-3));
      float curl = sin(vP.x * 9.0 + seed * 3.0 + sin(vP.y * 7.0 + seed) * 1.6)
        * sin(vP.y * 8.0 - seed + sin(vP.x * 6.0) * 1.4) * 0.5 + 0.5;
      float eaten = 0.03 + old * old * 0.34 + old * 0.5 * (curl - 0.22);
      a = inside(eaten - top);
      float sun = dot(n, normalize(vec3(-0.42, 0.72, 0.5)));
      vec3 deep = pow(vColor.rgb, vec3(1.5)) * vec3(0.56, 0.44, 0.64);
      vec3 pale = mix(vColor.rgb, vec3(0.98, 0.95, 0.88), 0.4);
      // Three tones with a clean step between them, the darkest under every billow.
      color = mix(deep, vColor.rgb, smoothstep(0.16, 0.26, sun));
      color = mix(color, pale, smoothstep(0.74, 0.82, sun));
      // Its edge is drawn a shade darker, so that it stands out from pale ground.
      color = mix(color, deep * 0.9, 0.6 * smoothstep(0.075, 0.0, top - eaten));
      // The last of it lets the light through.
      color = mix(color, pale, old * 0.2);
      a *= 1.0 - 0.45 * smoothstep(0.6, 1.0, old);
      if (shape == 21) {
        // It cools from the rim inward and from curl to curl: white, yellow, orange, a last deep
        // red round the edge of each billow, and then only the powder is left.
        float heat = 1.5 - old * 2.9 + 0.9 * (n.z - 0.7) + 0.12 * (curl - 0.5) + 0.42 * (sun - 0.3) - 0.5 * dot(vP, vP);
        color = mix(color, vec3(0.8, 0.17, 0.1), smoothstep(0.02, 0.12, heat));
        color = mix(color, vec3(1.0, 0.46, 0.08), smoothstep(0.24, 0.34, heat));
        color = mix(color, vec3(1.0, 0.8, 0.2), smoothstep(0.55, 0.66, heat));
        color = mix(color, vec3(1.0, 0.98, 0.84), smoothstep(1.02, 1.16, heat));
      }
    } else if (shape == 22) {
      float seed = floor(param) * 1.37, dry = smoothstep(0.0, 0.9, fract(param));
      vec2 way = vP / max(r, 1e-3);
      float reach = splatReach(vP, seed);
      float grain = cloudy(vP * 4.2 + seed * 3.0);
      float away = r + (grain - 0.5) * 0.09;
      float thick = smoothstep(reach - 0.13, reach - 0.19, away + (grain - 0.5) * 0.3);
      // How far in from the rim: paint swells up right behind it.
      float body = reach - away;
      // At a flat angle one pixel spans a hand's breadth of it, and the edge has to be as soft.
      float step1 = length(dFdx(vP)), step2 = length(dFdy(vP));
      float blur = clamp(0.6 * (fwidth(vP.x) + fwidth(vP.y)), 0.012, 0.3), crisp = 1.0 - smoothstep(0.08, 0.2, blur);
      // How flat one looks at it: 0 from overhead, 1 from the seat of a machine.
      float flatly = smoothstep(1.8, 4.5, max(step1, step2) / max(1e-5, min(step1, step2)));
      a = smoothstep(-0.6, 0.6, body / clamp(fwidth(body), 0.012, 0.3));
      // Drops lie around it, each round and whole.
      vec2 cell = floor(vP * 4.6 + seed), near = fract(vP * 4.6 + seed) - 0.5;
      vec2 drift = vec2(luck(cell + 1.7), luck(cell + 5.1)) - 0.5;
      float drop = 0.1 + 0.2 * luck(cell + 3.0);
      float spat = step(0.62, luck(cell)) * step(length(cell + 0.5 - seed), 4.0);
      a = max(a, crisp * spat * smoothstep(drop, drop - 0.07, length(near - drift * 0.4)));
      // Wet paint: a dark foot all round, and light that runs along the rim that looks at the sun.
      vec3 foot = color * color * vec3(0.8, 0.74, 0.8);
      color = mix(foot, color * (0.94 + 0.14 * thick), smoothstep(0.0, 0.07, body));
      // It lies thick: the far rim turns away from the sun and is shaded on its inner side.
      float lee = max(0.0, dot(way, normalize(vec2(0.79, -0.61))));
      color = mix(color, color * vec3(0.66, 0.58, 0.72), lee * smoothstep(0.19, 0.08, body) * (1.0 - dry));
      float sunny = max(0.0, dot(way, normalize(vec2(-0.79, 0.61))) + 0.15);
      float gleam = smoothstep(0.06, 0.085, body) * smoothstep(0.15, 0.11, body) * sunny;
      gleam += smoothstep(0.74, 0.8, grain) * smoothstep(0.12, 0.2, body) * 0.6;
      color = mix(color, vec3(1.0, 0.985, 0.94), min(0.8, gleam * 0.85) * (1.0 - dry) * crisp);
      // From the seat the bright sky lies in whatever is still wet: broad sheets of it on the
      // swollen middle, and the near side of every swelling in its own shade.
      float swell = cloudy(vP * 2.3 + seed * 5.0);
      float sheet = smoothstep(0.5, 0.64, swell) * smoothstep(0.04, 0.16, body);
      color = mix(color, color * vec3(0.62, 0.52, 0.68), flatly * smoothstep(0.42, 0.3, swell) * 0.7);
      color = mix(color, mix(color, vec3(1.0, 0.97, 0.98), 0.62), flatly * sheet * (1.0 - dry));
      // Dry it is a shade deeper, without its shine, and worn off the highest grains of the floor.
      color = mix(color, color * vec3(0.9, 0.86, 0.9), dry);
      a *= 1.0 - dry * 0.45 * smoothstep(0.5, 0.3, grain);
    } else if (shape == 23 || shape == 24) {
      // Seen from its foot: how far out, and how far to the side of the middle.
      float cone = floor(param) * 0.01, old = fract(param);
      vec2 p = vec2(vP.x * sin(cone), vP.y * 0.5 + 0.5);
      float far = length(p), side = atan(p.x, p.y) / cone;
      float wet = float(shape == 24);
      // Broad strokes of a brush that chase each other outward, each with a curl of its own.
      float body = 0.0, lit = 0.0;
      for (int i = 0; i < 7; i++) {
        float f = float(i), luck = fract(sin(f * 43.71 + 1.3) * 43758.5);
        float head = old * 1.5 + 0.18 + luck * 0.34 - 0.1 * abs(f - 3.0), tail = head - 0.52 - 0.2 * luck;
        float t = (far - tail) / (head - tail);
        if (t <= 0.0 || t >= 1.0) continue;
        float lane = (f / 6.0 * 2.0 - 1.0) * 0.8 + 0.1 * sin(far * 9.0 + f * 2.0 - old * 6.0) * far;
        float wide = (0.05 + 0.1 * far) * pow(t, 0.7) * sqrt(max(0.0, 1.0 - pow(t, 6.0)));
        float off = abs(side - lane) * cone * far;
        body = max(body, inside(off - wide));
        lit = max(lit, inside(off - wide * 0.5) * smoothstep(0.2, 0.75, t));
      }
      // The air between them is drawn along.
      float mist = smoothstep(1.0, 0.5, abs(side)) * smoothstep(1.0, 0.55, far) * smoothstep(0.0, 0.2, far);
      vec3 shade = mix(mix(vColor.rgb, vec3(0.32, 0.72, 0.9), 0.5), color * vec3(0.5, 0.78, 0.95), wet);
      color = mix(shade, mix(color, vec3(1.0), 0.8), lit);
      // Water breaks up into drops at its front.
      vec2 cell = floor(p * 16.0), near = fract(p * 16.0) - 0.5;
      float drop = wet * step(0.66, luck(cell)) * inside(length(near) - 0.16 - 0.2 * luck(cell + 3.0))
        * step(abs(side), 0.94) * smoothstep(0.2, 0.4, far) * step(far, min(0.98, old * 1.5 + 0.5));
      color = mix(color, vec3(0.92, 1.0, 1.0), drop * (1.0 - body));
      a = max(max(body * mix(0.72, 0.9, wet), drop * 0.95), mist * mix(0.12, 0.26, wet));
      a *= smoothstep(1.0, 0.94, far);
    } else {
      // Four chevrons marching toward +y, fading out at both ends of the lane.
      float lane = vP.y * 0.5 + 0.5;
      float n = 4.0;
      float cell = fract(lane * n - param);
      vec2 q = vec2(vP.x * 0.92, (cell - 0.62) * 0.9);
      float d = chevron(q);
      float ends = smoothstep(0.0, 0.16, lane) * smoothstep(1.0, 0.8, lane);
      float lead = 0.72 + 0.28 * lane;
      a = inside(d - 0.07) * ends * lead;
      color = mix(INK, color, inside(d));
      a *= mix(0.55, 1.0, inside(d));
    }
    a *= vColor.a;
    if (a < 0.004) discard;
    gl_FragColor = vec4(color * a, a * (1.0 - vStyle.z));
  }`;

/** Many flat effects in one draw call: rings, glows, shadows, markers and sparkles. */
export class SpriteBatch {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private count = 0;
  private readonly at: InstancedBufferAttribute;
  private readonly size: InstancedBufferAttribute;
  private readonly color: InstancedBufferAttribute;
  private readonly style: InstancedBufferAttribute;

  constructor(
    private readonly limit: number,
    renderOrder: number,
  ) {
    const geometry = spritePlane();
    const attribute = (name: string, width: number) => {
      const value = new InstancedBufferAttribute(new Float32Array(limit * width), width);
      value.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, value);
      return value;
    };
    this.at = attribute('aAt', 3);
    this.size = attribute('aSize', 3);
    this.color = attribute('aColor', 4);
    this.style = attribute('aStyle', 4);
    geometry.instanceCount = 0;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
        // Premultiplied output lets one batch mix solid and additive sprites.
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.mesh.raycast = () => {};
  }

  begin() {
    this.count = 0;
  }

  add(
    shape: number,
    lay: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    hue: string,
    alpha: number,
    param = 0,
    additive = 0,
    angle = 0,
  ) {
    if (this.count >= this.limit || alpha <= 0.004 || width <= 0 || height <= 0) return;
    const i = this.count++,
      c = rgb(hue);
    this.at.setXYZ(i, x, y, z);
    this.size.setXYZ(i, width, height, angle);
    this.color.setXYZW(i, c[0], c[1], c[2], Math.min(1, alpha));
    this.style.setXYZW(i, shape, param, additive, lay);
  }

  commit() {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    for (const attribute of [this.at, this.size, this.color, this.style]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
