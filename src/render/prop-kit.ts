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
import { detailPlace, surfaceOf, SURFACES, type Surface } from './surface-paint';
import { plantAt, type Plant } from './Foliage';
import type { PlantKind } from './foliage-shapes';

interface Part {
  color: string;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Cut corners, in metres. They catch the light and make a block look moulded. */
  bevel?: number;
  /** Random lightness between parts, 0 to 1. */
  vary?: number;
  /** What it is made of. Left out, the colour or the kit tells. */
  made?: Surface;
  /** The axis the grain runs along, 0 to 2. Left out, the longest side of a block. */
  grain?: number;
}

/**
 * Collects simple painted solids into one geometry, so a whole wall with its
 * tools and lamps costs a single draw call. Colours are baked per vertex.
 */
export class PropKit {
  private readonly at: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly detail: number[] = [];
  private readonly edge: number[] = [];
  private readonly rng: Random;
  private readonly tone = new Color();
  private readonly point = new Vector3();
  private readonly matrix = new Matrix4();
  private readonly place = new Matrix4();
  private readonly frames: Matrix4[] = [new Matrix4()];
  /** Dirt that rises from this height: [bottom, top, strength]. */
  grime: [number, number, number] | null = null;
  /** What everything is made of that does not say so itself. */
  made: Surface | null = null;
  /** Where trees and bushes stand. They are drawn apart from the solids, see `Foliage`. */
  readonly plants: Plant[] = [];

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

