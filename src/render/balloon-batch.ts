import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Object3D,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BalloonKind } from '../sim/data';
import { SKIN } from './balloon-skin';
import { balloonPaint, type BalloonDrawer, type BalloonLook } from './balloon-look';
import { merge, paint, PropBatch } from './toon-props';
import { rgb } from './sprites';

const CODE: Record<BalloonKind, number> = { basic: 0, layered: 1, high: 2, carrier: 3, armored: 4 };

/** Radius of the unit balloon at height y in [-1, 1]: round crown, tapered neck. */
function profile(y: number) {
  const round = Math.sqrt(Math.max(0, 1 - y * y));
  return round * (y < 0 ? 1 - 0.17 * y * y : 1);
}

function bodyGeometry() {
  const rows = 18;
  const points: Vector2[] = [];
  for (let i = 0; i <= rows; i++) {
    const y = -Math.cos((i / rows) * Math.PI);
    points.push(new Vector2(Math.max(0.0001, profile(y)), y));
  }
  const body = new LatheGeometry(points, 40);
  const knot = new LatheGeometry(
    [
      [0.0001, -1.16],
      [0.15, -1.2],
      [0.17, -1.17],
      [0.075, -1.04],
      [0.05, -0.97],
    ].map(([x, y]) => new Vector2(x, y)),
    9,
  );
  const string = new TubeGeometry(
    new CatmullRomCurve3([
      new Vector3(0, -1.16, 0),
      new Vector3(0.07, -1.55, 0.04),
      new Vector3(-0.07, -2, -0.04),
      new Vector3(0.03, -2.4, 0),
    ]),
    6,
    0.03,
    3,
  );
  const parts = [body, knot, string].map((source, part) => {
    const geometry = source.toNonIndexed();
    source.dispose();
    geometry.deleteAttribute('uv');
    const count = geometry.attributes.position.count;
    geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(count).fill(part), 1));
    return geometry;
  });
  return merge(parts);
}

const shared = /* glsl */ `
  attribute float aPart;
  attribute vec4 aBody;
  attribute vec4 aInner;
  attribute vec4 aState;
  attribute vec4 aCrowd;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;
  varying vec3 vToEye;
  varying vec3 vBody;
  varying vec4 vInner;
  varying vec4 vState;
  varying vec4 vCrowd;
  varying float vPart;
  void main() {
    vec3 at = position;
    // A carrier hangs its crate from ropes instead of trailing a string.
    if (aPart > 1.5 && abs(aInner.a - 3.0) < 0.5) at = vec3(0.0);
    mat3 basis = mat3(instanceMatrix);
    vec3 turned = normal;
    float kind = aInner.a, skin = 1.0 - step(0.5, aPart);
    if (skin > 0.5 && kind > 3.5) {
      // Plates press the rubber into a box with round edges.
      vec3 q = position / max(length(position), 1e-4), q2 = q * q, q4 = q2 * q2;
      at *= 0.95 / pow(q4.x + q4.y + q4.z, 0.25);
      turned = normalize(mix(normal, q2 * q, 0.8));
    } else if (kind > 1.5 && kind < 2.5) {
      // A high-flyer runs to a point.
      float rise = max(0.0, at.y) * skin;
      float girth = max(1e-4, sqrt(max(0.0, 1.0 - rise * rise)));
      at.xz *= mix(1.0, pow(max(0.0, 1.0 - rise), 0.72) / girth, step(1e-3, rise)) * mix(1.0, 0.86, skin);
      at.y += rise * 0.2;
      turned = normalize(normal + vec3(0.0, 0.3 * rise, 0.0));
    }
    vec3 n = turned / vec3(dot(basis[0], basis[0]), dot(basis[1], basis[1]), dot(basis[2], basis[2]));
    vWorldNormal = normalize(basis * n);
    vViewNormal = normalize(normalMatrix * vWorldNormal);
    vec4 view = modelViewMatrix * instanceMatrix * vec4(at, 1.0);
    if (skin > 0.5 && kind > 0.5 && kind < 1.5) {
      // Layered ones are a blossom of five petals that faces whoever looks.
      vec3 middle = (modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vec3 toward = normalize(-middle), aside = normalize(cross(vec3(0.0, 1.0, 0.0), toward));
      vec3 over = cross(toward, aside), out3 = view.xyz - middle;
      vec2 flat2 = vec2(dot(out3, aside), dot(out3, over));
      float far = length(flat2) / max(length(out3), 1e-4);
      float lobe = pow(abs(cos(atan(flat2.x, flat2.y) * 2.5)), 0.7);
      float grow = mix(1.0, mix(0.82, 1.17, lobe), smoothstep(0.45, 1.0, far));
      view.xyz += (aside * flat2.x + over * flat2.y) * (grow - 1.0);
    }
    vToEye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-view.xyz);
    vBody = aBody.rgb;
    vInner = aInner;
    vState = aState;
    vCrowd = aCrowd;
    vPart = aPart;
    gl_Position = projectionMatrix * view;
    HULL
    #ifdef SOLID
      // Balloons that turned to glass in the driver's view are drawn by the pass for these.
      if (aCrowd.z > 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    #endif
    #ifdef GLASS
      // Outlined solid targets may also be in the leading group.
      if (aCrowd.z <= 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    #endif
  }`;
