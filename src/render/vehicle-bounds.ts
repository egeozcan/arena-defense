import { InstancedMesh, Matrix4, Mesh, type Object3D } from 'three';
import type { VehicleKind } from '../sim/data';

/** Capture the native tool scale while the vehicle is fully extended. Both the
 * detailed vehicles and the overview toys move their tools about a fixed mount. */
export function vehicleBounds(kind: VehicleKind, chassis: Object3D, tool?: Object3D | null) {
  // The attachment point stays fixed as the boom telescopes, spray bar folds or header tucks in.
  const home = tool?.scale.clone();
  const header = kind === 'harvester' || kind === 'bulldozer';
  const boom = kind === 'crane' || kind === 'excavator';
  const short = !tool ? 1 : boom ? 0.38 : kind === 'sprayer' ? 0.6 : header ? 0.7 : 1;
  const extend = (portion: number) => {
    if (!tool || !home) return;
    const length = short + (1 - short) * portion;
    tool.scale.x = home.x * (boom ? 1 : length);
    tool.scale.z = home.z * (kind === 'sprayer' ? 1 : length);
  };
  const open: number[] = [];
  const folded: number[] = short === 1 ? open : [];
  const measure = () => {
    extend(1);
    project(chassis, open);
    if (short < 1) {
      extend(0);
      project(chassis, folded);
      extend(1);
    }
  };
  const span = (x: number, z: number) => {
    const body = furthest(folded, x, z);
    // Each corner moves linearly from stowed to extended. The line between the
    // two maxima bounds the projection at every intermediate extension.
    const extra = open === folded ? 0 : Math.max(0, furthest(open, x, z) - body);
    return { body, extra };
  };
  return { extend, measure, span };
}

export type VehicleBounds = ReturnType<typeof vehicleBounds>;

const matrices: Matrix4[] = [];
/** Project the eight corners of each moving part onto the ground, relative to the axle.
 * Exclude the parent, which still has the previous frame's drawing scale. */
function project(object: Object3D, out: number[], depth = 0) {
  if (depth === 0) out.length = 0;
  // Detailed vehicles batch their stationary meshes and hide the source geometry.
  if (!object.visible) return;
  if (object.matrixAutoUpdate) object.updateMatrix();
  const m = (matrices[depth] ??= new Matrix4());
  if (depth) m.multiplyMatrices(matrices[depth - 1], object.matrix);
  else m.copy(object.matrix);
  if (object instanceof Mesh) {
    // Instanced track links move relative to their mesh. Ordinary parts share
    // immutable local boxes, including the detailed vehicle's static batches.
    const source = object instanceof InstancedMesh ? object : object.geometry;
    if (source instanceof InstancedMesh || !source.boundingBox) source.computeBoundingBox();
    if (source.boundingBox!.isEmpty()) return;
    const { min, max } = source.boundingBox!;
    const e = m.elements;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? min.x : max.x,
        y = i & 2 ? min.y : max.y,
        z = i & 4 ? min.z : max.z;
      out.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
  }
  for (const child of object.children) project(child, out, depth + 1);
}

function furthest(points: number[], x: number, z: number) {
  let far = 0;
  for (let i = 0; i < points.length; i += 2) far = Math.max(far, x * points[i] + z * points[i + 1]);
  return far;
}
