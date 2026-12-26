import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Box3,
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  ShaderLib,
  type BufferGeometry,
  type ShaderMaterial,
  Vector3,
} from 'three';
import {
  arenaFor,
  trafficRadius,
  vehicleRadius,
  VEHICLES,
  type Obstacle,
  type VehicleKind,
} from '../src/sim/data';
import { driverEye } from '../src/sim/vehicle-pilot';
import { BalloonSprites } from '../src/render/balloon-sprites';
import { CAB_DEPTH, cabVertex, rearView } from '../src/render/cab-depth';
import { arrivalPose, FALL } from '../src/render/arrival';
import { Crowd, markOf, underBalloons } from '../src/render/crowd';
import { FleetMap } from '../src/render/fleet-map';
import { placeTag } from '../src/render/fleet-names';
import { toyParts } from '../src/render/toy-fleet';
import { toyRig } from '../src/render/toy-rig';
import { vehicleBounds } from '../src/render/vehicle-bounds';
import { OVERVIEW_SCALE, VehicleScales } from '../src/render/vehicle-scale';
import { FleetOutline } from '../src/render/VehicleOutlines';

const arena = { ...arenaFor('yard'), obstacles: [] };
const stock = { attack: 0, speed: 0, traction: 0, unique: 0 };
const material = new MeshBasicMaterial();

function model(scales: VehicleScales, kind: VehicleKind, id: number, upgraded = true) {
  const parts = toyParts(kind, upgraded ? { ...stock, attack: 2, unique: 5 } : stock);
  const rig = toyRig(kind, parts, material);
  scales.register(id, rig);
  const root = new Group().add(rig.chassis);
  const pose = { id, kind, x: 25, z: 15, angle: 0 };
  // Check real vertices, independently of the bounds used by the fitter.
  const box = () => {
    root.position.set(pose.x, 0, pose.z);
    root.rotation.y = pose.angle;
    root.scale.setScalar(scales.get(id));
    return new Box3().setFromObject(root, true);
  };
  return { rig, pose, box };
}

test('the crane and excavator fit as they close, turn, recoil and swing their tools', () => {
  const scales = new VehicleScales();
  const a = model(scales, 'crane', 1),
    b = model(scales, 'excavator', 2);
  const pair = [a.pose, b.pose];
  for (const gap of [15, 8, 5, 3.08, 2.1]) {
    b.pose.z = a.pose.z + gap;
    for (const angle of [0, Math.PI, 1.7]) {
      b.pose.angle = angle;
      a.rig.load.rotation.set(-0.25, 0, 0.24);
      a.rig.tool.rotation.x = -0.17;
      b.rig.tool.rotation.x = 0.26;
      b.rig.upper.rotation.y = Math.PI - angle;
      scales.update(pair, arena, [], null, 1 / 60);
      assert.ok(a.box().max.z + 0.119 <= b.box().min.z, `at ${gap} m, heading ${angle}`);
    }
  }
  const small = scales.get(1);
  scales.update([a.pose], arena, [], null, 1 / 60);
  assert.ok(scales.get(1) > small && scales.get(1) < OVERVIEW_SCALE);
  assert.equal(scales.get(2), 1, 'a blocked preview does not retain its last squeezed size');
  scales.update(pair, arena, [], 1, 1 / 60);
  assert.equal(scales.get(1), 1, 'entering the cab clears the overview size');
});

test('both stock and upgraded vehicles keep their wheels, headers and booms in their lane', () => {
  for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
    const scales = new VehicleScales();
    const a = model(scales, kind, 1, false),
      b = model(scales, kind, 2);
    b.pose.z += 2 * trafficRadius(a.pose) + 0.02;
    for (const angle of [0, 0.79, 1.57, 2.5, Math.PI]) {
      a.pose.angle = angle;
      b.pose.angle = angle + Math.PI;
      for (const { rig } of [a, b]) {
        rig.chassis.rotation.set(0.08, 0, -0.1);
        rig.reel.rotation.x = 0.7;
        rig.wheels.forEach((wheel) => (wheel.rotation.y = 0.68));
      }
      scales.update([a.pose, b.pose], arena, [], null, 1 / 60);
      assert.ok(
        Math.min(scales.get(1), scales.get(2)) >= 0.5,
        `${kind} must stay readable at legal spacing, heading ${angle}`,
      );
      assert.ok(a.box().max.z + 0.119 <= b.box().min.z, `${kind} at ${angle}`);
    }
  }
});

test('a landing crane keeps even its fully stretched boom inside the wall', () => {
  const scales = new VehicleScales();
  const { pose, box, rig } = model(scales, 'crane', 1);
  pose.z = arena.depth - 10.1;
  for (const t of [0, FALL, FALL + 0.06, FALL + 0.2]) {
    const { tall, rock } = arrivalPose(t);
    const wide = 1 / Math.sqrt(tall);
    rig.chassis.scale.set(wide, tall, wide);
    rig.chassis.rotation.z = rock;
    scales.update([pose], arena, [], null, 1 / 60);
    assert.ok(box().max.z < arena.depth, `boom past the wall at ${t}s`);
  }
});