const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uGhost;
  varying vec3 vWorldNormal;
  varying vec3 vViewNormal;
  varying vec3 vToEye;
  varying vec3 vBody;
  varying vec4 vInner;
  varying vec4 vState;
  varying vec4 vCrowd;
  varying float vPart;
  float inside(float d) { return clamp(0.5 - d / max(fwidth(d), 1e-5), 0.0, 1.0); }
  // Shading rubber by raising it to a power keeps shadows rich instead of grey.
  vec3 rubber(vec3 base, float height, float sun) {
    vec3 deep = pow(base, vec3(1.75)) * vec3(0.66, 0.6, 0.76);
    vec3 color = mix(deep, base, smoothstep(-0.75, 0.3, height + sun * 0.65));
    // Toward the light a colour gets brighter in its own hue before it gets paler.
    vec3 lit = min(base * 1.22 + 0.03, vec3(1.0));
    return mix(color, mix(lit, vec3(1.0, 0.95, 0.8), 0.16), smoothstep(0.3, 1.2, height * 0.55 + sun * 0.75));
  }
  ${SKIN}
  float arrow(vec2 p) {
    vec2 q = vec2(abs(p.x), p.y);
    float head = max(dot(q - vec2(0.0, 0.78), normalize(vec2(1.0, 0.86))), 0.02 - q.y);
    float shaft = max(q.x - 0.235, max(q.y - 0.2, -0.66 - q.y));
    return min(head, shaft);
  }
  void main() {
    vec3 n = normalize(vWorldNormal);
    vec3 eye = normalize(vToEye);
    vec3 v = normalize(vViewNormal);
    float facing = clamp(dot(v, eye), 0.0, 1.0);
    // Position on the balloon as the player sees it: (0, 0) centre, length 1 the edge.
    vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), eye));
    vec2 p = vec2(dot(v, across), dot(v, cross(eye, across)));
    float r = length(p);
    float sun = dot(v, normalize(vec3(-0.5, 0.62, 0.6)));
    vec3 color;
    if (vPart > 1.5) {
      color = vec3(1.0, 0.96, 0.87) * (0.72 + 0.28 * n.y);
    } else if (vPart > 0.5) {
      color = rubber(vBody, n.y, sun) * 0.9;
    } else {
      color = rubber(vBody, n.y, sun);
      float mark = vInner.a, turn = vState.w;
      vec3 around = bounced(v, eye);
      if (mark > 3.5) {
        // Foil, not rubber: it mirrors far more, and puckers along its seams.
        vec2 seam = abs(fract(p * vec2(9.0, 7.0)) - 0.5);
        float pucker = smoothstep(0.55, 0.95, r) * (seam.x + seam.y - 0.5);
        vec3 foil = mirrored(normalize(around + vec3(pucker * 0.5)), turn);
        color = mix(color, foil * mix(vBody * 1.7, vec3(1.0), 0.35), 0.62);
      }
      // In a crowd a balloon is small on the screen, so its mark fills more of it.
      float grown = vCrowd.w;
      if (mark > 0.5 && mark < 1.5) {
        // The next layer waits inside, seen through a clear outer skin.
        vec2 q = (p - vec2(0.0, -0.05)) / vec2(0.62);
        float d = length(q);
        float height = sqrt(max(0.0, 1.0 - d * d));
        float glow = dot(vec3(q, height), normalize(vec3(-0.45, 0.6, 0.6)));
        vec3 inner = rubber(vInner.rgb, q.y * 0.8, glow);
        color = mix(color, pow(vBody, vec3(1.9)) * 0.72, (1.0 - smoothstep(0.98, 1.2, d)) * 0.75);
        // Creases between the petals, up to the next layer.
        float turn = abs(fract(atan(p.x, p.y) * 0.795775 + 0.5) - 0.5) * 2.0;
        color = mix(color, pow(vBody, vec3(2.0)) * vec3(0.6, 0.5, 0.7), smoothstep(0.72, 1.0, turn) * 0.7);
        color = mix(color, inner, inside(d - 0.98));
      } else if (mark > 1.5 && mark < 2.5) {
        float d = arrow(p / (0.74 * grown));
        color = mix(color, pow(vBody, vec3(2.0)) * 0.55, inside(d - 0.13) * 0.9);
        color = mix(color, vec3(1.0, 0.995, 0.96), inside(d));
      }
      if (mark > 2.5 && mark < 3.5) {
        // Hay carriers glare from under heavy brows, whichever side they are seen from.
        vec2 q = vec2(abs(p.x), p.y);
        float brow = dot(q - vec2(0.3, 0.3), normalize(vec2(-0.42, 1.0)));
        float eye = max(length((q - vec2(0.31, 0.13)) / vec2(1.0, 1.15)) - 0.2, brow);
        float lid = max(abs(brow) - 0.055, abs(q.x - 0.32) - 0.27);
        float frown = max(abs(length(p - vec2(0.0, -0.66)) - 0.26) - 0.045, -0.48 - p.y);
        vec3 inkwell = vec3(0.27, 0.13, 0.07);
        color = mix(color, vec3(1.0, 0.985, 0.93), inside(eye));
        color = mix(color, inkwell, inside(max(length(q - vec2(0.26, 0.11)) - 0.095, brow)));
        color = mix(color, inkwell, inside(min(lid, frown)));
      }
      color = latex(color, vBody, p, facing, around, turn, 1.0 - vCrowd.y * 0.6);
      // A deep edge on the shaded side separates balloons of one colour in a crowd.
      color = mix(color, pow(vBody, vec3(2.0)) * vec3(0.5, 0.46, 0.6),
        smoothstep(0.42, 0.1, facing) * smoothstep(0.45, -0.35, p.y - p.x * 0.5) * 0.72);
      // Sky light wraps the upper edge, light from the floor warms the lower one.
      float rim = pow(1.0 - facing, 2.6);
      color = mix(color, mix(vBody, vec3(0.86, 0.96, 1.0), 0.72), rim * smoothstep(-0.1, 0.8, p.y - p.x * 0.35) * 0.85);
      color = mix(color, mix(vBody, vec3(1.0, 0.8, 0.52), 0.5), rim * smoothstep(0.2, 0.95, -p.y) * 0.22);
      // Ink gathers where balloons press together, and light no longer reaches the rims.
      color = mix(color, pow(vBody, vec3(1.7)) * vec3(0.5, 0.44, 0.6),
        smoothstep(0.62, 0.3, facing) * vCrowd.x * 0.6);
      // The sun lies on it like a window.
      float window = pane(p, 0.0, (fract(turn * 0.37) - 0.5) * 0.3);
      color = mix(color, vec3(1.0, 0.995, 0.97), window * (1.0 - vState.y * 0.8) * (1.0 - vCrowd.y * 0.75));
      float under = smoothstep(0.045, 0.0, abs(r - 0.82)) * smoothstep(0.62, 0.95, dot(p / max(r, 0.01), vec2(0.66, -0.75)));
      color += under * 0.2 * (vec3(1.0) - color);
      // Regenerating balloons breathe with a pale green edge.
      float pulse = 0.55 + 0.45 * sin(uTime * 4.0 + vState.w);
      color = mix(color, vec3(0.75, 1.0, 0.72), vState.z * pulse * smoothstep(0.55, 0.05, facing) * 0.9);
    }
    float grey = dot(color, vec3(0.3, 0.55, 0.15));
    color = mix(color, mix(vec3(grey), vec3(0.74, 0.68, 0.58), 0.5), vState.y * 0.68);
    // Balloons deeper in the pile fall into its shade, so the layers separate.
    color = mix(color, (color * 0.86 + grey * 0.06) * vec3(0.7, 0.68, 0.92), vCrowd.y);
    color = mix(color, vec3(1.0, 0.99, 0.94), vState.x);
    #ifdef GLASS
      // A clean rim, the window highlight and a breath of colour in between.
      float edge = smoothstep(0.62, 0.12, facing);
      float clear = 0.1 + edge * 0.6 + smoothstep(0.86, 1.0, min(color.r, min(color.g, color.b))) * 0.5;
      if (vPart > 0.5) clear = 0.4;
      gl_FragColor = vec4(mix(color, vec3(1.0), edge * 0.25 * vCrowd.z), mix(1.0, min(clear, 1.0), vCrowd.z));
    #else
      gl_FragColor = vec4(color, mix(1.0, vCrowd.z, uGhost));
    #endif
  }`;

// Tints of steel and hay from the top of a pile to its depths.
const SHADES = ['#f4f6fa', '#d3d5e2', '#b2b3ca', '#9192b1', '#737497'];
const RIVETS = 6;
/**
 * One steel strap around the unit circle, lying flat, with dark edges and bright rivets.
 */
function strap(half: number, bulge: number) {
  const steel = ['#2b3752', '#2b3752', '#6f81a1', '#8a9bb8', '#2b3752', '#2b3752'];
  const points = [
    [0.93, -half],
    [bulge, -half],
    [bulge + 0.03, -half * 0.62],
    [bulge + 0.03, half * 0.62],
    [bulge, half],
    [0.93, half],
  ].map(([x, y]) => new Vector2(x, y));
  const ring = new LatheGeometry(points, 36);
  const colors = new Float32Array(ring.attributes.position.count * 3);
  for (let i = 0; i < colors.length / 3; i++) colors.set(rgb(steel[i % points.length]), i * 3);
  ring.setAttribute('aPaint', new BufferAttribute(colors, 3));
  ring.deleteAttribute('uv');
  const parts: BufferGeometry[] = [ring.toNonIndexed()];
  ring.dispose();
  for (let i = 0; i < RIVETS; i++) {
    const angle = ((i + 0.5) / RIVETS) * Math.PI * 2;
    const rivet = new SphereGeometry(half * 0.62, 6, 4);
    rivet.translate(Math.sin(angle) * (bulge + 0.04), 0, Math.cos(angle) * (bulge + 0.04));
    parts.push(paint(rivet, '#ffffff'));
  }
  return merge(parts);
}
/** Two straps crossing over the crown and one around the waist, fitted to the plated body. */
function harnessGeometry() {
  const over = (turn: number) =>
    strap(0.17, 1.03)
      .rotateX(Math.PI / 2)
      .rotateY(turn);
  const harness = merge([over(0), over(Math.PI / 2), strap(0.17, 1.03)]);
  const at = harness.attributes.position,
    v = new Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    // The same boxy shape the shader gives the rubber.
    const size = v.length();
    v.multiplyScalar(squared(v.x / size, v.y / size, v.z / size));
    at.setXYZ(i, v.x, v.y, v.z);
  }
  return harness;
}
/** How far the plated body reaches, as a multiple of the sphere's radius. */
const squared = (x: number, y: number, z: number) => 0.95 / (x ** 4 + y ** 4 + z ** 4) ** 0.25;

/** Hay crate slung below a carrier; the origin is the balloon's knot. */
function crateGeometry() {
  const parts: BufferGeometry[] = [];
  const box = (size: [number, number, number], at: [number, number, number], hue: string) =>
    parts.push(paint(new BoxGeometry(...size).translate(...at), hue));
  const y = -0.78;
  box([1.12, 0.66, 0.88], [0, y, 0], '#f0b840');
  for (const x of [-0.3, 0.3]) box([0.1, 0.7, 0.92], [x, y, 0], '#a83a2b');
  for (const side of [-1, 1]) {
    box([1.24, 0.12, 0.12], [0, y - 0.31, side * 0.44], '#a83a2b');
    box([1.24, 0.12, 0.12], [0, y + 0.33, side * 0.44], '#d65a42');
    box([0.12, 0.12, 0.98], [side * 0.56, y + 0.33, 0], '#d65a42');
    box([0.12, 0.12, 0.98], [side * 0.56, y - 0.31, 0], '#a83a2b');
    for (const end of [-1, 1]) box([0.12, 0.7, 0.12], [side * 0.56, y, end * 0.44], '#bf4a35');
  }
  // Straw tufts break up the top.
  for (let i = 0; i < 6; i++)
    parts.push(
      paint(
        new BoxGeometry(0.34, 0.07, 0.07)
          .rotateY(i * 1.9)
          .rotateZ(0.3 * (i % 2 ? 1 : -1))
          .translate((i % 3) * 0.3 - 0.3, y + 0.36, (i % 2) * 0.36 - 0.18),
        '#ffda75',
      ),
    );
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const top = new Vector3(0, 0.06, 0),
        end = new Vector3(x * 0.56, y + 0.36, z * 0.44);
      const rope = new CylinderGeometry(0.035, 0.035, top.distanceTo(end), 4);
      const holder = new Object3D();
      holder.position.copy(top).add(end).multiplyScalar(0.5);
      holder.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), end.sub(top).normalize());
      holder.updateMatrix();
      parts.push(paint(rope.applyMatrix4(holder.matrix), '#fff0cc'));
    }
  // And a tuft of straw on the balloon's crown, which its outline shows from afar.
  for (let i = 0; i < 5; i++)
    parts.push(
      paint(
        new CylinderGeometry(0, 0.1, i ? 0.42 : 0.58, 5)
          .translate(0, 0.2, 0)
          .rotateZ(i ? 0.6 : 0.1)
          .translate(i ? -0.1 : 0, 2.13, 0)
          .rotateY(i * 1.7),
        i ? '#f0b840' : '#ffda75',
      ),
    );
  return merge(parts);
}

/** Four swept fins under a high-flyer: with its pointed crown they make a dart of it. */
function tailGeometry() {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++)
    parts.push(
      paint(
        new CylinderGeometry(0.05, 0.42, 0.95, 4)
          .scale(1, 1, 0.2)
          // The point under the balloon, the broad side away from it.
          .rotateZ(2.35)
          .translate(0.72, -0.72, 0)
          .rotateY((i * Math.PI) / 2 + Math.PI / 4),
        i % 2 ? '#e4effc' : '#ffffff',
      ),
    );
  return merge(parts);
}

/** A pair of feathered wings for balloons that run away. */
function finGeometry() {
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++)
      parts.push(
        paint(
          new BoxGeometry(0.95 - i * 0.18, 0.1, 0.32)
            .translate(side * (0.5 - i * 0.07), 0, 0)
            .rotateY(side * (0.22 + i * 0.3))
            .rotateZ(side * (0.42 - i * 0.12))
            .translate(side * 0.8, 0.2 - i * 0.17, -i * 0.1),
          i ? '#ffeecb' : '#fffaf0',
        ),
      );
  return merge(parts);
}

/**
 * All balloons as the driver sees them, in at most eight draw calls: rubber, outline, straps,
 * harnesses, crates, tails, wings and the glass ones close to the seat.
 */
export class BalloonBatch implements BalloonDrawer {
  readonly group = new Group();
  private readonly body: InstancedMesh<BufferGeometry, ShaderMaterial>;
  /** Balloons close to the seat turn to glass. */
  private readonly glass: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private readonly hull: InstancedMesh<BufferGeometry, ShaderMaterial>;
  private readonly bands: PropBatch;
  private readonly harnesses: PropBatch;
  private readonly crates: PropBatch;
  private readonly tails: PropBatch;
  private readonly wings: PropBatch;
  private readonly paintBody: InstancedBufferAttribute;
  private readonly inner: InstancedBufferAttribute;
  private readonly state: InstancedBufferAttribute;
  private readonly crowd: InstancedBufferAttribute;
  private readonly object = new Object3D();
  private count = 0;
  private veiled = 0;
  private outlined = 0;

  constructor(private readonly limit: number) {
    const geometry = bodyGeometry();
    const attribute = (name: string) => {
      const value = new InstancedBufferAttribute(new Float32Array(limit * 4), 4);
      value.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, value);
      return value;
    };
    this.paintBody = attribute('aBody');
    this.inner = attribute('aInner');
    this.state = attribute('aState');
    this.crowd = attribute('aCrowd');
    const time = { value: 0 };
    const rubber = (glass: boolean) =>
      new InstancedMesh(
        geometry,
        new ShaderMaterial({
          vertexShader: shared.replace('HULL', ''),
          fragmentShader,
          defines: glass ? { GLASS: '' } : { SOLID: '' },
          uniforms: { uTime: time },
          transparent: glass,
          depthWrite: !glass,
          toneMapped: false,
        }),
        limit,
      );
    this.body = rubber(false);
    this.glass = rubber(true);
    const hull = new InstancedMesh(
      geometry,
      new ShaderMaterial({
        vertexShader: `uniform vec2 uScreen;\n${shared.replace(
          'HULL',
          /* glsl */ `
          float line = aBody.a * 5.2;
          vec2 push = normalize(vViewNormal.xy + vec2(1e-5));
          gl_Position.xy += push * line / uScreen * gl_Position.w;
          gl_Position.z += 0.0004 * gl_Position.w;
          vCrowd.x = aBody.a;
          if (line < 0.1 || aPart > (aBody.a > 0.02 ? 1.5 : 0.5)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`,
        )}`,
        fragmentShader: /* glsl */ `
          varying vec3 vBody;
          varying vec4 vState;
          varying vec4 vCrowd;
          void main() {
            vec3 color = vec3(1.0, 0.975, 0.89);
            gl_FragColor = vec4(color, 1.0);
          }`,
        uniforms: { uScreen: { value: new Vector2(1600, 900) } },
        side: BackSide,
        toneMapped: false,
      }),
      limit,
    );
    hull.instanceMatrix = this.glass.instanceMatrix = this.body.instanceMatrix;
    this.hull = hull;
    for (const mesh of [this.body, hull, this.glass]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      mesh.count = 0;
    }
    this.body.castShadow = true;
    this.bands = new PropBatch(strap(0.2, 1.05), limit, { shine: 1 });
    this.harnesses = new PropBatch(harnessGeometry(), limit, { shine: 1 });
    this.crates = new PropBatch(crateGeometry(), limit);
    this.tails = new PropBatch(tailGeometry(), limit);
    this.wings = new PropBatch(finGeometry(), limit);
    this.group.add(this.body, hull, this.glass);
    for (const batch of this.props) this.group.add(batch.mesh);
  }

  private get props() {
    return [this.bands, this.harnesses, this.crates, this.tails, this.wings];
  }

  begin() {
    this.count = this.veiled = this.outlined = 0;
    for (const batch of this.props) batch.begin();
  }

  /** Outlined balloons and those with a `veil`, which turn to glass, have to come first. */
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
    fittings = 1,
  ) {
    if (this.count >= this.limit) return;
    const i = this.count++,
      o = this.object;
    o.position.set(x, y, z);
    o.rotation.set(tilt * 0.6, b.heading, tilt);
    o.scale.set(width, height, width);
    o.updateMatrix();
    this.body.setMatrixAt(i, o.matrix);
    const { body, inner, plain } = balloonPaint(b);
    this.paintBody.setXYZW(i, body[0], body[1], body[2], outline);
    this.inner.setXYZW(i, inner[0], inner[1], inner[2], plain ? 0 : CODE[b.kind]);
    this.state.setXYZW(i, flash, dim, regen, seed);
    this.crowd.setXYZW(i, tight, shade, veil, 1);
    if (veil > 0.02) this.veiled = this.count;
    if (outline > 0.02) this.outlined = this.count;
    const glare =
      flash > 0.35 ? '#ffffff' : SHADES[Math.min(SHADES.length - 1, Math.round(shade * 4))];
    if (fittings < 0.05) return;
    if (b.kind === 'armored') {
      o.scale.multiplyScalar(fittings);
      this.harnesses.add(o, glare, dim);
    } else if (b.armor) {
      const girth = profile(0.02);
      o.scale.set(width * girth, height, width * girth).multiplyScalar(fittings);
      this.bands.add(o, glare, dim);
    }
    if (b.kind === 'carrier') {
      o.position.set(x, y - height * 1.02, z);
      o.rotation.set(0, b.heading, tilt * 1.6);
      o.scale.setScalar(width * fittings);
      this.crates.add(o, glare, dim);
    }
    if (b.kind === 'high') {
      o.position.set(x, y, z);
      o.rotation.set(tilt * 0.6, b.heading, tilt);
      o.scale.setScalar(width * fittings);
      this.tails.add(o, glare, dim);
    }
    if (b.fleeing) {
      o.position.set(x, y, z);
      o.rotation.set(0, b.heading, 0);
      o.scale.setScalar(width * fittings);
      this.wings.add(o, glare, dim);
    }
  }

  commit(time: number, screenWidth: number, screenHeight: number) {
    this.body.material.uniforms.uTime.value = time;
    this.hull.material.uniforms.uScreen.value.set(screenWidth, screenHeight);
    this.body.count = this.count;
    this.hull.count = this.outlined;
    this.body.visible = this.count > 0;
    this.glass.count = this.veiled;
    this.glass.visible = this.veiled > 0;
    this.hull.visible = this.count > 0 && this.outlined > 0;
    if (this.count)
      for (const attribute of [
        this.body.instanceMatrix,
        this.paintBody,
        this.inner,
        this.state,
        this.crowd,
      ]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, this.count * attribute.itemSize);
        attribute.needsUpdate = true;
      }
    for (const batch of this.props) batch.commit();
  }

  dispose() {
    this.body.geometry.dispose();
    this.body.material.dispose();
    this.hull.material.dispose();
    this.glass.material.dispose();
    this.body.dispose();
    for (const batch of this.props) batch.dispose();
  }
}
