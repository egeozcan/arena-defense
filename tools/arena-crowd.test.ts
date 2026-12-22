import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { arenaFor, type OwnedVehicle, type VehicleKind } from '../src/sim/data';
import { aimedAt, FORK_RADIUS, gustWay, noAim } from '../src/render/AimFx';
import { Crowd } from '../src/render/crowd';
import {
  arriving,
  lensFor,
  outline,
  paradeSpots,
  type Extent,
  type Lens,
} from '../src/render/finale-layout';
import { FleetMap } from '../src/render/fleet-map';
import { fleetNames, placeTag, type Tag } from '../src/render/fleet-names';
import { Action, FollowCamera, type Stage } from '../src/render/follow-camera';
import { cornerAt } from '../src/render/corner';
import { inTheWay } from '../src/render/HeldVehicle';

const [right, up, toward] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

function pile(ranks: (i: number) => number = () => 0) {
  const crowd = new Crowd(80);
  crowd.begin();
  const at: [number, number, number][] = [];
  for (let i = 0; i < 60; i++) {
    const p: [number, number, number] = [(i % 10) * 0.5, Math.floor(i / 10) * 0.5, i * 0.05];
    at.push(p);
    crowd.add(...p, 0.7, false, right, up, toward, ranks(i));
  }
  crowd.measure();
  crowd.line();
  return { crowd, at };
}

test('the front row stands clear of itself and passes before the mass behind it', () => {
  const { crowd, at } = pile();
  const row = at.map((_, i) => i).filter((i) => crowd.front[i]);
  assert.ok(row.length > 3 && row.length < 30);
  for (const i of row)
    for (const j of at.keys()) {
      if (i === j) continue;
      const apart = Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]);
      if (crowd.front[j]) assert.ok(apart >= 1.4 * 0.8 - 1e-6);
      else if (apart < 1.4) assert.ok(at[i][2] + crowd.lift[i] > at[j][2]);
    }
});

test('a balloon round a vehicle is never in front, and one that is down for a while is', () => {
  const { crowd } = pile((i) => (i === 59 ? -1 : i === 22 ? 100 : 0));
  assert.equal(crowd.front[59], 0);
  assert.equal(crowd.front[22], 1);
});

const vehicle = (id: number, kind: VehicleKind, x = 0, z = 0) =>
  ({
    id,
    kind,
    x,
    z,
    rotation: 0,
    placed: true,
    spent: 0,
    targeting: 'Nearest',
    upgrades: { attack: 0, speed: 0, traction: 0, unique: 0 },
  }) as OwnedVehicle;

test('vehicles are called what the rail calls them', () => {
  const names = fleetNames([vehicle(4, 'crane'), vehicle(7, 'mixer'), vehicle(9, 'crane')]);
  assert.equal(names.get(4), 'Crane 1');
  assert.equal(names.get(9), 'Crane 2');
  assert.equal(names.get(7), 'Mixer');
});

test('only vehicles that overlap get a name, and it covers neither of them', () => {
  const map = new FleetMap();
  map.begin();
  for (const [id, x] of [
    [1, 0],
    [2, 2],
    [3, 12],
  ]) {
    map.vehicle(id);
    for (let u = -1.5; u <= 1.5; u += 0.25)
      for (let v = -1.5; v <= 1.5; v += 0.25) map.dot(x + u, v);
  }
  assert.deepEqual([...map.crossed()].sort(), [1, 2]);
  assert.equal(map.crossed(new Set(), 2).size, 0);
  const tag: Tag = { id: 1, u: 0, v: 0, aside: 0, lift: 0 };
  placeTag(tag, 3, 1.2, map, [], () => 0);
  const seen = map.cover(1, tag.aside - 1.5, tag.aside + 1.5, tag.lift - 0.6, tag.lift + 0.6);
  assert.equal(seen.others, 0);
  assert.ok(seen.own < 0.1);
});

