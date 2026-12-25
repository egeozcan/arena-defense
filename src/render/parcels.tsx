import { useEffect, useMemo } from 'react';
import { type ThreeElements, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  type Camera,
  type Mesh,
  type OrthographicCamera,
  type PerspectiveCamera,
  Sphere,
  Vector3,
} from 'three';

// Whoever sits in the middle of the arena has two thirds of the land behind them. Whatever is built
// in one piece would be drawn whole all the same, so here it is cut up: into square parcels, or, for
// the hills all round, into the slices of a cake.

/** Whether the scene is seen from within, not from above. */
export const useDriven = () =>
  !useThree(({ camera }) => (camera as OrthographicCamera).isOrthographicCamera);

const cornersOf = ({ index, attributes: { position } }: BufferGeometry) => ({
  count: index?.count ?? position.count,
  corner: index ? (i: number) => index.getX(i) : (i: number) => i,
});

/** Squares of `side` metres that share the corners of one geometry. Dispose of them together. */
export function parcels(geometry: BufferGeometry, side: number) {
  const { position } = geometry.attributes,
    { count, corner } = cornersOf(geometry),
    lots = new Map<string, number[]>();
  for (let i = 0; i < count; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)],
      lot = [position.getX(a), position.getZ(a)].map((at) => Math.floor(at / side)).join();
    let list = lots.get(lot);
    if (!list) lots.set(lot, (list = []));
    list.push(a, b, c);
  }
  return [...lots.values()].map((list) => {
    const lot = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes))
      lot.setAttribute(name, attribute);
    lot.setIndex(new BufferAttribute(new Uint32Array(list), 1));
    lot.boundingSphere = round(list, (i, p) => p.fromBufferAttribute(position, i));
    return lot;
  });
}

const spot = new Vector3();
/** A sphere round the corners in `list` alone: three would take all that the parcels share. */
function round(list: number[], at: (corner: number, out: Vector3) => Vector3) {
  const low = new Vector3(Infinity, Infinity, Infinity),
    high = low.clone().negate();
  for (const corner of list) {
    low.min(at(corner, spot));
    high.max(spot);
  }
  return new Sphere(low.clone().add(high).multiplyScalar(0.5), low.distanceTo(high) / 2);
}

/** A mesh in parcels, so that only those in the picture are drawn. */
export function Parcels({
  geometry,
  side,
  ...mesh
}: { geometry: BufferGeometry; side: number } & Omit<ThreeElements['mesh'], 'geometry' | 'ref'>) {
  const lots = useMemo(() => parcels(geometry, side), [geometry, side]);
  useEffect(
    () => () => {
      for (const lot of lots) lot.dispose();
    },
    [lots],
  );
  return lots.map((lot, i) => (
    <mesh key={i} geometry={lot} raycast={() => null} dispose={null} {...mesh} />
  ));
}

/** Things that stand still, sorted into squares of `side` metres. */
export function byParcel<T>(things: T[], side: number, at: (thing: T) => [x: number, z: number]) {
  const lots = new Map<string, T[]>();
  for (const thing of things) {
    const key = at(thing)
      .map((v) => Math.floor(v / side))
      .join();
    const lot = lots.get(key);
    if (lot) lot.push(thing);
    else lots.set(key, [thing]);
  }
  return [...lots.values()];
}

const SLICES = 48;
const look = new Vector3();

/**
 * Sorts what lies all round the origin by its direction, twice over, so that whatever slice of the
 * horizon a camera sees is one run of triangles. `stray` is how far, in radians, a thing can seem
 * off its direction because the camera is not quite in the middle.
 */
