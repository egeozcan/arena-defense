import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { batchMeshes } from '../src/render/StaticBatch';

function panel() {
  return new Mesh(new BoxGeometry(), new MeshStandardMaterial());
}

test('batched tools move with their joint and yield only one picking surface', () => {
  const root = new Group();
  root.position.set(1, 0, 0);
  const pivot = new Group();
  pivot.userData.dynamic = true;
  pivot.position.set(2, 0, 0);
  const arm = panel();
  arm.position.x = 2;
  const tip = panel();
  tip.position.x = 3;
  const originalRaycast = arm.raycast;
  root.add(pivot);
  pivot.add(arm, tip);
  const restore = batchMeshes(root, true);
  assert.equal(arm.visible, false);
  assert.equal(tip.visible, false);
  const merged = pivot.children.find((child) => child.visible);
  assert.ok(merged instanceof Mesh);
  pivot.rotation.z = Math.PI / 2;
  root.updateMatrixWorld();
  const ray = new Raycaster(new Vector3(3.1, 2, 2), new Vector3(0, 0, -1));
  const hits = () => ray.intersectObject(root).map((hit) => hit.object);
  assert.deepEqual(hits(), [merged]);
  restore();
  assert.equal(arm.raycast, originalRaycast);
  assert.equal(merged.parent, null);
  assert.deepEqual(hits(), [arm]);
});

test('moving lights and tinted glass keep independent materials during batching', () => {
  const root = new Group();
  const housing = panel(),
    lens = panel(),
    glass = panel();
  lens.userData.dynamic = true;
  glass.material.transparent = true;
  root.add(housing, lens, glass);
  const restore = batchMeshes(root, true);
  assert.equal(housing.visible, false);
  assert.equal(lens.visible, true);
  assert.equal(glass.visible, true);
  restore();
  assert.equal(root.children.length, 3);
  assert.equal(housing.visible, true);
});