test('what stands in the way of a vehicle is named, unless the arena itself is', () => {
  const arena = arenaFor('barn');
  const [held, other] = [vehicle(1, 'harvester'), vehicle(2, 'harvester', 14, 10)];
  assert.deepEqual(inTheWay(arena, [other], held, 14, 10), [other]);
  assert.deepEqual(inTheWay(arena, [other], held, 20, 10), []);
  assert.deepEqual(inTheWay(arena, [other], held, -3, 10), []);
  const [x, z] = cornerAt(held, 15, 11);
  assert.ok(Math.abs(x - 14) <= 1 && Math.abs(z - 10) <= 1);
});

test('aiming marks what the rules will hit, and a click is no gust', () => {
  const aim = { ...noAim(), on: true, armed: 'pitchfork', x: 10, z: 10 };
  assert.ok(aimedAt(aim, { kind: 'red', x: 10 + FORK_RADIUS - 0.01, z: 10 }));
  assert.ok(!aimedAt(aim, { kind: 'red', x: 10 + FORK_RADIUS, z: 10 }));
  const gust = { ...aim, armed: 'gust', from: { x: 9.5, z: 10 } };
  assert.equal(gustWay(gust), null);
  assert.deepEqual(gustWay({ ...gust, x: 13.5 }), { dx: 4, dz: 0, length: 4 });
});

test('the camera rests after a move and leaves room for where the fight is heading', () => {
  const stage: Stage = {
    width: 1600,
    height: 900,
    x: 800,
    y: 450,
    scale: 14,
    sink: 1.3,
    right: 0,
    up: 0,
    arenaWidth: 32,
    arenaHeight: 21,
    zones: [],
  };
  const box = (shift: number) => new Action().add(shift - 8, 0, 1, 5).add(shift + 8, 0, 1, 5);
  const camera = new FollowCamera();
  let moves = 0,
    last = 0;
  for (let t = 0; t < 30; t += 0.25) {
    camera.look(box(t * 0.5), stage, 0.25, box(t * 0.5 + 2.5));
    for (let i = 0; i < 15; i++) camera.step(1 / 60);
    const goal = (camera as unknown as { goal: { right: number } }).goal.right;
    if (goal !== last) moves++;
    last = goal;
  }
  assert.ok(moves <= 5, `${moves} moves`);
});

/** A block with the measures of a machine. */
function block(wide: number, tall: number, deep: number): Extent {
  const box = new Box3(new Vector3(-wide / 2, 0, -deep / 2), new Vector3(wide / 2, tall, deep / 2));
  const hull = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (i) =>
      new Vector3(
        i & 1 ? box.min.x : box.max.x,
        i & 2 ? box.min.y : box.max.y,
        i & 4 ? box.min.z : box.max.z,
      ),
  );
  return { box, hull };
}

test('the parade rises to the right and leaves the left third free, also while it arrives', () => {
  const [low, mid, crane] = [block(3.4, 2.8, 4), block(3, 3.6, 4), block(3, 8, 5)];
  for (const cast of [
    [low, crane],
    [low, mid, crane, low, mid],
    [mid, low, crane, mid, low, crane, mid, low, mid],
  ]) {
    const spots = paradeSpots(cast);
    const others = spots.slice(1).map((s, i) => ({ ...s, tall: cast[i + 1].box.max.y }));
    for (const a of others)
      for (const b of others) if (a.z === b.z && a.tall > b.tall) assert.ok(a.x > b.x);
    assert.ok(spots.every((s, i) => !i || s.z < spots[0].z));
    const points = cast.flatMap((e, i) => outline(e, spots[i], 2.3));
    const lens = lensFor(
      points,
      { left: 0.4, right: 0.985, top: 0.07, bottom: 0.955 },
      34,
      16 / 9,
      3,
    );
    const left = (at: Lens) =>
      Math.min(
        ...points.map((p) => 0.5 + at.shiftX + (p.x - at.x) / (at.z - p.z) / at.tall / at.aspect),
      );
    for (const along of [0, 0.3, 0.7, 1]) assert.ok(left(arriving(lens, points, along)) > 0.39);
  }
});

test('a hero with a boom has everybody else on its left', () => {
  const spots = paradeSpots([block(3, 8, 5), block(3, 3, 4), block(3, 3.4, 4)]);
  assert.ok(spots[0].turn > 0);
  assert.ok(spots.slice(1).every((s) => s.x < 0.7));
});
