import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  ReplaceStencilOp,
  ShaderMaterial,
  Shape,
  Sphere,
  SphereGeometry,
  TorusGeometry,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { RoundedBoxGeometry } from 'three-stdlib';
import { bent, type Bend } from './bend';
import { merge, paint } from './toon-props';

export type Vec = [number, number, number];
interface Turn {
  rx?: number;
  ry?: number;
  rz?: number;
}

const UP = new Vector3(0, 1, 0);
/** Track links pass by every so many metres: a few pixels each in the overview. */
const PITCH = 0.36;

/**
 * Collects the broad painted solids of one moving part into a single geometry. Meant for
 * the overview, where a metre is some twenty pixels: nothing here should be under 0.08 m.
 */
export class Toy {
  private readonly parts: BufferGeometry[] = [];
  /** Every solid as a ball, for whoever has to keep clear of the vehicle. */
  private readonly balls: Sphere[] = [];

  add(source: BufferGeometry, hue: string, at: Vec = [0, 0, 0], turn: Turn = {}) {
    const part = paint(source, hue);
    if (part !== source) source.dispose();
    part.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(turn.rx ?? 0, turn.ry ?? 0, turn.rz ?? 0)),
        new Vector3(1, 1, 1),
      ),
    );
    if (!part.attributes.aBelt)
      part.setAttribute(
        'aBelt',
        new BufferAttribute(new Float32Array(part.attributes.position.count * 2), 2),
      );
    part.computeBoundingSphere();
    this.balls.push(part.boundingSphere!.clone());
    this.parts.push(part);
    return this;
  }

  /** How many solids there are so far, to bend what comes after. */
  get count() {
    return this.parts.length;
  }
  /** Bends all solids since `first`, as they lie around the point. */
  bendFrom(first: number, [x, y, z]: Vec, bend: Bend) {
    const into = new Matrix4().makeTranslation(-x, -y, -z);
    for (let i = first; i < this.parts.length; i++) {
      const straight = this.parts[i];
      this.parts[i] = bent(straight, bend, into);
      straight.dispose();
      this.parts[i].computeBoundingSphere();
      this.balls[i] = this.parts[i].boundingSphere!.clone();
    }
    return this;
  }

  /** A moulded block centred on the point. */
  box(at: Vec, size: Vec, hue: string, turn: Turn & { round?: number } = {}) {
    const round = Math.min(turn.round ?? 0.085, Math.min(...size) * 0.42);
    return this.add(new RoundedBoxGeometry(...size, 1, round), hue, at, turn);
  }

  /** A round bar between two points; `end` is its radius at the far one. */
  rod(from: Vec, to: Vec, radius: number, hue: string, end = radius, facets = 14) {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const way = b.clone().sub(a),
      length = way.length();
    const bar = new CylinderGeometry(end, radius, length, facets);
    bar.applyQuaternion(new Quaternion().setFromUnitVectors(UP, way.normalize()));
    const [x, y, z] = a.add(b).multiplyScalar(0.5).toArray();
    return this.add(bar, hue, [x, y, z]);
  }

  ball(at: Vec, radius: number, hue: string) {
    return this.add(new SphereGeometry(radius, 14, 9), hue, at);
  }

  /** A hoop in the plane of x and y. */
  hoop(at: Vec, radius: number, wire: number, hue: string) {
    return this.add(new TorusGeometry(radius, wire, 8, 28), hue, at);
  }

  /** A body of revolution along z, given as pairs of radius and z. */
  turned(at: Vec, profile: [number, number][], hue: string, rx = 0) {
    const shape = new LatheGeometry(
      profile.map(([r, z]) => new Vector2(Math.max(0.0001, r), z)),
      24,
    );
    return this.add(shape.rotateX(Math.PI / 2), hue, at, { rx });
  }

  /** One of `count` sectors of a body of revolution along z, wound by `twist` radians. */
  stave(profile: [number, number][], index: number, count: number, twist: number, hue: string) {
    const step = (Math.PI * 2) / count;
    const shape = new LatheGeometry(
      profile.map(([r, z]) => new Vector2(Math.max(0.0001, r), z)),
      5,
      index * step,
      step,
    );
    const at = shape.attributes.position,
      facing = shape.attributes.normal;
    for (let i = 0; i < at.count; i++) {
      const turn = at.getY(i) * twist,
        [s, c] = [Math.sin(turn), Math.cos(turn)];
      for (const a of [at, facing]) {
        const [x, z] = [a.getX(i), a.getZ(i)];
        a.setX(i, x * c + z * s);
        a.setZ(i, z * c - x * s);
      }
    }
    return this.add(shape.rotateX(Math.PI / 2), hue);
  }

  /** A slab across the vehicle, cut to its side elevation in z and y. */
  plate(x: number, width: number, outline: [number, number][], hue: string, bevel = 0.05) {
    const shape = new Shape();
    outline.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
    shape.closePath();
    const slab = new ExtrudeGeometry(shape, {
      depth: width - bevel * 2,
      bevelSize: bevel * 0.7,
      bevelThickness: bevel,
      bevelSegments: 1,
    });
    // The extrusion runs along its own z; turn that to x and the drawing to z and y.
    return this.add(slab.rotateY(-Math.PI / 2), hue, [x + width / 2 - bevel, 0, 0]);
  }

  /** A crawler track. Its links are painted by the shader, see `toyMaterial`. */
  belt(side: number, x: number, width: number, half: number, radius: number, hue: string) {
    const at: number[] = [],
      belt: number[] = [];
    const steps = 9,
      soft = 0.07;
    // Over the top to the front, round it, back along the floor and up again.
    const path: { y: number; z: number; ny: number; nz: number; s: number }[] = [];
    for (let i = 0; i <= steps * 2 + 1; i++) {
      const front = i <= steps,
        a = ((front ? i : i - 1) / steps) * Math.PI,
        [ny, nz] = [Math.cos(a), Math.sin(a)];
      const y = radius + ny * radius,
        z = (front ? half : -half) + nz * radius;
      const last = path[path.length - 1];
      path.push({ y, z, ny, nz, s: last ? last.s + Math.hypot(y - last.y, z - last.z) : 0 });
    }
    path.push({ ...path[0], s: path[path.length - 1].s + half * 2 });
    const point = (i: number, across: number, inset: number) => {
      const p = path[i];
      return [across, p.y - p.ny * inset, p.z - p.nz * inset];
    };
    const w = width / 2;
    const strips: [number, number, number, number, boolean][] = [
      [-w, soft, -w + soft, 0, true],
      [-w + soft, 0, w - soft, 0, true],
      [w - soft, 0, w, soft, true],
      [-w, radius * 0.86, -w, soft, false],
      [w, soft, w, radius * 0.86, false],
    ];
    for (const [x0, in0, x1, in1, link] of strips)
      for (let i = 0; i + 1 < path.length; i++) {
        const [a, b, c, d] = [
          point(i, x0, in0),
          point(i, x1, in1),
          point(i + 1, x1, in1),
          point(i + 1, x0, in0),
        ];
        at.push(...a, ...c, ...b, ...a, ...d, ...c);
        for (const k of [i, i + 1, i, i, i + 1, i + 1]) belt.push(link ? side : 0, path[k].s);
      }
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    shape.setAttribute('aBelt', new BufferAttribute(new Float32Array(belt), 2));
    shape.computeVertexNormals();
    return this.add(shape, hue, [x, 0, 0]);
  }

  /** A wheel about the x axis: soft tyre with lugs and a coloured hub on both sides. */
  wheel(at: Vec, radius: number, width: number, tyre: string, hub: string) {
    const w = width / 2,
      soft = 0.1;
    const shape = new LatheGeometry(
      [
        [0.001, -w * 0.8],
        [radius - soft, -w],
        [radius, -w + soft],
        [radius, w - soft],
        [radius - soft, w],
        [0.001, w * 0.8],
      ].map(([r, x]) => new Vector2(r, x)),
      20,
    );
    const place = shape.attributes.position,
      belt = new Float32Array(place.count * 2);
    for (let i = 0; i < place.count; i++) {
      const [x, z] = [place.getX(i), place.getZ(i)];
      if (Math.hypot(x, z) < radius * 0.8) continue;
      belt[i * 2] = -1;
      // The seam of the turned shape repeats its first column at a full turn.
      belt[i * 2 + 1] = (Math.floor(i / 6) / 20) * Math.PI * 2 * radius;
    }
    shape.setAttribute('aBelt', new BufferAttribute(belt, 2));
    this.add(shape.rotateZ(Math.PI / 2), tyre, at);
    const [x, y, z] = at;
    for (const side of [-1, 1]) {
      this.rod(
        [x, y, z],
        [x + side * (w + 0.01), y, z],
        radius * 0.64,
        '#c9d0da',
        radius * 0.6,
        18,
      );
      this.rod([x, y, z], [x + side * (w + 0.03), y, z], radius * 0.52, hub, radius * 0.44, 18);
      this.rod(
        [x, y, z],
        [x + side * (w + 0.09), y, z],
        radius * 0.2,
        '#fff1d6',
        radius * 0.16,
        10,
      );
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2,
          [u, v] = [Math.cos(a) * radius * 0.35, Math.sin(a) * radius * 0.35];
        this.rod(
          [x, y + u, z + v],
          [x + side * (w + 0.065), y + u, z + v],
          0.045,
          '#27304c',
          0.045,
          6,
        );
      }
    }
    return this;
  }

  build() {
    const geometry = merge(this.parts);
    geometry.computeBoundingSphere();
    geometry.userData.balls = this.balls;
    return geometry;
  }
}

