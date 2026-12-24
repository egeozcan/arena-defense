import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  Vector2,
  Vector3,
} from 'three';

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
export const bushCrown = () =>
  once('bush', () =>
    crown(
      [
        [0, 0.3, 0, 0.6],
        [0.52, 0.2, 0.18, 0.44],
        [-0.46, 0.16, 0.12, 0.36],
      ],
      1,
      0.82,
      -0.1,
      0.8,
    ),
  );
/** One lump of a hedge far away: two dozen triangles, and hundreds of them stand in a view. */
export const hedgeLump = () => once('hedge', () => crown([[0, 0.25, 0, 0.8]], 0, 0.9, -0.3, 0.95));
/** Three soft skirts, each with a rolled hem. */
export const pineCrown = () =>
  once('pine', () => {
    const shape: LeafShape = { at: [], normal: [], light: [] };
    for (let i = 0; i < 3; i++) {
      const [foot, r, tall] = [0.72 + i * 0.78, 1.12 - i * 0.27, 1.5 - i * 0.12];
      const skirt = new LatheGeometry(
        [
          [r * 0.5, foot + 0.1],
          [r * 0.94, foot],
          [r, foot + 0.09],
          [r * 0.62, foot + tall * 0.42],
          [r * 0.24, foot + tall * 0.8],
          [0.001, foot + tall],
        ].map(([x, y]) => new Vector2(x, y)),
        12,
      ).toNonIndexed();
      const { position, normal } = skirt.attributes;
      for (let k = 0; k < position.count; k++) {
        shape.at.push(position.getX(k), position.getY(k), position.getZ(k));
        shape.normal.push(normal.getX(k), normal.getY(k), normal.getZ(k));
        const up = (position.getY(k) - foot) / tall;
        shape.light.push(Math.min(1, 0.12 + i * 0.16 + up * 0.75));
      }
      skirt.dispose();
    }
    return shape;
  });

/** Trunk and crown in one geometry, shaded so that an instance colour can tint it. */
export function woodsTree(detail: 1 | 2) {
  const { at, normal, light } = leafyCrown(detail);
  const trunk = new CylinderGeometry(0.12, 0.19, 1.5, 7, 1, true)
    .translate(0, 0.72, 0)
    .toNonIndexed();
  const count = at.length / 3 + trunk.attributes.position.count;
  const [position, normals, colors] = [0, 0, 0].map(() => new Float32Array(count * 3));
  position.set(at);
  position.set(trunk.attributes.position.array, at.length);
  normals.set(normal);
  normals.set(trunk.attributes.normal.array, at.length);
  const [deep, lit, bark] = ['#84a898', '#ffffff', '#8a5a3e'].map((hex) => new Color(hex)),
    c = new Color();
  for (let i = 0; i < count; i++)
    (i < light.length ? c.lerpColors(deep, lit, light[i]) : bark).toArray(colors, i * 3);
  trunk.dispose();
  const tree = new BufferGeometry();
  tree.setAttribute('position', new BufferAttribute(position, 3));
  tree.setAttribute('normal', new BufferAttribute(normals, 3));
  tree.setAttribute('color', new BufferAttribute(colors, 3));
  return tree;
}
