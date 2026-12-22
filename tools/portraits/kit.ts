import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  SplineCurve,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { paint } from '../../src/render/toon-props';

export type Vec = [number, number, number];
export type Pair = [number, number];

/** How a surface answers light, see the shader in `studio.ts`. */
export const FINISH = { paint: 0, matte: 1, metal: 2, glass: 3, glow: 4 } as const;
export type Finish = keyof typeof FINISH;
export interface Place {
  at?: Vec;
  /** Heading about y, then pitch about x, then roll about z. */
  turn?: Vec;
  scale?: number | Vec;
}

const UP = new Vector3(0, 1, 0);

function matrix({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Place) {
  const s: Vec = typeof scale === 'number' ? [scale, scale, scale] : scale;
  return new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(turn[1], turn[0], turn[2], 'YXZ')),
    new Vector3(...s),
  );
}

/** The same curve through more points. */
export const smooth = (points: Pair[], count = 40): Pair[] =>
  new SplineCurve(points.map(([x, y]) => new Vector2(x, y)))
    .getPoints(count)
    .map(({ x, y }) => [Math.max(0, x), y]);

/** A closed outline with its corners rounded by up to `radius`. */
export function rounded(points: Pair[], radius: number) {
  const shape = new Shape();
  const corner = points.map(([x, y]) => new Vector2(x, y));
  corner.forEach((p, i) => {
    const before = corner[(i + corner.length - 1) % corner.length],
      after = corner[(i + 1) % corner.length];
    const cut = (to: Vector2) =>
      p.clone().lerp(to, Math.min(0.5, radius / Math.max(1e-6, p.distanceTo(to))));
    const [a, b] = [cut(before), cut(after)];
    if (i) shape.lineTo(a.x, a.y);
    else shape.moveTo(a.x, a.y);
    shape.quadraticCurveTo(p.x, p.y, b.x, b.y);
  });
  shape.closePath();
  return shape;
}

/**
 * Collects the painted solids of one portrait. Smooth shapes with broad bevels, which catch
 * the light at any size; every solid has a number, so that ink can be drawn where two meet.
 */
export class Hero {
  private readonly parts: BufferGeometry[] = [];
  /** `plain` leaves out what would only blur at some twenty pixels. */
  constructor(readonly plain = false) {}
  private readonly stack: Matrix4[] = [new Matrix4()];
  private group = 0;
  private held = 0;