export function slices(geometry: BufferGeometry, stray: number) {
  const { position } = geometry.attributes,
    { count, corner } = cornersOf(geometry),
    lists = Array.from({ length: SLICES }, (): number[] => []);
  let reach = 0;
  for (let i = 0; i < count; i += 3) {
    const at = [corner(i), corner(i + 1), corner(i + 2)],
      turns = at.map((c) => Math.atan2(position.getX(c), position.getZ(c)));
    // A triangle belongs to the slice of its first corner, and may reach a little out of it.
    for (const turn of turns) {
      const off = Math.abs(turn - turns[0]);
      reach = Math.max(reach, Math.min(off, Math.PI * 2 - off));
    }
    const slice = Math.floor(((turns[0] + Math.PI) / (Math.PI * 2)) * SLICES) % SLICES;
    lists[slice].push(...at);
  }
  const starts = [0];
  for (const list of [...lists, ...lists]) starts.push(starts[starts.length - 1] + list.length);
  const index = new Uint32Array(starts[starts.length - 1]);
  [...lists, ...lists].forEach((list, i) => index.set(list, starts[i]));
  geometry.setIndex(new BufferAttribute(index, 1));
  const spare = stray + reach;

  /** To be set as `onBeforeRender` of every mesh with this geometry. */
  return function (this: Mesh, _gl: unknown, _scene: unknown, camera: Camera) {
    const [from, to] = seen(camera, spare);
    geometry.setDrawRange(starts[from], starts[to] - starts[from]);
  };
}

/** First slice and the one after the last that a camera may see. */
function seen(camera: Camera, spare: number): [number, number] {
  camera.getWorldDirection(look);
  const flat = Math.hypot(look.x, look.z);
  const { fov, aspect, isPerspectiveCamera } = camera as PerspectiveCamera;
  if (!isPerspectiveCamera) return [0, SLICES];
  // The angle of a camera that films a side of a cube is negative.
  const up = Math.tan((Math.abs(fov) * Math.PI) / 360),
    // The corners of the picture reach furthest round when the camera looks up or down.
    narrow = flat - up * Math.abs(look.y);
  if (narrow <= 0.05) return [0, SLICES];
  // Meshes with slices are not turned, or their own heading would have to be taken off here.
  const half = Math.atan((up * Math.abs(aspect)) / narrow) + spare,
    middle = Math.atan2(look.x, look.z) + Math.PI,
    slice = (Math.PI * 2) / SLICES;
  if (half >= Math.PI - slice) return [0, SLICES];
  const from = Math.floor((middle - half) / slice),
    to = Math.ceil((middle + half) / slice),
    turn = from < 0 ? SLICES : 0;
  return [from + turn, to + turn];
}

/** Metres to a texel of the shadow map from which on a bolt casts no shadow to speak of. */
const COARSE = 0.012;

type Shading = Pick<Mesh, 'onBeforeShadow' | 'onAfterShadow'>;
/**
 * For a mesh whose small parts stay out of coarse shadow maps. Its large parts have to come first,
 * and end with corner number `corners`.
 */
export const shadeFirst = (corners: number): Shading => ({
  onBeforeShadow(_gl, _object, _camera, light, geometry) {
    const { left, right } = light as unknown as OrthographicCamera;
    if ((right - left) / 2048 > COARSE) geometry.setDrawRange(0, corners);
  },
  onAfterShadow(_gl, _object, _camera, _light, geometry) {
    geometry.setDrawRange(0, Infinity);
  },
});

const box = new Vector3();
/** Whether a part is large enough for its shadow to be seen on the ground. */
export function throwsShade(part: BufferGeometry) {
  part.computeBoundingBox();
  const [, middle, long] = part
    .boundingBox!.getSize(box)
    .toArray()
    .sort((a, b) => a - b);
  return long > 0.18 && middle > 0.035;
}
/** The parts that throw a shadow first, and how many corners those have together. */
export function bigFirst(parts: BufferGeometry[]): [BufferGeometry[], number] {
  const big = parts.filter(throwsShade),
    small = parts.filter((part) => !big.includes(part));
  return [
    [...big, ...small],
    big.reduce((sum, { attributes: { position } }) => sum + position.count, 0),
  ];
}
