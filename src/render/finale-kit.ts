import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three-stdlib';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Random } from '../sim/data';
import type { Vec } from './vehicle-parts';

interface Placing {
  rot?: Vec;
  /** Bevel radius of a box. Leave it out for distant or tiny parts. */
  bevel?: number;
  segments?: number;
}

/**
 * Collects painted shapes into one mesh. Every shape gets a slightly different tone and
 * darkens toward the ground, so a plank wall looks built rather than printed.
 */
export class SetKit {
  private parts: BufferGeometry[] = [];
  private matrix = new Matrix4();
  private rng = new Random(77);

  constructor(private readonly wear = 0.07) {}

  at(position: Vec, turn: number | Vec, build: () => void) {
    const before = this.matrix.clone();
    const euler = typeof turn === 'number' ? new Euler(0, turn, 0) : new Euler(...turn);
    this.matrix.multiply(
      new Matrix4().compose(
        new Vector3(...position),
        new Quaternion().setFromEuler(euler),
        new Vector3(1, 1, 1),
      ),
    );
    build();
    this.matrix = before;
  }

  add(geometry: BufferGeometry, position: Vec, hue: string, rot: Vec = [0, 0, 0]) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    part.deleteAttribute('uv');
    part.applyMatrix4(
      new Matrix4()
        .makeRotationFromEuler(new Euler(...rot))
        .setPosition(...position)
        .premultiply(this.matrix),
    );
    const color = new Color(hue).multiplyScalar(1 + (this.rng.next() - 0.5) * 2 * this.wear);
    const at = part.attributes.position,
      paint = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const y = Math.min(1, Math.max(0, at.getY(i) / 0.9));
      const shade = 0.66 + 0.34 * y;
      paint[i * 3] = color.r * shade;
      paint[i * 3 + 1] = color.g * shade;
      paint[i * 3 + 2] = color.b * shade;
    }
    part.setAttribute('color', new BufferAttribute(paint, 3));
    part.clearGroups();
    this.parts.push(part);
  }

  box(size: Vec, position: Vec, hue: string, { rot, bevel = 0 }: Placing = {}) {
    this.add(
      bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new BoxGeometry(...size),
      position,
      hue,
      rot,
    );
  }
  /** Radius may be [top, bottom]. */
  rod(
    radius: number | [number, number],
    height: number,
    position: Vec,
    hue: string,
    { rot, segments = 14 }: Placing = {},
  ) {
    const [top, bottom] = typeof radius === 'number' ? [radius, radius] : radius;
    this.add(new CylinderGeometry(top, bottom, height, segments), position, hue, rot);
  }
  cone(radius: number, height: number, position: Vec, hue: string, segments = 14) {
    this.add(new ConeGeometry(radius, height, segments), position, hue);
  }
  ball(radius: number, position: Vec, hue: string, detail = 1) {
    this.add(new IcosahedronGeometry(radius, detail), position, hue);
  }
  ring(radius: number, tube: number, position: Vec, hue: string, rot?: Vec) {
    this.add(new TorusGeometry(radius, tube, 6, 24), position, hue, rot);
  }
  turned(profile: [number, number][], position: Vec, hue: string, segments = 40) {
    const points = profile.map(([r, y]) => new Vector2(r, y));
    this.add(new LatheGeometry(points, segments), position, hue);
  }
  /** A flat outline with thickness, facing +z. */
  cut(outline: [number, number][], depth: number, position: Vec, hue: string, rot?: Vec) {
    const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    this.add(new ExtrudeGeometry(shape, { depth, bevelEnabled: false }), position, hue, rot);
  }
  rope(points: Vec[], radius: number, hue: string) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    this.add(new TubeGeometry(curve, points.length * 4, radius, 5), [0, 0, 0], hue);
  }

  build() {
    const geometry = mergeGeometries(this.parts)!;
    for (const part of this.parts) part.dispose();
    this.parts = [];
    return geometry;
  }
}

/** Smooth value noise in [0, 1] for terrain and paint. */
export function noise(x: number, z: number) {
  const cell = (a: number, b: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const u = (x - ix) ** 2 * (3 - 2 * (x - ix)),
    v = (z - iz) ** 2 * (3 - 2 * (z - iz));
  const top = cell(ix, iz) + (cell(ix + 1, iz) - cell(ix, iz)) * u;
  const low = cell(ix, iz + 1) + (cell(ix + 1, iz + 1) - cell(ix, iz + 1)) * u;
  return top + (low - top) * v;
}
