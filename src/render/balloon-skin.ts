/**
 * What makes rubber look like rubber, for every balloon that is a real solid. `p` is the place on
 * it as the player sees it: (0, 0) in the middle, length 1 at the edge.
 */
export const SKIN = /* glsl */ `
  /** The world in a balloon: clouds over a dark row of roofs and trees, and the warm ground. */
  vec3 mirrored(vec3 r, float turn) {
    float a = atan(r.x, r.z) + turn;
    vec3 sky = mix(vec3(0.92, 0.95, 0.93), vec3(0.34, 0.64, 0.95), smoothstep(0.04, 0.75, r.y));
    float cloud = sin(a * 3.0 + 1.0) * 0.5 + sin(a * 7.0 - r.y * 5.0) * 0.32 + 0.3 - abs(r.y - 0.4) * 2.6;
    sky = mix(sky, vec3(1.0), smoothstep(0.05, 0.45, cloud) * 0.9);
    float roofs = 0.07 + 0.05 * sin(a * 4.0) + 0.04 * smoothstep(-0.2, 0.2, sin(a * 11.0 + 2.0));
    vec3 land = mix(vec3(0.16, 0.2, 0.17), vec3(0.78, 0.62, 0.42), smoothstep(-0.02, -0.55, r.y));
    return mix(land, sky, smoothstep(-0.015, 0.025, r.y - roofs));
  }
  /** Direction in the world that is mirrored where the skin has this normal, both in view space. */
  vec3 bounced(vec3 v, vec3 eye) { return (vec4(reflect(-eye, v), 0.0) * viewMatrix).xyz; }
  /** Thin in the middle, where light comes through both skins, thick and deep toward the rim. */
  vec3 latex(vec3 color, vec3 base, vec2 p, float facing, vec3 r, float turn, float shine) {
    float thick = 1.0 - facing;
    vec3 thin = min(base * 1.14 + vec3(0.09, 0.07, 0.03), vec3(1.0));
    // Sun that has gone in above comes out again at the far side, and pools there.
    color = mix(color, thin, smoothstep(0.62, 0.0, length(p - vec2(0.38, -0.42))) * 0.5);
    color = mix(color, pow(base, vec3(1.6)) * vec3(0.86, 0.8, 0.88), smoothstep(0.3, 0.8, thick) * 0.5);
    float gleam = (0.022 + 0.62 * pow(thick, 2.1)) * shine;
    return mix(color, mirrored(r, turn), min(gleam, 0.7));
  }
  /** The sun on it: a window that bends with the skin, sharp outside and melting inward, and a spark. */
  float pane(vec2 p, float blur, float turn) {
    float r = length(p), a = atan(p.x, p.y) + 0.74 + turn;
    float w = 0.03 + blur * 0.25 + fwidth(r);
    float band = smoothstep(0.88 + w, 0.88 - w, r) * smoothstep(0.5 - blur * 0.3, 0.84, r);
    float bent = band * smoothstep(0.44 + w * 1.4, 0.44 - w * 1.4, abs(a));
    // A glazing bar parts it, unless it is too small to see.
    bent *= 1.0 - 0.75 * smoothstep(0.045 + w, 0.045 - w, abs(a - 0.12)) * (1.0 - smoothstep(0.03, 0.09, w));
    vec2 to = vec2(sin(-0.74 - turn), cos(-0.74 - turn)) * 0.6;
    float spark = exp(-dot(p - to, p - to) * 70.0 / (1.0 + blur * 8.0));
    return clamp(bent * 0.92 + spark * 0.75, 0.0, 1.0);
  }`;