test('the eye and near plane stay inside the chassis when driving up to a wall', () => {
  for (const kind of Object.keys(VEHICLES) as VehicleKind[]) {
    for (const side of ['front', 'rear'] as const) {
      const [x, , z] = driverEye(kind, side);
      // Include the driver's forward surge and the corners of the near plane.
      assert.ok(Math.hypot(x, z) + 0.3 < vehicleRadius({ kind }), kind);
    }
  }
});

test('a crane facing the driver keeps its swinging load outside the full-size cab', () => {
  const scales = new VehicleScales();
  const driver = { id: 1, kind: 'harvester' as const, x: 25, z: 15 };
  const { pose, box, rig } = model(scales, 'crane', 2);
  pose.angle = Math.PI;
  for (const gap of [12, 4.8, 3.24]) {
    pose.z = driver.z + gap;
    rig.load.rotation.x = 0.21;
    scales.update([driver, pose], arena, [], 1, 1 / 60);
    assert.equal(scales.get(1), 1);
    assert.ok(scales.get(2) <= 1);
    assert.ok(box().min.z >= driver.z + trafficRadius(driver) + 0.119, `at ${gap} m`);
  }
});

test('detailed bounds follow moving track instances and ignore the hidden originals', () => {
  const shape = new BoxGeometry(1, 1, 1);
  const source = new Mesh(shape, material);
  source.visible = false;
  source.position.z = 100;
  const links = new InstancedMesh(shape, material, 2);
  const rig = vehicleBounds('excavator', new Group().add(source, links));
  for (const z of [1, 1.4, 0.9]) {
    links.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, -1.5));
    links.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, z));
    rig.measure();
    assert.ok(Math.abs(rig.span(0, 1).body - (z + 0.5)) < 1e-6);
    assert.equal(rig.span(0, -1).body, 2);
  }
  links.dispose();
  shape.dispose();
});

test('changing views restores the native tool scale before registering it again', () => {
  const scales = new VehicleScales();
  const tool = new Group().add(new Mesh(new BoxGeometry(1, 1, 8), material));
  const root = new Group().add(tool);
  const crane = { id: 2, kind: 'crane' as const, x: 25, z: arena.depth - 2 };
  tool.scale.set(1.1, 1.18, 1.3);
  for (let i = 0; i < 3; i++) {
    const leave = scales.register(crane.id, vehicleBounds(crane.kind, root, tool));
    scales.update([crane], arena, [], 1, 1 / 60);
    assert.ok(tool.scale.z < 1);
    leave();
    assert.deepEqual(tool.scale.toArray(), [1.1, 1.18, 1.3]);
  }
});

test('only the driver’s own rear cutter uses the cockpit depth range', () => {
  const shape = new BoxGeometry();
  const cutter = new Mesh(shape, material);
  const deck = new Mesh(shape, [material, material]);
  const other = new Mesh(shape, material);
  const restore = rearView(new Group().add(cutter, deck));
  assert.notEqual(cutter.material, other.material);
  assert.equal(deck.material[0], cutter.material);
  assert.notEqual(cutter.material.customProgramCacheKey(), other.material.customProgramCacheKey());
  for (const shader of [ShaderLib.basic, ShaderLib.standard, ShaderLib.physical])
    assert.ok(cabVertex(shader.vertexShader).includes(CAB_DEPTH));
  restore();
  assert.equal(cutter.material, material);
  assert.equal(deck.material[0], material);
  shape.dispose();
});

test('walls, stacks and live hay limit the actual tool without leaving phantom bales', () => {
  const scales = new VehicleScales();
  const { pose, box } = model(scales, 'crane', 1);
  const hay: Obstacle = {
    x: pose.x,
    z: pose.z + 2,
    w: 1.2,
    d: 1.2,
    h: 1.2,
    kind: 'hay',
    loose: true,
  };
  const yard = { ...arena, obstacles: [hay] };
  scales.update([pose], yard, [], null, 1 / 60);
  assert.equal(scales.get(1), OVERVIEW_SCALE);
  scales.update([pose], yard, [hay], null, 1 / 60);
  assert.ok(box().max.z < hay.z - hay.d / 2);
  pose.angle = Math.PI / 2;
  const stack = { ...hay, loose: false, x: pose.x + 2, z: pose.z };
  scales.update([pose], { ...arena, obstacles: [stack] }, [], null, 1 / 60);
  assert.ok(box().max.x < stack.x - stack.w / 2);
  pose.x = arena.width - 1.3;
  scales.update([pose], arena, [], null, 1 / 60);
  assert.ok(box().max.x < arena.width);
});

const right = new Vector3(1, 0, 0),
  up = new Vector3(0, 1, 0),
  toward = new Vector3(0, 0, 1);

