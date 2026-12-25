import {
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Vector3,
  type InterleavedBufferAttribute,
} from 'three';

/** Moves a point of a finished shape, so that a whole assembly can lean, flare or bulge at once. */
export type Bend = (p: Vector3) => void;

/** Edges longer than this would stay straight where the shape round them is bent. */
const LONGEST = 0.24;
const NUDGE = 1e-3;

type Read = (name: string, i: number, k: number) => number;

/**
 * Cuts long edges in half until all are short. Both neighbours of an edge cut it in the same
 * place, so no gaps open between them.
 */
function refine(source: BufferGeometry) {
  const names = Object.keys(source.attributes),
    sizes = names.map((n) => source.attributes[n].itemSize),
    width = sizes.reduce((a, b) => a + b, 0),
    read: Read = (name, i, k) => source.attributes[name].getComponent(i, k),
    count = source.attributes.position.count,
    at = names.indexOf('position'),
    skip = sizes.slice(0, at).reduce((a, b) => a + b, 0);
  const corner = (i: number) => {
    const row: number[] = [];
    names.forEach((n, a) => {
      for (let k = 0; k < sizes[a]; k++) row.push(read(n, i, k));
    });
    return row;
  };
  const apart = (a: number[], b: number[]) =>
    Math.hypot(a[skip] - b[skip], a[skip + 1] - b[skip + 1], a[skip + 2] - b[skip + 2]);
  const done: number[][] = [];
  const cut = (a: number[], b: number[], c: number[]) => {
    const [ab, bc, ca] = [apart(a, b), apart(b, c), apart(c, a)],
      most = Math.max(ab, bc, ca);
    if (most <= LONGEST) return void done.push(a, b, c);
    const [p, q, r] = most === ab ? [a, b, c] : most === bc ? [b, c, a] : [c, a, b],
      half = p.map((v, i) => (v + q[i]) / 2);
    cut(p, half, r);
    cut(half, q, r);
  };
  for (let i = 0; i < count; i += 3) cut(corner(i), corner(i + 1), corner(i + 2));
  const out = new BufferGeometry();
  let from = 0;
  names.forEach((n, a) => {
    const flat = new Float32Array(done.length * sizes[a]);
    done.forEach((row, i) => {
      for (let k = 0; k < sizes[a]; k++) flat[i * sizes[a] + k] = row[from + k];
    });
    out.setAttribute(n, new BufferAttribute(flat, sizes[a]));
    from += sizes[a];
  });
  if (from !== width) throw new Error('lost an attribute');
  return out;
}

const [at, normal, side, up, a, b] = Array.from({ length: 6 }, () => new Vector3());
function read(v: Vector3, from: BufferAttribute | InterleavedBufferAttribute, i: number) {
  return v.set(from.getX(i), from.getY(i), from.getZ(i));
}

/** A bent copy. `into` leads from the geometry's own space to the one that the bend knows. */
export function bent(source: BufferGeometry, bend: Bend, into: Matrix4) {
  const loose = source.index ? source.toNonIndexed() : source,
    geometry = refine(loose.clone().applyMatrix4(into)),
    { position, normal: normals } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    read(at, position, i);
    if (normals) {
      // Two steps along the surface show how it lies after the bend.
      read(normal, normals, i).normalize();
      side
        .set(1, 0, 0)
        .addScaledVector(normal, -normal.x)
        .setY(side.y + (Math.abs(normal.x) > 0.9 ? 1 : 0))
        .cross(normal)
        .normalize();
      up.crossVectors(normal, side);
      a.copy(at).addScaledVector(side, NUDGE);
      b.copy(at).addScaledVector(up, NUDGE);
      bend(a);
      bend(b);
    }
    bend(at);
    position.setXYZ(i, at.x, at.y, at.z);
    if (normals) {
      a.sub(at).cross(b.sub(at)).normalize();
      normals.setXYZ(i, a.x, a.y, a.z);
    }
  }
  return geometry.applyMatrix4(new Matrix4().copy(into).invert());
}
