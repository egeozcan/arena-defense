import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry, Float32BufferAttribute, Frustum, Matrix4, PerspectiveCamera } from 'three';
import { Random } from '../src/sim/data';
import { parcels, slices } from '../src/render/parcels';

/** Small triangles strewn between two distances from the middle, and up to `high` metres up. */
function strewn(near: number, far: number, high: number, count = 4000) {
  const rng = new Random(9),
    at: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = rng.next() * Math.PI * 2,
      r = near + (far - near) * rng.next(),
      y = rng.next() * high;
    for (let k = 0; k < 3; k++)
      at.push(Math.cos(a) * r + rng.next() * 2, y + rng.next(), Math.sin(a) * r + rng.next() * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  return geometry;
}

/** A driver somewhere up to `stray` metres off the middle who looks anywhere, now and then askew. */
function* drivers(stray: number, count: number) {
  const rng = new Random(77);
  for (let i = 0; i < count; i++) {
    const camera = new PerspectiveCamera(40 + rng.next() * 50, 0.6 + rng.next() * 1.8, 0.1, 400);
    const a = rng.next() * Math.PI * 2,
      r = Math.sqrt(rng.next()) * stray;
    camera.position.set(Math.cos(a) * r, 2, Math.sin(a) * r);
    camera.rotation.set((rng.next() - 0.5) * 1.2, rng.next() * 7, (rng.next() - 0.5) * 0.14, 'YXZ');
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    yield camera;
  }
}

const frustumOf = (camera: PerspectiveCamera) =>
  new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );

/** First corners of the triangles with a corner in the picture. */
function inPicture(geometry: BufferGeometry, camera: PerspectiveCamera) {
  const { position } = geometry.attributes,
    frustum = frustumOf(camera),
    seen = new Set<number>();
  const p = camera.position.clone();
  for (let i = 0; i < position.count; i++)
    if (frustum.containsPoint(p.fromBufferAttribute(position, i))) seen.add(i - (i % 3));
  return seen;
}

test('slices draw everything a driver sees, and leave out much of what lies behind', () => {
  const geometry = strewn(90, 160, 25),
    before = slices(geometry, 0.45),
    index = geometry.index!;
  let drawn = 0,
    views = 0;
  for (const camera of drivers(30, 160)) {
    before.call({} as never, null, null, camera);
    const { start, count } = geometry.drawRange,
      there = new Set<number>();
    for (let i = start; i < start + count; i += 3) {
      assert.ok(!there.has(index.getX(i)), 'nothing is drawn twice');
      there.add(index.getX(i));
    }
    for (const corner of inPicture(geometry, camera)) assert.ok(there.has(corner));
    drawn += count / geometry.attributes.position.count;
    views++;
  }
  assert.ok(drawn / views < 0.75, `${drawn / views}`);
});

test('parcels hold every triangle once, inside their own bounds', () => {
  const geometry = strewn(0, 60, 8),
    lots = parcels(geometry, 24),
    all: number[] = [];
  const p = new PerspectiveCamera().position;
  for (const { index, boundingSphere, attributes } of lots) {
    assert.equal(attributes.position, geometry.attributes.position);
    for (let i = 0; i < index!.count; i++) {
      const corner = index!.getX(i);
      if (i % 3 === 0) all.push(corner);
      p.fromBufferAttribute(attributes.position as Float32BufferAttribute, corner);
      assert.ok(boundingSphere!.distanceToPoint(p) < 1e-3);
    }
  }
  assert.deepEqual(
    all.sort((a, b) => a - b),
    Array.from({ length: 4000 }, (_, i) => i * 3),
  );
});