test('the outline follows this frame’s pose and only draws the outer shell when tinted', () => {
  const outline = new FleetOutline();
  const model = new Group().add(new Mesh(new BoxGeometry(2, 2, 2), material));
  const fleet = [{ id: 1, kind: 'crane' as const, upgrades: stock }];
  outline.models.set(1, model);
  for (const x of [0, 5, 10]) {
    if (x === 5) outline.tints.set(1, { hue: '#fff', width: 4 });
    else outline.tints.clear();
    outline.update(fleet, 1280, 720);
    model.position.x = x;
    outline.survey(right, up);
    assert.equal(outline.map.at(x, 0), 0);
    assert.equal(outline.map.at(x - 5, 0), -1);
    assert.equal(outline.group.children[1].visible, x === 5);
  }
  outline.dispose();
});

test('vehicles bought far apart keep distinct outline masks, also after a sale', () => {
  const fleet = [{ id: 1 }, { id: 255 }];
  assert.notEqual(markOf(fleet, 1), markOf(fleet, 255));
  assert.equal(markOf(fleet.slice(1), 255), 1);
});

test('the screen map distinguishes depth, distant vehicles and the edges of occupied cells', () => {
  const map = new FleetMap();
  map.begin();
  map.vehicle(1);
  map.dot(0.3, -1, 3);
  assert.equal(map.at(38.7, -1), -1);
  assert.equal(map.at(0.3, 37.4), -1);
  assert.equal(map.inFront(0.3, -1, 2, 0.1, 0.1), 0);
  assert.equal(map.inFront(0.3, -1, 4, 0.1, 0.1), 1);
  map.vehicle(2);
  map.dot(0.3, -1, 5);
  assert.equal(map.inFront(0.3, -1, 4, 0.1, 0.1), 0);
  assert.equal(map.at(0.3, -1), 1, 'name pointers meet the nearer cab first');
  map.reserve(4.81, 5, 2, 3);
  assert.equal(map.occupied(4.79, 4.82, 2, 2.01), true);
  map.begin();
  assert.equal(map.occupied(4.79, 4.82, 2, 2.01), false);
  assert.equal(map.inFront(0.3, -1, 10, 0.1, 0.1), 0);
});

test('a name stays put while clear, moves off a passing balloon and hides when boxed in', () => {
  const map = new FleetMap();
  const tag = { id: 1, u: 0, v: 0, aside: 0, lift: 0 };
  const frame = () => {
    map.begin();
    map.view(100, 100, 20, 200, 200, { left: 0, right: 0, top: 0, bottom: 80 });
    map.vehicle(1);
    map.dot(0, 0);
  };
  frame();
  assert.equal(placeTag(tag, 3, 1, map), true);
  assert.ok(tag.lift >= -0.5, 'clear of the bottom HUD');
  const first = { ...tag };
  frame();
  assert.equal(placeTag(tag, 3, 1, map), true);
  assert.deepEqual(tag, first);
  frame();
  map.reserve(first.aside - 1, first.aside + 1, first.lift - 1, first.lift + 1);
  assert.equal(placeTag(tag, 3, 1, map), true);
  assert.ok(Math.abs(tag.aside - first.aside) > 2.5 || Math.abs(tag.lift - first.lift) > 1.5);
  map.reserve(-5, 5, -5, 5);
  assert.equal(placeTag(tag, 3, 1, map), false);
});

test('crowd priority reorders sprites without changing their depth or cutting out the fleet', () => {
  const batch = new BalloonSprites(2);
  const camera = new OrthographicCamera();
  const look = { kind: 'high' as const, layer: 1, armor: false, fleeing: false, heading: 0 };
  batch.begin();
  batch.add({ ...look, sortLift: 4 }, 0, 2, 1, 1, 1, 0);
  batch.add(look, 0, 2, 4, 1, 1, 0);
  const mesh = batch.group.children[0] as Mesh<BufferGeometry, ShaderMaterial>;
  assert.equal(mesh.material.depthTest, true);
  assert.equal(mesh.material.depthWrite, false);
  assert.equal(mesh.material.stencilWrite, false);
  for (let frame = 0; frame < 2; frame++) {
    batch.commit(frame, 800, 600, camera);
    const at = mesh.geometry.getAttribute('aPlace');
    assert.deepEqual([at.getZ(0), at.getZ(1)], [4, 1]);
  }
  batch.dispose();
});

test('wide balloons count neighbours across more than one crowd cell', () => {
  const crowd = new Crowd(2);
  crowd.begin();
  for (const x of [1.49, 3.01]) crowd.add(x, 0, x, 1.2, false, right, up, toward);
  crowd.measure();
  crowd.line();
  assert.ok(crowd.near[0] > 0 && crowd.under[0] > 0);
  assert.deepEqual([...crowd.front], [0, 1]);
});

test('switching out of the overview restores the effects pass', () => {
  const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  mesh.renderOrder = 8;
  const restore = underBalloons(mesh);
  assert.equal(mesh.material.stencilWrite, true);
  assert.equal(mesh.material.depthWrite, false);
  restore();
  assert.equal(mesh.material.stencilWrite, false);
  assert.equal(mesh.material.depthWrite, true);
  assert.equal(mesh.renderOrder, 8);
});