/** The brightest blasts at the moment: place in the scene and strength, and their colours. */
const FLASHES = 4;
export const flashes = {
  uFlashAt: { value: Array.from({ length: FLASHES }, () => new Vector4()) },
  uFlashHue: { value: Array.from({ length: FLASHES }, () => new Color()) },
};

const vertexShader = /* glsl */ `
  attribute vec3 aPaint;
  attribute vec2 aBelt;
  varying vec3 vColor;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying vec2 vBelt;
  varying float vHeight;
  varying vec3 vPart;
  varying vec3 vWorld;
  #include <common>
  #include <shadowmap_pars_vertex>
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.0);
    vNormalW = mat3(modelMatrix) * normal;
    vNormalV = (viewMatrix * vec4(vNormalW, 0.0)).xyz;
    vColor = aPaint;
    vBelt = aBelt;
    vHeight = at.y;
    vPart = position;
    vWorld = at.xyz;
    vec3 transformedNormal = normalize(vNormalV);
    vec4 worldPosition = at;
    #include <shadowmap_vertex>
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;
// The same light as the balloons and props: a hue that deepens in the shade instead of
// greying, and display colours, so that a vehicle has the paint of its portrait.
const fragmentShader = /* glsl */ `
  uniform vec2 uTravel;
  uniform vec4 uFlashAt[${FLASHES}];
  uniform vec3 uFlashHue[${FLASHES}];
  varying vec3 vWorld;
  varying vec3 vColor;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying vec2 vBelt;
  varying float vHeight;
  varying vec3 vPart;
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  float spot(vec3 p) { return fract(sin(dot(p, vec3(12.7, 78.2, 37.7))) * 43758.5); }
  float worn(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 o = vec2(0.0, 1.0);
    return mix(
      mix(mix(spot(i), spot(i + o.yxx), f.x), mix(spot(i + o.xyx), spot(i + o.yyx), f.x), f.y),
      mix(mix(spot(i + o.xxy), spot(i + o.yxy), f.x), mix(spot(i + o.xyy), spot(i + o.yyy), f.x), f.y),
      f.z);
  }
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(vNormalV);
    vec3 cameraWay = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
    vec3 base = vColor;
    if (abs(vBelt.x) > 0.5) {
      float at = (vBelt.y - (vBelt.x < 0.0 ? uTravel.x : uTravel.y)) / ${PITCH.toFixed(2)};
      float soft = max(fwidth(at), 0.02);
      float link = smoothstep(0.25 + soft, 0.25 - soft, abs(fract(at) - 0.5));
      base = mix(base, base * 1.75 + 0.075, link);
    }
    // Dust of the day climbs up from the floor, and lies on whatever is flat.
    float patchy = worn(vPart * 2.6) * 0.6 + worn(vPart * 7.0) * 0.4;
    float dust = smoothstep(1.15, 0.1, vHeight + (patchy - 0.5) * 1.3) * 0.34
      + smoothstep(0.6, 0.85, patchy) * smoothstep(0.7, 1.0, n.y) * 0.13;
    base = mix(base, vec3(0.76, 0.62, 0.46) * (0.45 + 0.75 * dot(base, vec3(0.3, 0.59, 0.11))), dust);
    base *= 0.93 + 0.14 * patchy;
    vec3 way = normalize(vec3(-0.5, 0.78, 0.39));
    float sun = dot(n, way);
    // What stands in the shade of its own boom, or of the barn, is darker for it.
    float open = getShadowMask();
    float lit = smoothstep(-0.35, 0.95, sun) * mix(0.3, 1.0, open);
    // The shade is lit by the sky from above and by the warm floor from below.
    vec3 around = mix(vec3(0.86, 0.72, 0.66), vec3(0.72, 0.8, 1.02), n.y * 0.5 + 0.5);
    vec3 deep = pow(base, vec3(1.32)) * around * 0.86;
    vec3 color = mix(deep, base * vec3(1.16, 1.11, 1.01) + 0.015, lit);
    // Of all that stands here it has the strongest colour.
    color = max(vec3(0.0), mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 1.12));
    // Weight: what is near the floor sinks into its own shade.
    color *= mix(vec3(0.6, 0.57, 0.7), vec3(1.0), smoothstep(-0.1, 1.15, vHeight));
    // Clear coat: a broad sheen and a small hot spot from the sun, the sky on what faces up.
    vec3 half0 = normalize(way + normalize(cameraWay));
    float facing = max(dot(n, half0), 0.0);
    float light = dot(base, vec3(0.3, 0.55, 0.15));
    float coat = smoothstep(0.02, 0.2, light);
    color += vec3(1.0, 0.95, 0.84) * (pow(facing, 14.0) * 0.16 + pow(facing, 90.0) * 0.5) * coat * open;
    color = mix(color, color * vec3(0.95, 0.99, 1.05) + vec3(0.02, 0.035, 0.05), max(0.0, n.y) * 0.4 * coat);
    // A rim of sky light all along the upper outline lifts the vehicle off the floor.
    float graze = pow(1.0 - clamp(v.z, 0.0, 1.0), 2.4);
    color += (vec3(0.96, 0.98, 1.0) - color) * graze * smoothstep(-0.15, 0.6, v.y) * 0.78;
    // Whatever blows up nearby throws its colour on the side that faces it.
    for (int i = 0; i < ${FLASHES}; i++) {
      if (uFlashAt[i].w <= 0.0) continue;
      vec3 there = uFlashAt[i].xyz - vWorld;
      float far = length(there);
      float glow = uFlashAt[i].w * smoothstep(5.0, 0.6, far) * smoothstep(-0.25, 0.9, dot(n, there / max(far, 0.01)));
      color = mix(color, color * (0.35 + uFlashHue[i]) + uFlashHue[i] * 0.62, min(0.85, glow));
    }
    color = min(color, vec3(1.0));
    gl_FragColor = vec4(color, 1.0);
  }`;

/** `mark` is the stencil value of the vehicle's pixels, 0 for none. */
export function toyMaterial(mark: number) {
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: UniformsUtils.merge([UniformsLib.lights, { uTravel: { value: new Vector2() } }]),
    lights: true,
    toneMapped: false,
    stencilWrite: mark > 0,
    stencilRef: mark,
    stencilZPass: ReplaceStencilOp,
  });
  // Shared by the whole fleet, where merging would have made a copy.
  Object.assign(material.uniforms, flashes);
  return material;
}
