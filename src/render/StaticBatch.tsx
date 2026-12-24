import { useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Batchable = MeshStandardMaterial | MeshBasicMaterial | MeshLambertMaterial;

// Material settings other than color, which is baked into vertex colors.
function materialKey(m: Batchable) {
  const lit = m instanceof MeshStandardMaterial;
  const physical = m instanceof MeshPhysicalMaterial;
  return [
    m.type,
    m.customProgramCacheKey(),
    m.map?.uuid,
    physical ? m.clearcoatRoughnessMap?.uuid : '',
    lit ? m.roughnessMap?.uuid : '',
    lit ? m.normalMap?.uuid : '',
    lit ? m.metalnessMap?.uuid : '',
    lit ? m.bumpMap?.uuid : '',
    lit ? m.bumpScale : '',
    lit ? m.emissiveMap?.uuid : '',
    m.side,
    m.alphaTest,
    m instanceof MeshBasicMaterial ? '' : m.emissive.getHexString() + m.emissiveIntensity,
    lit ? `${m.roughness},${m.metalness},${m.flatShading}` : '',
    physical ? `${m.clearcoat},${m.clearcoatRoughness}` : '',
  ].join('|');
}

function batchable(material: Mesh['material']): material is Batchable {
  return (
    !Array.isArray(material) &&
    (material instanceof MeshStandardMaterial ||
      material instanceof MeshBasicMaterial ||
      material instanceof MeshLambertMaterial) &&
    !material.transparent &&
    !material.vertexColors &&
    !material.wireframe
  );
}

// Below this world height a slab sits on the floor and its shadow is not visible.
const FLAT = 0.05;

// Merges the static meshes rendered inside it into one mesh per material setup.
// Meshes under an object with userData.dynamic (animated parts), instanced
// meshes and transparent materials are left as they are. `deps` must change
// whenever the rendered children change so the batch is rebuilt.
// In articulated models each moving group is a new local batch root. A
// moving mesh or a light with a changing material remains entirely independent.
export function StaticBatch({
  children,
  deps,
  articulated = false,
}: {
  children: ReactNode;
  deps: readonly unknown[];
  articulated?: boolean;
}) {
  const root = useRef<Group>(null);
  useLayoutEffect(() => {
    const group = root.current;
    if (group) return batchMeshes(group, articulated);
  }, deps);
  return <group ref={root}>{children}</group>;
}

export function batchMeshes(group: Group, articulated = false) {
  group.updateWorldMatrix(true, true);
  const buckets = new Map<
    string,
    {
      parent: Object3D;
      material: Batchable;
      cast: boolean;
      receive: boolean;
      parts: BufferGeometry[];
    }
  >();
  const hidden = new Map<Mesh, Mesh['raycast']>();
  const skipRaycast = () => {};
  const visit = (object: Object3D, parent: Object3D, toLocal: Matrix4) => {
    if (!object.visible) return;
    if (object.userData.dynamic) {
      if (!articulated || !(object instanceof Group)) return;
      parent = object;
      toLocal = new Matrix4().copy(parent.matrixWorld).invert();
    }
    const material = object instanceof Mesh ? object.material : null;
    if (object instanceof Mesh && !(object instanceof InstancedMesh) && batchable(material)) {
      const source: BufferGeometry = object.geometry;
      // Not `clone`, which first builds a whole rounded box with default measurements.
      const part = source.index ? source.toNonIndexed() : new BufferGeometry().copy(source);
      for (const name of Object.keys(part.attributes))
        if (name !== 'position' && name !== 'normal' && name !== 'uv') part.deleteAttribute(name);
      const count = part.attributes.position.count;
      if (!part.attributes.normal) part.computeVertexNormals();
      if (!part.attributes.uv)
        part.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
      part.applyMatrix4(new Matrix4().multiplyMatrices(toLocal, object.matrixWorld));
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) material.color.toArray(colors, i * 3);
      part.setAttribute('color', new BufferAttribute(colors, 3));
      part.computeBoundingBox();
      const box = part.boundingBox!;
      const cast = object.castShadow && box.max.y - box.min.y > FLAT;
      const key =
        `${parent.id}|${materialKey(material)}` +
        (articulated ? '' : `|${cast}|${object.receiveShadow}`);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { parent, material, cast, receive: object.receiveShadow, parts: [] };
        buckets.set(key, bucket);
      }
      bucket.cast ||= cast;
      bucket.receive ||= object.receiveShadow;
      bucket.parts.push(part);
      object.visible = false;
      // Raycaster visits invisible children too. Only the merged surface
      // should participate in picking, including through a moving joint.
      hidden.set(object, object.raycast);
      object.raycast = skipRaycast;
      return;
    }
    for (const child of object.children) visit(child, parent, toLocal);
  };
  visit(group, group, new Matrix4().copy(group.matrixWorld).invert());
  const merged: Mesh[] = [];
  for (const bucket of buckets.values()) {
    const geometry = mergeGeometries(bucket.parts);
    for (const part of bucket.parts) part.dispose();
    if (!geometry) continue;
    const material = bucket.material.clone();
    // A copy leaves the paint's own shader behind.
    material.onBeforeCompile = bucket.material.onBeforeCompile;
    material.customProgramCacheKey = bucket.material.customProgramCacheKey;
    material.vertexColors = true;
    material.color.set(0xffffff);
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.receive;
    mesh.matrixAutoUpdate = false;
    bucket.parent.add(mesh);
    merged.push(mesh);
  }
  return () => {
    for (const mesh of merged) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      (mesh.material as Batchable).dispose();
    }
    for (const [mesh, raycast] of hidden) {
      mesh.visible = true;
      mesh.raycast = raycast;
    }
  };
}
