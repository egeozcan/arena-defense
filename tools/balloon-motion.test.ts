import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  arenaFor,
  BALLOONS,
  newRun,
  Random,
  vehicleRadius,
  type BalloonKind,
} from '../src/sim/data';
import { initPhysics, Simulation } from '../src/sim/engine';
import { chooseBalloonHeading, freePinchedBalloon } from '../src/sim/balloon-motion';
import { stockVehicle } from '../src/ui/wave-forecast';
import { neutralDriverInput } from '../src/sim/vehicle-pilot';
await initPhysics();

function solitary(kind: BalloonKind, fleeing = false) {
  const sim = new Simulation(newRun('easy', 'yard'));
  sim.wave = [
    {
      tick: 0,
      gate: 0,
      lane: 0.5,
      kind,
      layer: 1,
      fleeing,
      regen: false,
      armor: kind === 'armored',
    },
  ];
  sim.step();
  return sim;
}

test('balloons enter beside a parked vehicle at the gate and high-flyers pass above it', () => {
  const run = newRun('easy', 'yard');
  run.fleet = [{ ...stockVehicle('excavator'), id: 1, x: 1, z: 23, placed: true }];
  const sim = new Simulation(run);
  try {
    sim.vehicles[0].attackTick = 10000;
    sim.wave = (['armored', 'high'] as const).map((kind) => ({
      tick: 0,
      gate: 0,
      lane: 0.5,
      kind,
      layer: 1,
      fleeing: false,
      regen: false,
      armor: false,
    }));
    sim.step();
    const [ground, air] = sim.balloons,
      [v] = sim.vehicles;
    assert.ok(
      Math.hypot(ground.px - v.px, ground.pz - v.pz) >= vehicleRadius(v) + BALLOONS.armored.radius,
    );
    assert.equal(air.pz, 24);
  } finally {
    sim.dispose();
  }
});

test('a pack entering the same lane has separated bodies and a clear way out of the gate', () => {
  const sim = new Simulation(newRun('hard', 'barn'));
  try {
    sim.wave = Array.from(
      { length: 14 },
      () =>
        ({
          tick: 0,
          gate: 0,
          lane: 0.3,
          kind: 'basic',
          layer: 1,
          fleeing: false,
          regen: false,
          armor: false,
        }) as const,
    );
    sim.step();
    const r = BALLOONS.basic.radius;
    for (const b of sim.balloons) {
      for (const o of sim.arena.obstacles) {
        if (b.py - r >= o.h || o.x - o.w / 2 > Math.max(3, b.px) + r || o.x + o.w / 2 < b.px - r)
          continue;
        assert.ok(Math.abs(b.pz - o.z) >= o.d / 2 + r, 'balloon stuck behind the stack');
      }
      for (const other of sim.balloons)
        if (b.id < other.id)
          assert.ok(Math.hypot(b.px - other.px, b.py - other.py, b.pz - other.pz) >= r * 2);
    }
  } finally {
    sim.dispose();
  }
});

test('a fully blocked entry waits a tick without losing the spawn or forcing an overlap', () => {
  const sim = new Simulation(newRun('easy', 'yard'));
  try {
    sim.wave = [
      {
        tick: 0,
        gate: 0,
        lane: 0.5,
        kind: 'armored',
        layer: 1,
        fleeing: false,
        regen: false,
        armor: true,
      },
    ];
    const { width, depth, ceiling } = sim.arena;
    sim.arena.obstacles.push({
      x: width / 2,
      z: depth / 2,
      w: width,
      d: depth,
      h: ceiling,
      kind: 'pile',
    });
    for (let tick = 0; tick < 2; tick++) {
      sim.step();
      assert.equal(sim.balloons.length, 0);
      assert.equal(sim.pending, 1);
    }
    sim.arena.obstacles.pop();
    sim.step();
    assert.equal(sim.balloons.length, 1);
    assert.equal(sim.pending, 0);
  } finally {
    sim.dispose();
  }
});

test('a crane pushing an armored balloon against a wall lets it escape along the wall', () => {
  const run = newRun('easy', 'yard');
  run.fleet = [
    { ...stockVehicle('crane'), id: 1, x: 4, z: 23, rotation: -Math.PI / 2, placed: true },
  ];
  const sim = new Simulation(run);
  try {
    sim.wave = [
      {
        tick: 0,
        gate: 0,
        lane: 0.5,
        kind: 'armored',
        layer: 1,
        fleeing: false,
        regen: false,
        armor: true,
      },
    ];
    sim.enqueue({ ability: 'pilot', vehicleId: 1 });
    sim.step();
    const [b] = sim.balloons,
      [v] = sim.vehicles;
    Object.assign(b, { dx: -1, dz: 0, nextTurn: Infinity });
    sim.enqueue({
      ability: 'drive',
      vehicleId: 1,
      input: { ...neutralDriverInput(), throttle: 1 },
    });
    const r = BALLOONS.armored.radius;
    for (let i = 0; i < 160; i++) {
      sim.step();
      assert.ok(b.x >= r - 0.01, 'balloon forced through the wall');
      assert.ok(
        Math.hypot(v.x - b.x, v.z - b.z) >= vehicleRadius(v) + r - 0.01,
        'balloon forced into the crane',
      );
    }
    assert.ok(
      v.x < 1.4 && Math.abs(b.z - v.z) > 1,
      'the crane reached the wall and the balloon slipped aside',
    );
  } finally {
    sim.dispose();
  }
});