  /** Everything `build` adds stands in the given place. */
  in(place: Place, build: () => void) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(matrix(place)));
    build();
    this.stack.pop();
    return this;
  }

  /** Everything `build` adds counts as one solid: no ink between its parts. */
  one(build: () => void) {
    if (!this.held++) this.group++;
    build();
    this.held--;
    return this;
  }

  add(source: BufferGeometry, hue: string, finish: Finish = 'paint', place: Place = {}) {
    const part = paint(source, hue);
    if (part !== source) source.dispose();
    for (const name of Object.keys(part.attributes))
      if (!['position', 'normal', 'aPaint'].includes(name)) part.deleteAttribute(name);
    part.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(matrix(place)));
    if (!this.held) this.group++;
    const count = part.attributes.position.count,
      kind = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) kind.set([this.group, FINISH[finish]], i * 2);
    part.setAttribute('aKind', new BufferAttribute(kind, 2));
    this.parts.push(part);
    return this;
  }

  box(
    at: Vec,
    size: Vec,
    hue: string,
    { round = 0.1, turn, finish }: { round?: number; turn?: Vec; finish?: Finish } = {},
  ) {
    const r = Math.min(round, Math.min(...size) * 0.49);
    return this.add(new RoundedBoxGeometry(...size, 4, r), hue, finish, { at, turn });
  }

  /** A round bar with softened ends; `end` is its radius at the far one. */
  rod(from: Vec, to: Vec, radius: number, hue: string, finish?: Finish, end = radius) {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const way = b.clone().sub(a),
      length = way.length(),
      soft = Math.min(radius * 0.3, end * 0.3, length * 0.25, 0.06);
    const bar = new LatheGeometry(
      [
        [0, 0],
        [radius - soft, 0],
        [radius - soft * 0.3, soft * 0.3],
        [radius, soft],
        [end, length - soft],
        [end - soft * 0.3, length - soft * 0.3],
        [end - soft, length],
        [0, length],
      ].map(([r, y]) => new Vector2(r, y)),
      36,
    );
    bar.applyQuaternion(new Quaternion().setFromUnitVectors(UP, way.normalize()));
    return this.add(toCreasedNormals(bar, 0.75), hue, finish, { at: from });
  }

  /** A sagging hose or a bent pipe through the points. */
  pipe(points: Vec[], radius: number, hue: string, finish?: Finish) {
    return this.one(() => {
      points.slice(1).forEach((to, i) => {
        const [a, b] = [new Vector3(...points[i]), new Vector3(...to)];
        const bar = new CylinderGeometry(radius, radius, a.distanceTo(b), 18, 1, true);
        bar.applyQuaternion(new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
        this.add(bar, hue, finish, { at: a.add(b).multiplyScalar(0.5).toArray() });
        this.ball(to, radius, hue, finish);
      });
    });
  }

  ball(at: Vec, radius: number, hue: string, finish?: Finish, scale?: Vec) {
    return this.add(new SphereGeometry(radius, 36, 24), hue, finish, { at, scale });
  }

  /** A hoop in the plane of x and y. */
  hoop(at: Vec, radius: number, wire: number, hue: string, finish?: Finish, turn?: Vec) {
    return this.add(new TorusGeometry(radius, wire, 16, 64), hue, finish, { at, turn });
  }

  /** A body of revolution along z, given as pairs of radius and z. */
  turned(at: Vec, profile: Pair[], hue: string, finish?: Finish, turn?: Vec, crease = 0.6) {
    const shape = new LatheGeometry(
      profile.map(([r, z]) => new Vector2(Math.max(0, r), z)),
      64,
    ).rotateX(Math.PI / 2);
    return this.add(toCreasedNormals(shape, crease), hue, finish, { at, turn });
  }

  /** One of `count` sectors of a body of revolution along z, wound by `twist` a metre. */
  stave(profile: Pair[], index: number, count: number, twist: number, hue: string) {
    const step = (Math.PI * 2) / count;
    const curve = profile.map(([r, z]) => new Vector2(Math.max(0, r), z));
    const shape = new LatheGeometry(curve, 16, index * step, step);
    const at = shape.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const turn = at.getY(i) * twist,
        [s, c] = [Math.sin(turn), Math.cos(turn)],
        [x, z] = [at.getX(i), at.getZ(i)];
      at.setX(i, x * c + z * s);
      at.setZ(i, z * c - x * s);
    }
    // The normals of the untwisted body are right round the axis; only their heading turns.
    const facing = shape.attributes.normal;
    for (let i = 0; i < at.count; i++) {
      const [x, z] = [at.getX(i), at.getZ(i)],
        r = Math.hypot(x, z),
        y = facing.getY(i),
        flat = Math.sqrt(Math.max(0, 1 - y * y));
      if (r > 1e-4) facing.setXYZ(i, (x / r) * flat, y, (z / r) * flat);
    }
    return this.add(shape.rotateX(Math.PI / 2), hue);
  }

  /** A slab across the vehicle, cut to its side elevation in z and y. */
  plate(
    x: number,
    width: number,
    outline: Pair[] | Shape,
    hue: string,
    {
      round = 0.08,
      bevel = 0.06,
      finish,
    }: { round?: number; bevel?: number; finish?: Finish } = {},
  ) {
    const depth = Math.max(0.002, width - bevel * 2);
    const slab = new ExtrudeGeometry(outline instanceof Shape ? outline : rounded(outline, round), {
      depth,
      curveSegments: 8,
      bevelSize: bevel * 0.8,
      bevelOffset: -bevel * 0.8,
      bevelThickness: Math.min(bevel, width * 0.49),
      bevelSegments: 4,
    });
    slab.deleteAttribute('uv');
    // The extrusion runs along its own z; turn that to x and the drawing to z and y.
    return this.add(toCreasedNormals(slab.rotateY(-Math.PI / 2), 0.62), hue, finish, {
      at: [x + depth / 2, 0, 0],
    });
  }

  build() {
    const geometry = mergeGeometries(this.parts)!;
    for (const part of this.parts) part.dispose();
    return geometry;
  }
}
