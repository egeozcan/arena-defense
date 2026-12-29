import {
  AddEquation,
  CustomBlending,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  type InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  type OrthographicCamera,
} from 'three';
import type { BalloonKind } from '../sim/data';
import { balloonPaint, BUILD, type BalloonDrawer, type BalloonLook } from './balloon-look';
import { floorBillboard, spritePlane } from './sprites';

// Order matches the fragment shader.
const CODE: Record<BalloonKind, number> = { basic: 0, layered: 1, high: 2, carrier: 3, armored: 4 };
export const BALLOON_FRONT = 0.55;

const vertexShader = /* glsl */ `
  ${floorBillboard}
  attribute vec4 aPlace;
  attribute vec4 aSize;
  attribute vec4 aBody;
  attribute vec4 aInner;
  attribute vec4 aState;
  attribute vec4 aCrowd;
  uniform float uScale;
  uniform float uRatio;
  varying vec2 vP;
  varying vec4 vBody;
  varying vec4 vInner;
  varying vec4 vState;
  varying vec4 vCrowd;
  varying vec3 vKind;
  void main() {
    float kind = aSize.z;
    float flags = floor(aInner.a + 0.5);
    bool carrier = kind > 2.5 && kind < 3.5;
    bool wide = (kind > 1.5 && kind < 2.5) || flags >= 1.5;
    // Wings, falling shadows and the fixed-pixel selection stroke all need room, even at birth.
    vec2 pad = vec2(4.0 / (aSize.x * uScale));
    vec2 low = vec2(wide ? -2.2 : -1.65, carrier ? -3.0 : -1.95) - pad;
    vec2 high = vec2(wide ? 2.3 : 1.78, carrier ? 2.25 : 1.7) + pad;
    vP = mix(low, high, position.xy * 0.5 + 0.5);
    vBody = aBody;
    vInner = aInner;
    vState = aState;
    vCrowd = aCrowd;
    // How much of a balloon's half width one pixel is, on the screen and in the page.
    vKind = vec3(kind, 1.0 / (aSize.x * uScale * uRatio), 1.0 / (aSize.x * uScale));
    vec4 view = modelViewMatrix * vec4(aPlace.xyz, 1.0);
    view.xyz += aboveFloor(vP, vec2(low.y, high.y), aSize.xy, aPlace.w, aPlace.y, aSize.x * ${BALLOON_FRONT});
    gl_Position = projectionMatrix * view;
  }`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  varying vec2 vP;
  varying vec4 vBody;
  varying vec4 vInner;
  varying vec4 vState;
  varying vec4 vCrowd;
  varying vec3 vKind;

  // 1 inside, 0 outside, one pixel soft.
  float inside(float d) { return clamp(0.5 - d / vKind.y, 0.0, 1.0); }
  float box(vec2 p, vec2 b, float r) {
    vec2 d = abs(p) - b + r;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
  }
  float egg(vec2 p, vec2 r) { return (length(p / r) - 1.0) * min(r.x, r.y); }
  float triangle(vec2 p, vec2 a, vec2 b, vec2 c) {
    vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c;
    vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
    vec2 q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
    vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
    float s = sign(e0.x * e2.y - e0.y * e2.x);
    vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)),
                     vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))),
                     vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
    return -sqrt(d.x) * sign(d.y);
  }

  // The five outlines. Each is a balloon, and none can be taken for another.
  const float PETALS = PETAL_COUNT;
  vec2 petal(vec2 p) {
    float slice = 6.2831853 / PETALS;
    float turn = atan(p.x, p.y);
    turn -= slice * floor(turn / slice + 0.5);
    return length(p) * vec2(sin(turn), cos(turn));
  }
  float ball(vec2 p) {
    p.x /= 1.0 - 0.13 * smoothstep(0.1, -1.2, p.y);
    return egg(p, vec2(1.0, 1.1));
  }
  float blossom(vec2 p) {
    return min(length(petal(p) - vec2(0.0, 0.72)) - 0.46, length(p) - 0.8);
  }
  // A tin balloon, almost square, with two belts that stand out on all four sides.
  float belts(vec2 p) {
    vec2 q = abs(p);
    return min(box(q, vec2(1.1, 0.2), 0.07), box(q, vec2(0.2, 1.1), 0.07));
  }
  float plated(vec2 p) { return min(box(p, vec2(0.98), 0.6), belts(p)); }
  float dart(vec2 p) {
    float x = abs(p.x);
    float nose = length(vec2(x + 1.42, p.y + 0.1)) - 2.24;
    return p.y > -0.1 ? nose : egg(p + vec2(0.0, 0.1), vec2(0.82, 1.0));
  }
  float body(vec2 p, float kind) {
    if (kind < 0.5) return ball(p);
    if (kind < 1.5) return blossom(p);
    if (kind < 2.5) return dart(p);
    if (kind < 3.5) return egg(p, vec2(1.0, 1.02));
    return plated(p);
  }
  float knot(vec2 p, float kind) {
    float neck = kind < 0.5 ? -1.02 : kind < 1.5 ? -0.86 : kind < 2.5 ? -1.02 : -0.92;
    float y = neck - p.y;
    return max(abs(p.x) - 0.1 - y * 0.55, abs(y - 0.13) - 0.19);
  }
  float fins(vec2 p) {
    p.x = abs(p.x);
    return triangle(p, vec2(0.45, 0.12), vec2(0.4, -0.92), vec2(1.42, -1.12)) - 0.08;
  }
  // Those that run away trail two streamers of white air.
  float wings(vec2 p) {
    p.x = abs(p.x);
    return min(triangle(p, vec2(0.7, 0.5), vec2(0.8, -0.05), vec2(1.66, 0.62)),
               triangle(p, vec2(0.75, -0.02), vec2(0.7, -0.45), vec2(1.45, -0.02))) - 0.05;
  }
  // A few straws that got away: long, thin and all over the place.
  float tuft(vec2 p) {
    float d = triangle(p, vec2(-0.17, 0.85), vec2(0.17, 0.85), vec2(0.13, 1.5));
    d = min(d, triangle(p, vec2(-0.32, 0.8), vec2(-0.02, 0.88), vec2(-0.46, 1.4)));
    return min(d, triangle(p, vec2(0.06, 0.88), vec2(0.34, 0.8), vec2(0.68, 1.22))) - 0.035;
  }
  float crate(vec2 p) { return box(p - vec2(0.0, -1.9), vec2(0.78, 0.5), 0.08); }
  float ropes(vec2 p) {
    float x = abs(p.x);
    return max(abs(x - 0.42 - (-0.9 - p.y) * 0.32) - 0.055, abs(p.y + 1.15) - 0.35);
  }
  float strap(vec2 p) { return box(p - vec2(0.0, -0.12), vec2(1.17, 0.2), 0.06); }

  // Fittings sink into the balloon as it merges with the mass behind the front row.
  float outline(vec2 p, float kind, float armor, float flees) {
    float d = min(body(p, kind), knot(p, kind));
    if (kind > 1.5 && kind < 2.5) d = min(d, fins(p));
    if (kind > 2.5 && kind < 3.5) d = min(d, min(tuft(p), min(crate(p), ropes(p))));
    if (armor > 0.5) d = min(d, strap(p) + vCrowd.y * 0.4);
    if (flees > 0.5) d = min(d, wings(p) + vCrowd.y);
    return d;
  }

  // Raising a colour to a power keeps its shadows rich instead of grey.
  vec3 rubber(vec3 base, vec3 n) {
    float sun = dot(n, normalize(vec3(-0.5, 0.66, 0.56)));
    vec3 deep = pow(base, vec3(1.75)) * vec3(0.5, 0.42, 0.62);
    vec3 lit = min(base * 1.14 + 0.05, vec3(1.0));
    vec3 color = mix(deep, base, smoothstep(-0.52, 0.56, sun));
    color = mix(color, mix(lit, vec3(1.0, 0.96, 0.86), 0.16), smoothstep(0.5, 1.0, sun));
    // The sky lies on its shoulder as a broad soft sheen that bends with the skin.
    vec3 sky = reflect(vec3(0.0, 0.0, -1.0), n);
    color = mix(color, vec3(0.94, 0.98, 1.0), smoothstep(0.25, 0.9, sky.y - sky.x * 0.35) * smoothstep(1.25, 0.6, sky.y - sky.x * 0.2) * 0.2);
    // Light goes in at the top and comes out again, saturated, on the far side.
    float through = smoothstep(0.35, 0.95, -dot(n.xy, vec2(-0.6, 0.8))) * smoothstep(0.02, 0.5, n.z);
    return mix(color, min(base * vec3(1.12, 0.96, 0.9) + vec3(0.1, 0.02, 0.0), vec3(1.0)), through * 0.62);
  }
  /** Polished tin holds a small picture of the yard: sky above, a bright horizon, earth below. */
  vec3 tin(vec3 n) {
    float up = 2.0 * n.z * n.y + (n.y * 0.35 - n.x * 0.16);
    vec3 sky = mix(vec3(0.97, 0.98, 1.0), vec3(0.46, 0.66, 0.93), smoothstep(0.02, 0.85, up));
    vec3 land = mix(vec3(0.3, 0.27, 0.36), vec3(0.8, 0.68, 0.58), smoothstep(-0.02, -0.95, up));
    return mix(land, sky, smoothstep(-0.05, 0.05, up));
  }
  vec3 dome(vec2 q) { return vec3(q, sqrt(max(0.04, 1.0 - dot(q, q)))); }
  float gloss(vec2 p, vec2 at, vec2 size) {
    vec2 h = mat2(0.79, -0.61, 0.61, 0.79) * (p - at);
    return inside((length(h / size) - 1.0) * size.y);
  }

  void main() {
    vec2 p = vP;
    float kind = floor(vKind.x + 0.5);
    float flags = floor(vInner.a + 0.5);
    float armor = mod(flags, 2.0), flees = step(1.5, flags);
    float css = vKind.z, mass = vCrowd.y;
    vec3 base = vBody.rgb;
    float whole = outline(p, kind, armor, flees);
    float chosen = smoothstep(0.1, 0.5, vBody.a), heals = step(0.5, vState.z) * (1.0 - mass);

    // A dark line in the balloon's own hue parts neighbours; a bright one says something.
    float line = css * mix(clamp(0.05 / css, 0.75, 1.3), 3.2, max(chosen, heals * (0.75 - vCrowd.x * 0.45)));
    float shadow = kind == 2.0 ? max(0.55, vCrowd.x) : vCrowd.x;
    bool hasShadow = shadow > 0.005;
    float thrown = hasShadow ? outline(p - vec2(0.1, -0.16), kind, armor, flees) - line : 1.0;
    bool inBadge = heals > 0.0 && vCrowd.x < 0.4 && abs(p.x - 0.79) < 0.46 && abs(p.y - 0.82) < 0.46;
    if (whole - line > vKind.y && thrown > 0.42 && !inBadge) discard;
    // Where the sun meets it the line is hardly more than the balloon's own shade.
    float sunward = smoothstep(-0.3, 1.1, p.y - p.x * 0.75);
    vec3 ink = pow(base, vec3(1.6)) * mix(vec3(0.36, 0.26, 0.42), vec3(0.74, 0.62, 0.7), sunward) + vec3(0.03, 0.02, 0.07);
    // The big ones need an edge that no yellow machine has.
    if (kind == 3.0) ink = mix(vec3(0.36, 0.11, 0.09), vec3(0.66, 0.3, 0.1), sunward);
    // Seen as one of many: a round body in the shade, and no more than a hint of its hue.
    float grey = dot(base, vec3(0.3, 0.55, 0.15));
    vec3 crowd = mix(mix(vec3(grey), vec3(0.45, 0.36, 0.62), 0.55), base, 0.56) * vec3(0.72, 0.68, 0.82);
    crowd *= 0.86 + 0.2 * smoothstep(-0.9, 1.0, p.y - p.x * 0.4);
    ink = mix(ink, crowd * 0.62, mass);
    vec3 color = ink;
    float d = body(p, kind);

    // What sits behind the balloon.
    if (flees > 0.5) color = mix(color, vec3(1.0, 0.98, 0.93) * (0.82 + 0.18 * p.y), inside(wings(p) + mass));
    color = mix(color, rubber(base, normalize(vec3(p.x * 2.0, 0.2, 0.6))) * 0.86, inside(knot(p, kind) + css * 0.4));
    if (kind == 2.0) {
      float f = fins(p);
      color = mix(color, mix(vec3(0.72, 0.84, 0.98), vec3(1.0), smoothstep(-1.0, 0.0, p.y - p.x * 0.4)), inside(f));
      color = mix(color, ink, inside(d - css * 1.1));
    } else if (kind == 3.0) {
      color = mix(color, vec3(1.0, 0.93, 0.75), inside(ropes(p)));
      color = mix(color, mix(vec3(0.93, 0.6, 0.12), vec3(1.0, 0.86, 0.4), smoothstep(0.9, 1.35, p.y)), inside(tuft(p)));
      float c = crate(p);
      vec2 q = p - vec2(0.0, -1.9);
      vec3 wood = mix(vec3(0.56, 0.15, 0.12), vec3(0.87, 0.31, 0.22), smoothstep(-0.5, 0.5, q.y));
      vec3 hay = mix(vec3(0.86, 0.58, 0.14), vec3(1.0, 0.82, 0.34), smoothstep(-0.4, 0.4, q.y));
      color = mix(color, wood, inside(c));
      color = mix(color, hay, inside(box(vec2(abs(q.x) - 0.33, q.y), vec2(0.23, 0.29), 0.03)));
      color = mix(color, ink, inside(d - css * 1.1));
    }

    // The balloon itself.
    vec3 n = dome(p * vec2(0.97, 0.88));
    if (kind == 1.0) {
      // Every petal is a small balloon, turned the way it sits.
      vec2 q = petal(p) - vec2(0.0, 0.72);
      float turn = atan(p.x, p.y), slice = 6.2831853 / PETALS;
      turn = slice * floor(turn / slice + 0.5);
      vec2 leaf = p - 0.72 * vec2(sin(turn), cos(turn));
      n = normalize(mix(dome(p * 0.82), dome(leaf / 0.5), 0.55));
    } else if (kind == 2.0) n = dome(vec2(p.x * 1.15, (p.y + 0.1) * (p.y > -0.1 ? 0.55 : 0.95)));
    else if (kind == 4.0) n = dome(p * 0.86 * (1.0 - 0.06 * abs(p.yx)));
    vec3 skin = rubber(base, n);
    float reach = length(p);
    if (kind == 1.0) {
      // Creases run between the petals to the next layer, which waits inside.
      float crease = abs(petal(p).x) / max(reach, 0.01);
      skin = mix(skin, pow(base, vec3(2.0)) * vec3(0.6, 0.5, 0.7), smoothstep(0.42, 0.62, crease) * 0.75);
      float core = reach - 0.6;
      skin = mix(skin, pow(base, vec3(2.0)) * vec3(0.5, 0.42, 0.6), inside(core - 0.09) * 0.85);
      skin = mix(skin, rubber(vInner.rgb, dome(p / 0.62)), inside(core));
    } else if (kind == 4.0) {
      // The belts bend with the body: the wider it bulges, the wider they look.
      skin = mix(tin(n), tin(n) * base * 1.5, 0.3) * (0.72 + 0.28 * smoothstep(0.0, 0.55, n.z));
      float bulge = 0.8 + 0.28 * n.z;
      float belt = min(abs(p.x), abs(p.y)) - 0.19 * bulge;
      vec3 webbing = rubber(vec3(0.27, 0.4, 0.72), n);
      skin = mix(skin, skin * vec3(0.4, 0.42, 0.58), inside(belt - 0.08) * 0.7);
      skin = mix(skin, webbing, inside(min(belt, belts(p) + 0.0)));
      // A buckle where they cross and a rivet at every end.
      vec2 q = abs(p);
      float far = max(q.x, q.y), near = min(q.x, q.y);
      skin = mix(skin, webbing * 0.42, inside(length(vec2(far - 0.72, near)) - max(0.135, css * 1.6)));
      skin = mix(skin, vec3(1.0, 0.99, 0.95), inside(length(vec2(far - 0.72, near + 0.012)) - max(0.095, css)));
      skin = mix(skin, webbing * 0.42, inside(box(p, vec2(0.27), 0.08)));
      skin = mix(skin, mix(vec3(0.66, 0.72, 0.84), vec3(1.0), smoothstep(-0.2, 0.2, p.y - p.x)), inside(box(p, vec2(0.22), 0.06)));
      skin = mix(skin, webbing * 0.6, inside(box(p, vec2(0.1), 0.03)));
    } else if (kind == 2.0) {
      // One bold arrow, as on the sign for everything that flies too high.
      vec2 q = vec2(abs(p.x), p.y - 0.02);
      float head = max(dot(q - vec2(0.0, 0.86), normalize(vec2(1.0, 0.92))), 0.1 - q.y);
      float mark = min(head, max(q.x - 0.22, max(q.y - 0.3, -0.7 - q.y)));
      skin = mix(skin, pow(base, vec3(2.0)) * 0.5, inside(mark - 0.12) * 0.85);
      skin = mix(skin, vec3(1.0, 0.995, 0.96), inside(mark));
    } else if (kind == 3.0) {
      // Hay carriers glare from under heavy brows, as on their poster.
      vec2 q = vec2(abs(p.x), p.y);
      float brow = dot(q - vec2(0.3, 0.3), normalize(vec2(-0.42, 1.0)));
      float eye = max(length((q - vec2(0.33, 0.13)) / vec2(1.0, 1.15)) - 0.25, brow);
      float lid = max(abs(brow) - 0.085, abs(q.x - 0.34) - 0.31);
      float frown = max(abs(length(p - vec2(0.0, -0.68)) - 0.29) - 0.07, -0.47 - p.y);
      vec3 inkwell = vec3(0.27, 0.13, 0.07);
      skin = mix(skin, vec3(1.0, 0.985, 0.93), inside(eye));
      skin = mix(skin, inkwell, inside(max(length(q - vec2(0.27, 0.1)) - 0.12, brow)));
      skin = mix(skin, inkwell, inside(min(lid, frown)));
    }
    // Light from the sky along the upper edge, from the floor along the lower one.
    float rim = smoothstep(0.3, 0.02, -d) * (1.0 - mass);
    if (kind != 4.0) {
      skin = mix(skin, mix(base, vec3(0.9, 0.97, 1.0), 0.75), rim * smoothstep(0.25, 1.0, p.y - p.x * 0.5) * 0.55);
      skin = mix(skin, mix(base, vec3(1.0, 0.8, 0.55), 0.5), rim * smoothstep(0.35, 1.0, -p.y) * 0.2);
    }
    // A crisp window of light says rubber, whatever the shape.
    vec2 at = kind == 1.0 ? vec2(-0.2, 0.26) : kind == 2.0 ? vec2(-0.46, 0.2) : kind == 4.0 ? vec2(-0.52, 0.56) : vec2(-0.44, 0.52);
    vec2 size = kind == 1.0 ? vec2(0.17, 0.1) : kind == 2.0 ? vec2(0.24, 0.1) : kind == 4.0 ? vec2(0.17, 0.1) : vec2(0.27, 0.145);
    // The window is bright at its upper edge and thins out below, as a curved skin shows it.
    float pane = mix(0.55, 0.98, smoothstep(-size.y, size.y, dot(p - at, normalize(vec2(-0.6, 0.8)))));
    skin = mix(skin, vec3(1.0), gloss(p, at, size * 1.1) * pane * (1.0 - mass));
    // And a small one beside it, as on the balloons seen from the ground.
    skin = mix(skin, vec3(1.0), gloss(p, at + vec2(-0.2, -0.24) * (kind == 1.0 ? 0.6 : 1.0), size * vec2(0.3, 0.42)) * 0.75 * (1.0 - mass));
    color = mix(color, skin, inside(d));

    if (armor > 0.5) {
      // A belt of steel, wide enough to stick out on both sides.
      float s = strap(p) + mass * 0.4;
      vec3 steel = mix(vec3(0.42, 0.5, 0.64), vec3(0.86, 0.91, 0.98), smoothstep(-0.32, 0.1, p.y - p.x * 0.12));
      color = mix(color, ink * 0.8, inside(s - css * 1.1));
      color = mix(color, steel, inside(s));
      color = mix(color, vec3(0.16, 0.2, 0.32), inside(length(vec2(abs(abs(p.x) - 0.5) - 0.36, p.y + 0.12)) - 0.085));
    }

    vec3 edge = mix(ink, vec3(0.4, 0.96, 0.4) * (0.85 + 0.15 * sin(uTime * 4.0 + vState.w)), heals);
    // Cream for what the chosen vehicle can hit, mint for what an ability in hand would.
    edge = mix(edge, mix(vec3(1.0, 0.975, 0.89), vec3(0.37, 0.95, 0.66), step(1.5, vBody.a)), chosen);
    float fill = inside(whole), all = inside(whole - line);
    color = mix(edge, color, fill);

    // It keeps its form in the shade, and a dull spark of its gloss.
    vec3 behind = skin * skin * vec3(0.24, 0.21, 0.3) + skin * vec3(0.5, 0.46, 0.56);
    behind = mix(crowd, behind, 0.86) + vec3(0.42, 0.4, 0.46) * gloss(p, at, size) * 0.7;
    behind *= 0.8 + 0.3 * smoothstep(-1.0, 0.9, p.y - p.x * 0.4);
    color = mix(color, mix(edge, mix(crowd, behind, inside(d)), fill), mass);
    grey = dot(color, vec3(0.3, 0.55, 0.15));
    color = mix(color, mix(vec3(grey), vec3(0.74, 0.68, 0.58), 0.5), vState.y * 0.68);
    // Struck, it lights up but stays the balloon it was.
    color = mix(color, min(vec3(1.0), color * 1.2 + vec3(0.32, 0.31, 0.26)), vState.x * fill);

    // Each one throws a soft shade on those behind it.
    float shade = hasShadow ? (1.0 - smoothstep(-0.15, 0.42, thrown)) * shadow * (0.66 - 0.42 * mass) : 0.0;
    float alpha = all + shade * (1.0 - all);
    vec3 seen = color * all + vec3(0.07, 0.05, 0.16) * (alpha - all);
    // The badge belongs to the same sprite. It turns with it and goes behind the same objects.
    if (heals > 0.0 && vCrowd.x < 0.4) {
      vec2 q = abs(p - vec2(0.79, 0.82));
      float plus = max(min(q.x, q.y) - 0.16, max(q.x, q.y) - 0.39);
      float badge = inside(plus) * heals * (1.0 - smoothstep(0.05, 0.4, vCrowd.x));
      vec3 mint = mix(vec3(0.09, 0.12, 0.23), vec3(0.49, 0.94, 0.54), inside(plus + 0.07));
      seen = mix(seen, mint, badge);
      alpha = mix(alpha, 1.0, badge);
    }
    if (alpha < 0.02) discard;
    // Fade the whole foreground sprite, keeping its rim stronger than the centre.
    // Cutting a hole along the underlying mesh would sever fins, knots and badges.
    float opacity = mix(1.0, mix(0.80, 0.35, fill), vCrowd.z);
    gl_FragColor = vec4(seen, alpha) * opacity;
  }`;

const NAMES = ['aPlace', 'aSize', 'aBody', 'aInner', 'aState', 'aCrowd'] as const;

/**
 * The balloons seen from above, where one is some thirty pixels tall: each a single picture
 * that faces the camera, with an outline of its own. They are drawn from the back to the
 * front, testing against the real depth of opaque vehicles, tools and scenery. A crowd
 * preference affects ordering within this one transparent batch only.
 */
export class BalloonSprites implements BalloonDrawer {
  readonly group = new Group();
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly geometry = spritePlane();
  private readonly attributes: InstancedBufferAttribute[];
  /** What was added this frame, six times four numbers each, and the order to draw it in. */
  private readonly added: Float32Array;
  private readonly depth: Float32Array;
  private readonly order: number[] = [];
  private count = 0;

  constructor(private readonly limit: number) {
    const { geometry } = this;
    this.attributes = NAMES.map((name) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(limit * 4), 4);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
      return attribute;
    });
    this.added = new Float32Array(limit * NAMES.length * 4);
    this.depth = new Float32Array(limit);
    const uniforms = { uTime: { value: 0 }, uScale: { value: 20 }, uRatio: { value: 1 } };
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader,
        fragmentShader: fragmentShader.replace('PETAL_COUNT', '5.0'),
        uniforms,
        transparent: true,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.onBeforeRender = (renderer) => {
      uniforms.uRatio.value = renderer.getPixelRatio();
      mesh.material.uniformsNeedUpdate = true;
    };
    // Over shadows, scraps and ground markers. Transparent edges never occlude later passes.
    mesh.renderOrder = 2.5;
    this.group.add(mesh);
    this.mesh = mesh;
  }

  begin() {
    this.count = 0;
  }

  add(
    b: BalloonLook,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    tilt: number,
    flash = 0,
    dim = 0,
    outline = 0,
    regen = 0,
    seed = 0,
    tight = 0,
    shade = 0,
    veil = 0,
  ) {
    if (this.count >= this.limit) return;
    const { body, inner, plain } = balloonPaint(b);
    const [wide, tall] = BUILD[b.kind];
    const kind = plain ? 0 : CODE[b.kind];
    const flags = (b.armor && b.kind !== 'armored' ? 1 : 0) + (b.fleeing ? 2 : 0);
    const o = this.count++ * NAMES.length * 4;
    const out = this.added;
    out[o] = x;
    out[o + 1] = y;
    out[o + 2] = z;
    out[o + 3] = tilt;
    out[o + 4] = width;
    out[o + 5] = (height * wide) / tall;
    out[o + 6] = kind;
    out[o + 7] = b.sortLift ?? 0;
    out[o + 8] = body[0];
    out[o + 9] = body[1];
    out[o + 10] = body[2];
    out[o + 11] = outline;
    out[o + 12] = inner[0];
    out[o + 13] = inner[1];
    out[o + 14] = inner[2];
    out[o + 15] = flags;
    out[o + 16] = flash;
    out[o + 17] = dim;
    out[o + 18] = regen;
    out[o + 19] = seed;
    out[o + 20] = tight;
    out[o + 21] = shade;
    out[o + 22] = veil;
    out[o + 23] = 0;
  }

  commit(time: number, _width: number, _height: number, camera: OrthographicCamera) {
    const { count, added, depth, order, attributes } = this;
    const step = NAMES.length * 4;
    const m = camera.matrixWorld.elements;
    const tx = m[8],
      ty = m[9],
      tz = m[10];
    order.length = count;
    for (let i = 0; i < count; i++) {
      order[i] = i;
      const base = i * step;
      const lift = added[base + 7]; // aSize.w is only used for sorting.
      depth[i] = added[base] * tx + added[base + 1] * ty + added[base + 2] * tz + lift;
    }
    order.sort((a, b) => depth[a] - depth[b]);
    const a0 = attributes[0].array,
      a1 = attributes[1].array,
      a2 = attributes[2].array,
      a3 = attributes[3].array,
      a4 = attributes[4].array,
      a5 = attributes[5].array;
    for (let to = 0; to < count; to++) {
      const src = order[to] * step;
      const dst = to * 4;
      a0[dst] = added[src];
      a0[dst + 1] = added[src + 1];
      a0[dst + 2] = added[src + 2];
      a0[dst + 3] = added[src + 3];
      a1[dst] = added[src + 4];
      a1[dst + 1] = added[src + 5];
      a1[dst + 2] = added[src + 6];
      a1[dst + 3] = added[src + 7];
      a2[dst] = added[src + 8];
      a2[dst + 1] = added[src + 9];
      a2[dst + 2] = added[src + 10];
      a2[dst + 3] = added[src + 11];
      a3[dst] = added[src + 12];
      a3[dst + 1] = added[src + 13];
      a3[dst + 2] = added[src + 14];
      a3[dst + 3] = added[src + 15];
      a4[dst] = added[src + 16];
      a4[dst + 1] = added[src + 17];
      a4[dst + 2] = added[src + 18];
      a4[dst + 3] = added[src + 19];
      a5[dst] = added[src + 20];
      a5[dst + 1] = added[src + 21];
      a5[dst + 2] = added[src + 22];
      a5[dst + 3] = added[src + 23];
    }
    const { uniforms } = this.mesh.material;
    uniforms.uTime.value = time;
    uniforms.uScale.value = camera.zoom;
    this.geometry.instanceCount = count;
    this.mesh.visible = count > 0;
    if (!count) return;
    for (const attribute of attributes) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * 4);
      attribute.needsUpdate = true;
    }
  }

  dispose() {
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