test('a millimetre of resting contact does not send a balloon around the far side of the cab', () => {
  const arena = arenaFor('barn');
  arena.obstacles = [{ x: 3, z: 11, w: 3, d: 2, h: 2, kind: 'hay' }];
  const cab = { kind: 'harvester' as const, x: 1.67, z: 14.295 };
  const here = { x: 1.805, y: 1.9, z: 12.599 };
  const next = freePinchedBalloon(arena, [cab], 'layered', here);
  assert.ok(next);
  assert.ok(Math.hypot(next.x - here.x, next.z - here.z) < 0.2);
  assert.ok(
    Math.hypot(next.x - cab.x, next.z - cab.z) >=
      vehicleRadius(cab) + BALLOONS.layered.radius - 0.008,
  );
  assert.ok(next.z >= 12.598);
});

test('a drifting balloon meets the cab even above track height', () => {
  const run = newRun('easy', 'yard');
  run.fleet = [{ ...stockVehicle('crane'), id: 1, x: 4, z: 22, placed: true }];
  const sim = new Simulation(run);
  try {
    const [v] = sim.vehicles;
    sim.wave = [
      {
        tick: 0,
        gate: 0,
        lane: v.z / sim.arena.depth,
        kind: 'basic',
        layer: 1,
        fleeing: false,
        regen: false,
        armor: false,
      },
    ];
    sim.step();
    const [b] = sim.balloons;
    Object.assign(b, { y: 1.9, float: 1.9, dx: 1, dz: 0, nextTurn: Infinity });
    sim.world.forEachRigidBody((body) => {
      if (body.isDynamic()) body.setTranslation({ x: b.x, y: b.y, z: b.z }, true);
    });
    for (let i = 0; i < 300; i++) {
      sim.step();
      assert.ok(
        Math.hypot(b.x - v.x, b.z - v.z) > vehicleRadius(v),
        'balloon travelled through the cab',
      );
    }
  } finally {
    sim.dispose();
  }
});

test('every balloon visibly drifts, with armored balloons and carriers moving more slowly', () => {
  const distances = new Map<BalloonKind, number>();
  for (const kind of ['basic', 'layered', 'armored', 'high', 'carrier'] as BalloonKind[]) {
    const sim = solitary(kind);
    const b = sim.balloons[0],
      start = { x: b.x, z: b.z };
    for (let tick = 0; tick < 150; tick++) sim.step();
    const distance = Math.hypot(b.x - start.x, b.z - start.z);
    assert.ok(distance > 0.5, `${kind} only moved ${distance}m in 2.5s`);
    distances.set(kind, distance);
    sim.dispose();
  }
  assert.ok(distances.get('basic')! > 1.8);
  assert.ok(distances.get('basic')! > distances.get('armored')! * 2);
  assert.ok(distances.get('high')! > distances.get('carrier')!);
});

test('a heading is held between steering decisions spaced three to five seconds apart', () => {
  const sim = solitary('basic', true);
  try {
    const b = sim.balloons[0];
    let lastTurn = 0,
      decisions = 0;
    for (let tick = 0; tick < 1200; tick++) {
      const before = { dx: b.dx, dz: b.dz, due: b.nextTurn };
      sim.step();
      if (b.nextTurn === before.due) {
        assert.equal(b.dx, before.dx);
        assert.equal(b.dz, before.dz);
      } else {
        const at = sim.tick - 1;
        assert.equal(at, before.due);
        assert.ok(at - lastTurn >= 180 && at - lastTurn <= 300);
        assert.ok(b.nextTurn - at >= 180 && b.nextTurn - at <= 300);
        decisions++;
        lastTurn = at;
      }
    }
    assert.ok(decisions >= 4);
  } finally {
    sim.dispose();
  }
});

test('fleeing balloons choose an evasive heading without steering through walls or low scenery', () => {
  const arena = arenaFor('yard');
  arena.obstacles = [];
  const b = { kind: 'basic' as const, x: 16, y: 1, z: 16, dx: 1, dz: 0, fleeing: true };
  const away = chooseBalloonHeading(arena, b, [{ x: 17, z: 16 }], new Random(3));
  assert.equal(away.dodge, true);
  assert.ok(away.dx < 0, 'a threat ahead should provoke an evasive turn');
  const edge = chooseBalloonHeading(arena, { ...b, x: arena.width - 1 }, [], new Random(3));
  assert.ok(edge.dx < 0, 'a balloon should turn back from the wall');
  arena.obstacles = [{ x: 7, z: 16, w: 2, d: 4, h: 2, kind: 'pile' }];
  const low = chooseBalloonHeading(arena, { ...b, x: 4, fleeing: false }, [], new Random(3));
  const high = chooseBalloonHeading(
    arena,
    { ...b, x: 4, y: 7, kind: 'high', fleeing: false },
    [],
    new Random(3),
  );
  assert.ok(low.dx < 0.85, 'low balloon should find an open path beside the pile');
  assert.ok(high.dx > 0.85, 'high balloon should be allowed to drift above the pile');
});
