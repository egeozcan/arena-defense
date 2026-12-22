import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  Matrix4,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { Random } from '../sim/data';
import type { LeafShape } from './tree-shapes';

interface Part {
  color: string;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Cut corners, in metres. They catch the light and make a block look moulded. */
  bevel?: number;
  /** Random lightness between parts, 0 to 1. */
  vary?: number;
}

/**
 * Collects simple painted solids into one geometry, so a whole wall with its
 * tools and lamps costs a single draw call. Colours are baked per vertex.
 */
export class PropKit {
  private readonly at: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly rng: Random;
  private readonly tone = new Color();
  private readonly point = new Vector3();
  private readonly matrix = new Matrix4();
  private readonly place = new Matrix4();
  private readonly frames: Matrix4[] = [new Matrix4()];
  /** Dirt that rises from this height: [bottom, top, strength]. */
  grime: [number, number, number] | null = null;

  constructor(seed = 17) {
    this.rng = new Random(seed);
  }

  random() {
    return this.rng.next();
  }

  /** Everything added inside is moved and turned together. */
  group(x: number, y: number, z: number, ry: number, build: () => void, rx = 0, rz = 0) {
    const frame = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
      new Vector3(1, 1, 1),
    );
    this.frames.push(frame.premultiply(this.frames[this.frames.length - 1]));
    build();
    this.frames.pop();
  }

  /** Adds triangles given in part space. `points` holds three corners per triangle. */
  private add(points: ArrayLike<number>, normals: ArrayLike<number> | null, part: Part) {
    this.tone.set(part.color);
    if (part.vary) this.tone.multiplyScalar(1 + (this.rng.next() - 0.5) * part.vary);
    const { r, g, b } = this.tone;
    const p = this.point;
    const start = this.at.length;
    for (let i = 0; i < points.length; i += 3) {
      p.set(points[i], points[i + 1], points[i + 2]).applyMatrix4(this.matrix);
      this.at.push(p.x, p.y, p.z);
      let light = 1;
      if (this.grime) {
        const [low, high, strength] = this.grime;
        light -= strength * (1 - Math.min(1, Math.max(0, (p.y - low) / (high - low))));
      }
      this.color.push(r * light, g * light, b * light);
    }
    if (normals) {
      for (let i = 0; i < normals.length; i += 3) {
        p.set(normals[i], normals[i + 1], normals[i + 2]).transformDirection(this.matrix);
        this.normal.push(p.x, p.y, p.z);
      }
      return;
    }
    const a = new Vector3(),
      c = new Vector3();
    for (let i = start; i < this.at.length; i += 9) {
      a.set(
        this.at[i + 3] - this.at[i],
        this.at[i + 4] - this.at[i + 1],
        this.at[i + 5] - this.at[i + 2],
      );
      c.set(
        this.at[i + 6] - this.at[i],
        this.at[i + 7] - this.at[i + 1],
        this.at[i + 8] - this.at[i + 2],
      );
      a.cross(c).normalize();
      for (let k = 0; k < 3; k++) this.normal.push(a.x, a.y, a.z);
    }
  }

  private enter(x: number, y: number, z: number, part: Part) {
    this.place.compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(part.rx ?? 0, part.ry ?? 0, part.rz ?? 0)),
      new Vector3(1, 1, 1),
    );
    this.matrix.multiplyMatrices(this.frames[this.frames.length - 1], this.place);
  }

  /** A block centred on the point. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, part: Part) {
    this.enter(x, y, z, part);
    const [a, b, c] = [w / 2, h / 2, d / 2];
    const cut = Math.min(part.bevel ?? 0, a * 0.8, b * 0.8, c * 0.8);
    const out: number[] = [];
    // Each axis in turn: u, v span the face, n points out of it.
    const half = [a, b, c];
    const corner = (n: number, sn: number, su: number, sv: number, inset: number) => {
      const value = [0, 0, 0];
      const u = (n + 1) % 3,
        v = (n + 2) % 3;
      value[n] = sn * half[n];
      value[u] = su * (half[u] - inset);
      value[v] = sv * (half[v] - inset);
      return value;
    };
    const quad = (q: number[][], flip: boolean) => {
      const [i, j, k, l] = flip ? [q[3], q[2], q[1], q[0]] : q;
      out.push(...i, ...j, ...k, ...i, ...k, ...l);
    };
    for (let n = 0; n < 3; n++)
      for (const s of [1, -1])
        quad(
          [
            corner(n, s, -1, -1, cut),
            corner(n, s, 1, -1, cut),
            corner(n, s, 1, 1, cut),
            corner(n, s, -1, 1, cut),
          ],
          s < 0,
        );
    if (cut > 0) {
      for (let n = 0; n < 3; n++)
        for (const s of [1, -1])
          for (const t of [1, -1]) {
            // The strip between face n (side s) and face u (side t).
            const u = (n + 1) % 3;
            quad(
              [
                corner(n, s, t, -1, cut),
                corner(u, t, -1, s, cut),
                corner(u, t, 1, s, cut),
                corner(n, s, t, 1, cut),
              ],
              s * t < 0,
            );
          }
      for (const sx of [1, -1])
        for (const sy of [1, -1])
          for (const sz of [1, -1]) {
            const tri = [
              corner(0, sx, sy, sz, cut),
              corner(1, sy, sz, sx, cut),
              corner(2, sz, sx, sy, cut),
            ];
            if (sx * sy * sz < 0) tri.reverse();
            out.push(...tri.flat());
          }
    }
    this.add(out, null, part);
  }

  private solid(geometry: BufferGeometry, part: Part) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    this.add(flat.attributes.position.array, flat.attributes.normal.array, part);
    geometry.dispose();
    if (flat !== geometry) flat.dispose();
  }

  /** An upright cylinder or cone centred on the point; turn it with rx or rz. */
  tube(
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    height: number,
    part: Part & { sides?: number; open?: boolean },
  ) {
    this.enter(x, y, z, part);
    this.solid(new CylinderGeometry(top, bottom, height, part.sides ?? 10, 1, part.open), part);
  }

  /** Foliage: a smooth crown or bush, from its shaded side to its sunlit one. */
  leaves(
    x: number,
    y: number,
    z: number,
    size: number,
    shape: LeafShape,
    part: Part & { shade: string },
  ) {
    this.enter(x, y, z, part);
    this.matrix.scale(new Vector3(size, size, size));
    const start = this.color.length;
    this.add(shape.at, shape.normal, part);
    const deep = new Color(part.shade);
    for (let i = 0; i < shape.light.length; i++)
      [deep.r, deep.g, deep.b].forEach((tone, k) => {
        const at = start + i * 3 + k;
        this.color[at] = tone + (this.color[at] - tone) * shape.light[i];
      });
  }

  /** A faceted ball, squashed to `flat` of its height: crowns, bushes, rocks and sacks. */
  ball(
    x: number,
    y: number,
    z: number,
    r: number,
    part: Part & { flat?: number; detail?: number },
  ) {
    this.enter(x, y, z, part);
    const geometry = new IcosahedronGeometry(r, part.detail ?? 0);
    geometry.scale(1, part.flat ?? 1, 1);
    this.add(geometry.attributes.position.array, null, part);
    geometry.dispose();
  }

  ring(x: number, y: number, z: number, r: number, thick: number, part: Part & { arc?: number }) {
    this.enter(x, y, z, part);
    this.solid(new TorusGeometry(r, thick, 5, 14, part.arc ?? Math.PI * 2), part);
  }

  /** Any flat-sided shape: a polygon in x and y, drawn out along z. Corners run anticlockwise. */
  prism(outline: [number, number][], z0: number, z1: number, part: Part) {
    this.enter(0, 0, 0, part);
    const out: number[] = [];
    for (let i = 1; i < outline.length - 1; i++) {
      const [p, q, r] = [outline[0], outline[i], outline[i + 1]];
      out.push(...p, z1, ...q, z1, ...r, z1);
      out.push(...p, z0, ...r, z0, ...q, z0);
    }
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length];
      out.push(...p, z0, ...q, z0, ...q, z1, ...p, z0, ...q, z1, ...p, z1);
    });
    this.add(out, null, part);
  }

  /** A beam between two points. */
  beam(
    from: [number, number, number],
    to: [number, number, number],
    thick: number,
    part: Part & { tall?: number },
  ) {
    const a = new Vector3(...from),
      b = new Vector3(...to);
    const middle = a.clone().add(b).multiplyScalar(0.5);
    const along = b.sub(a);
    const length = along.length();
    const ry = Math.atan2(along.x, along.z),
      rx = -Math.asin(along.y / length);
    this.group(middle.x, middle.y, middle.z, ry, () =>
      this.group(
        0,
        0,
        0,
        0,
        () => this.box(0, 0, 0, thick, part.tall ?? thick, length, { ...part, rx: 0, ry: 0 }),
        rx,
      ),
    );
  }

  get empty() {
    return this.at.length === 0;
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