  /**
   * Tells the paint what each corner is made of and where on the part it lies. `half` is half the
   * size of a block, whose rims wear; round parts have none.
   */
  private describe(points: ArrayLike<number>, part: Part, axis: number, half?: number[]) {
    const kind = SURFACES[part.made ?? this.made ?? surfaceOf(part.color)],
      seed = this.rng.next();
    const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < points.length; i += 9) {
      [a, b, c].forEach((v, k) => v.fromArray(points as number[], i + k * 3));
      n.subVectors(b, a).cross(c.clone().sub(a)).normalize();
      const flat = Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)) > 0.99;
      for (const v of [a, b, c]) {
        const [u, w] = detailPlace(v, n, axis);
        this.detail.push(u, w, kind, seed);
        if (half && flat) {
          const out = [n.x, n.y, n.z].findIndex((side) => Math.abs(side) > 0.99),
            first = out === axis ? (axis + 1) % 3 : axis;
          this.edge.push(u, w, half[first], half[3 - out - first]);
        } else this.edge.push(0, 0, 0, 0);
      }
    }
  }

  /** Adds triangles given in part space. `points` holds three corners per triangle. */
  private add(
    points: ArrayLike<number>,
    normals: ArrayLike<number> | null,
    part: Part,
    axis = 1,
    half?: number[],
  ) {
    this.describe(points, part, part.grain ?? axis, half);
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
    this.add(out, null, part, half.indexOf(Math.max(...half)), half);
  }

  /**
   * A stuffed block centred on the point: round rims, uneven faces, and drawn in where it is tied.
   * `ties` are places along x, as shares of the width.
   */
  cushion(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    part: Part & { round?: number; lump?: number; ties?: number[]; tuck?: number },
  ) {
    this.enter(x, y, z, part);
    const half = [w / 2, h / 2, d / 2],
      round = Math.min(part.round ?? 0.12, ...half.map((side) => side * 0.9)),
      lump = part.lump ?? 0.03,
      seed = this.rng.next() * 50;
    const steps = 7;
    // Corners sit close together at the rims, where the block bends.
    const rung = (i: number, side: number) => {
      const t = [0, 0.45, 1, 2, 3, 3.55, 4][i];
      if (t <= 1) return -side + round * t;
      if (t >= 3) return side - round * (4 - t);
      return 0;
    };
    const swell = (p: Vector3) =>
      Math.sin(p.x * 5.1 + seed) * Math.sin(p.y * 6.3 + seed * 1.7) * 0.5 +
      Math.sin(p.z * 7.7 + p.x * 3.1 + seed * 2.3) * 0.5;
    const corners = new Map<string, { at: Vector3; n: Vector3 }>();
    const make = (raw: number[]) => {
      const key = raw.map((v) => v.toFixed(3)).join();
      let corner = corners.get(key);
      if (corner) return corner;
      const core = raw.map((v, i) => Math.max(-half[i] + round, Math.min(half[i] - round, v)));
      const out = new Vector3(raw[0] - core[0], raw[1] - core[1], raw[2] - core[2]).normalize();
      const at = new Vector3(core[0], core[1], core[2]).addScaledVector(out, round);
      let push = swell(at) * lump;
      for (const tie of part.ties ?? [])
        push -= (part.tuck ?? 0.05) * Math.exp(-(((at.x - tie * w) / (w * 0.055)) ** 2));
      at.addScaledVector(out, push);
      corners.set(key, (corner = { at, n: new Vector3() }));
      return corner;
    };
    const faces: { at: Vector3; n: Vector3 }[][] = [];
    for (let n = 0; n < 3; n++) {
      const [u, v] = [(n + 1) % 3, (n + 2) % 3];
      for (const s of [1, -1])
        for (let i = 0; i + 1 < steps; i++)
          for (let j = 0; j + 1 < steps; j++) {
            const point = (a: number, b: number) => {
              const raw = [0, 0, 0];
              raw[n] = s * half[n];
              raw[u] = rung(a, half[u]);
              raw[v] = rung(b, half[v]);
              return make(raw);
            };
            const quad = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
            if (s < 0) quad.reverse();
            faces.push([quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]);
          }
    }
    const [e, f] = [new Vector3(), new Vector3()];
    for (const [a, b, c] of faces) {
      e.subVectors(b.at, a.at).cross(f.subVectors(c.at, a.at));
      for (const corner of [a, b, c]) corner.n.add(e);
    }
    for (const { n } of corners.values()) n.normalize();
    this.add(
      faces.flatMap((face) => face.flatMap(({ at }) => at.toArray())),
      faces.flatMap((face) => face.flatMap(({ n }) => n.toArray())),
      part,
      half.indexOf(Math.max(...half)),
    );
  }

  /** Loose stalks that stand out of a block, `long` metres each. */
  stalks(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    count: number,
    long: number,
    part: Part,
  ) {
    this.enter(x, y, z, part);
    const at: number[] = [],
      facing: number[] = [];
    const roll = () => this.rng.next() - 0.5;
    for (let i = 0; i < count; i++) {
      const root = new Vector3(roll() * w, roll() * h, roll() * d),
        side = Math.floor(this.rng.next() * 5);
      const out = new Vector3();
      if (side < 2) out.x = side ? 1 : -1;
      else if (side < 4) out.z = side === 2 ? 1 : -1;
      else out.y = 1;
      if (out.x) root.x = (out.x * w) / 2;
      if (out.y) root.y = h / 2;
      if (out.z) root.z = (out.z * d) / 2;
      root.addScaledVector(out, -0.03);
      const way = out
        .clone()
        .multiplyScalar(0.55)
        .add(new Vector3(roll(), roll() * 0.8, roll()).multiplyScalar(1.7))
        .setLength(long * (0.5 + this.rng.next()));
      const thick = new Vector3()
        .crossVectors(way, new Vector3(roll(), 1, roll()))
        .setLength(0.012);
      const [a, b, c] = [root.clone().add(thick), root.clone().sub(thick), root.clone().add(way)];
      at.push(...a.toArray(), ...b.toArray(), ...c.toArray());
      at.push(...b.toArray(), ...a.toArray(), ...c.toArray());
      for (let k = 0; k < 6; k++) facing.push(out.x * 0.6, 0.8, out.z * 0.6);
    }
    this.add(at, facing, { made: 'plain', ...part });
  }

  /**
   * Loose stalks strewn around a block of `w` by `d`, many against its side and ever fewer outwards.
   * Most lie flat, those near the block lean on one another. The point is the middle of its foot.
   */
  strewn(
    [x, y, z]: [number, number, number],
    [w, d]: [number, number],
    reach: number,
    count: number,
    part: Part,
  ) {
    this.enter(x, y, z, part);
    const at: number[] = [],
      facing: number[] = [];
    const { rng } = this;
    for (let i = 0; i < count; i++) {
      // Somewhere along the rim, and from there away from the block.
      const along = rng.next() * (w + d) * 2,
        away = reach * rng.next() ** 1.7,
        long = Math.floor(along / (w + d)) ? -1 : 1,
        t = along % (w + d);
      const px = t < w ? t - w / 2 : long * (w / 2 + away),
        pz = t < w ? long * (d / 2 + away) : t - w - d / 2;
      const a = rng.next() * Math.PI * 2,
        half = 0.16 + rng.next() * 0.2,
        lift = 0.02 + 0.2 * Math.max(0, 1 - away / (reach * 0.45)) * rng.next(),
        thick = 0.021 + rng.next() * 0.013;
      const [cx, cz] = [Math.cos(a) * half, Math.sin(a) * half],
        [tx, tz] = [-Math.sin(a) * thick, Math.cos(a) * thick],
        tip = lift + rng.next() * 0.1;
      const [p, q, r, s] = [
        [px - cx - tx, lift, pz - cz - tz],
        [px - cx + tx, lift, pz - cz + tz],
        [px + cx + tx, tip, pz + cz + tz],
        [px + cx - tx, tip, pz + cz - tz],
      ];
      at.push(...p, ...q, ...r, ...p, ...r, ...s);
      const [nx, nz] = [(rng.next() - 0.5) * 0.9, (rng.next() - 0.5) * 0.9];
      for (let k = 0; k < 6; k++) facing.push(nx, 0.85, nz);
    }
    this.add(at, facing, { made: 'plain', ...part });
  }

  private solid(geometry: BufferGeometry, part: Part) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    this.add(flat.attributes.position.array, flat.attributes.normal.array, part);
    geometry.dispose();
    if (flat !== geometry) flat.dispose();
  }

  /** A smooth body drawn through closed rings of points, all with the same number of them. */
  drawn(rings: [number, number, number][][], part: Part) {
    this.enter(0, 0, 0, part);
    const round = rings[0].length,
      index: number[] = [];
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j < round; j++) {
        const [a, b] = [i * round + j, i * round + ((j + 1) % round)];
        index.push(a, b, a + round, b, b + round, a + round);
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(rings.flat(2)), 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.solid(geometry, part);
  }

  /**
   * Loose stuff tipped on a heap: steep near the top, running out at the foot, with the gullies
   * that slides leave. The point is the middle of its foot.
   */
  mound(x: number, y: number, z: number, r: number, h: number, part: Part & { lump?: number }) {
    this.enter(x, y, z, part);
    const [round, rings] = [36, 9],
      rough = part.lump ?? 0.12,
      shift = this.rng.next() * 6.28;
    const at: number[] = [],
      index: number[] = [];
    for (let k = 0; k <= rings; k++)
      for (let i = 0; i <= round; i++) {
        const a = (i / round) * Math.PI * 2,
          t = k / rings;
        const out = 1 + 0.12 * Math.sin(a * 2 + shift) + 0.07 * Math.sin(a * 5 + shift * 2);
        const gully = Math.sin(a * 9 + shift + t * 2) * 0.5 + Math.sin(a * 17 + shift * 3) * 0.5;
        const slope = (1 - t) ** 1.15 * (1 - 0.34 * Math.exp(-t * 7));
        const high = Math.max(0, h * slope * (1 + gully * rough * Math.min(1, t * 3)));
        at.push(Math.cos(a) * r * t * out, high, Math.sin(a) * r * t * out);
        if (!k || !i) continue;
        const [n, c] = [round + 1, k * (round + 1) + i];
        index.push(c, c - 1, c - n - 1, c, c - n - 1, c - n);
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.solid(geometry, part);
  }

  /**
   * What gathers at the foot of a block of `w` by `d`: high against its side, running out unevenly
   * on the floor. The point is the middle of the block's foot.
   */
  skirt(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    reach: number,
    h: number,
    part: Part,
  ) {
    this.enter(x, y, z, part);
    // Once around: a place on the rim and the way out from it.
    const rim: [number, number, number, number][] = [];
    const sides = [
      [w / 2, -d / 2, 0, 1, d],
      [w / 2, d / 2, -1, 0, w],
      [-w / 2, d / 2, 0, -1, d],
      [-w / 2, -d / 2, 1, 0, w],
    ];
    for (const [cx, cz, ux, uz, long] of sides) {
      const steps = Math.max(2, Math.ceil(long / 0.36)),
        out = Math.atan2(-ux, uz);
      for (let i = 0; i < 4; i++) {
        const a = out - ((4 - i) / 4) * (Math.PI / 2);
        rim.push([cx, cz, Math.cos(a), Math.sin(a)]);
      }
      for (let i = 0; i < steps; i++) {
        const t = (i / steps) * long;
        rim.push([cx + ux * t, cz + uz * t, Math.cos(out), Math.sin(out)]);
      }
    }
    const [p, q] = [this.rng.next() * 6.28, this.rng.next() * 6.28],
      loose = rim.map(() => this.rng.next());
    const RINGS = 5,
      at: number[] = [],
      index: number[] = [];
    rim.forEach(([bx, bz, nx, nz], i) => {
      const wave =
        0.5 + 0.28 * Math.sin(bx * 1.9 + bz * 2.7 + p) + 0.22 * Math.sin(bx * 5 - bz * 4 + q);
      const run = reach * (0.42 + 0.44 * wave + 0.3 * loose[i]),
        high = h * (0.35 + 0.5 * wave + 0.3 * loose[(i * 7) % loose.length]);
      for (let k = 0; k < RINGS; k++) {
        const t = k / (RINGS - 1),
          out = run * t - 0.04;
        at.push(
          bx + nx * out,
          k === RINGS - 1 ? -0.012 : high * (1 - t) ** 1.7 + 0.008,
          bz + nz * out,
        );
        if (k === RINGS - 1) continue;
        const [c, n] = [i * RINGS + k, ((i + 1) % rim.length) * RINGS + k];
        index.push(c, n + 1, c + 1, c, n, n + 1);
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.solid(geometry, part);
  }

  /**
   * A low bank along a line on the floor, which has the inside on its right. `high` says how
   * high it stands at a point; it falls away softly on the inside and steeply on the outside.
   */
  bank(
    line: [number, number][],
    [inside, outside]: [number, number],
    high: (x: number, z: number) => number,
    part: Part,
  ) {
    this.enter(0, 0, 0, part);
    const across = [
        -outside,
        -outside * 0.55,
        -outside * 0.15,
        inside * 0.2,
        inside * 0.55,
        inside,
      ],
      swell = [0, 0.55, 0.98, 0.9, 0.36, 0];
    const at: number[] = [],
      index: number[] = [];
    line.forEach(([x, z], i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]],
        [dx, dz] = [b[0] - a[0], b[1] - a[1]],
        long = Math.hypot(dx, dz) || 1,
        h = high(x, z),
        // Where it is low it has spread less, too, and ends in a tongue instead of a cut.
        spread = Math.min(1, 0.15 + h * 5);
      across.forEach((wide, k) => {
        const out = wide * spread,
          loose = k && k < 5 ? (this.rng.next() - 0.5) * 0.1 * spread : 0;
        at.push(
          x - (dz / long) * (out + loose),
          swell[k] * h * (0.86 + this.rng.next() * 0.28) + (k % 5 ? 0.006 : -0.012),
          z + (dx / long) * (out + loose),
        );
        if (!i || !k) return;
        const [c, n] = [i * 6 + k, 6];
        index.push(c, c - 1, c - n, c - 1, c - n - 1, c - n);
      });
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.solid(geometry, part);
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

  /** A tree or a bush whose foot is at the point. `color` is its sunlit green. */
  plant(x: number, y: number, z: number, size: number, kind: PlantKind, part: Part) {
    this.enter(x, y, z, part);
    this.plants.push(plantAt(kind, part.color, this.matrix, size, this.rng));
  }

  /** A faceted ball, squashed to `flat` of its height: crowns, bushes, rocks and sacks. */
  ball(
    x: number,
    y: number,
    z: number,
    r: number,
    part: Part & { flat?: number; detail?: number; smooth?: boolean },
  ) {
    this.enter(x, y, z, part);
    const geometry = new IcosahedronGeometry(r, part.detail ?? 0);
    geometry.scale(1, part.flat ?? 1, 1);
    const { position, normal } = geometry.attributes;
    this.add(position.array, part.smooth ? normal.array : null, part);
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
    geometry.setAttribute('aDetail', new BufferAttribute(new Float32Array(this.detail), 4));
    geometry.setAttribute('aEdge', new BufferAttribute(new Float32Array(this.edge), 4));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
