import { IcosahedronGeometry, Vector3 } from 'three';

/** Triangles with smooth normals and, per corner, how much light the leaves there get (0 to 1). */
export interface LeafShape {
  at: number[];
  normal: number[];
  light: number[];
}
type Lobe = [number, number, number, number];

/** Round lobes grown into one crown. Triangles that end up inside another lobe are left out. */
function crown(lobes: Lobe[], detail: number, squash: number, low: number, high: number) {
  const shape: LeafShape = { at: [], normal: [], light: [] };
  const p = [new Vector3(), new Vector3(), new Vector3()],
    n = new Vector3();
  const buried = (point: Vector3, self: number) =>
    lobes.some(
      ([x, y, z, r], i) =>
        i !== self && Math.hypot(point.x - x, (point.y - y) / squash, point.z - z) < r * 0.985,
    );
  lobes.forEach(([x, y, z, r], self) => {
    const ball = new IcosahedronGeometry(1, detail),
      at = ball.attributes.position;
    for (let i = 0; i < at.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        p[k].fromBufferAttribute(at, i + k);
        p[k].set(x + p[k].x * r, y + p[k].y * r * squash, z + p[k].z * r);
      }
      if (p.every((corner) => buried(corner, self))) continue;
      for (const corner of p) {
        n.set(corner.x - x, (corner.y - y) / squash ** 2, corner.z - z).normalize();
        shape.at.push(corner.x, corner.y, corner.z);
        shape.normal.push(n.x, n.y, n.z);
        const height = Math.min(1, Math.max(0, (corner.y - low) / (high - low)));
        shape.light.push(Math.min(1, Math.max(0, height * 0.7 + (n.y * 0.5 + 0.5) * 0.42 - 0.08)));
      }
    }
    ball.dispose();
  });
  return shape;
}

const made = new Map<string, LeafShape>();
const once = (key: string, build: () => LeafShape) => {
  let shape = made.get(key);
  if (!shape) made.set(key, (shape = build()));
  return shape;
};
/** The crown of a broad tree whose trunk is about 1.4 tall. */
export const leafyCrown = (detail: 1 | 2) =>
  once(`leafy${detail}`, () =>
    crown(
      [
        [0, 1.75, 0, 0.95],
        [-0.62, 1.55, 0.18, 0.66],
        [0.66, 1.6, 0.1, 0.7],
        [0.02, 1.5, 0.6, 0.62],
        [0.02, 2.4, 0.05, 0.7],
      ],
      detail,
      0.94,
      0.95,
      2.9,
    ),
  );
/** One lump of a hedge or wood far away. Small ones do with twenty triangles. */
export const hedgeLump = (detail: 0 | 1) =>
  once(`hedge${detail}`, () => crown([[0, 0.25, 0, 0.8]], detail, 0.9, -0.3, 0.95));
