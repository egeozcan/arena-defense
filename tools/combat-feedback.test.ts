import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arenaFor } from '../src/sim/data';
import { stockVehicle } from '../src/ui/wave-forecast';
import { clearToolPath, firstBarrier, flight, sample, type Point } from '../src/sim/projectiles';
import { CombatAudio } from '../src/ui/combat-audio';
import { stepRotor, toolPulse } from '../src/render/tool-motion';

test('mixer arcs clear low scenery, clip higher surfaces and match the aiming check', () => {
  const arena = arenaFor('barn');
  const v = { ...stockVehicle('mixer'), x: 12, z: 12 };
  const aim = { kind: 'basic' as const, x: 12, y: 1, z: 19 };
  const path = flight(v, aim, arena.ceiling);
  const mid = sample(path, 0.5);
  assert.deepEqual(sample(path, 0), path.from);
  assert.deepEqual(sample(path, 1), path.to);
  assert.ok(mid[1] > path.from[1]);
  const wall = { kind: 'hay' as const, x: mid[0], z: mid[2], d: 0.04, w: 2, h: 1.5 };
  arena.obstacles = [wall];
  assert.ok(clearToolPath(arena, v, aim));
  wall.h = 5;
  assert.equal(clearToolPath(arena, v, aim), false);
  const contact = firstBarrier(arena, path)!;
  assert.equal(contact.material, 'hay');
  assert.ok(contact.fraction < 0.5);
  const i = Math.floor(path.ticks * contact.fraction);
  assert.deepEqual(firstBarrier(arena, path, i / path.ticks, (i + 1) / path.ticks), contact);
});

test('tool sound consumes each batch once, ignores muted history, and resets with a new session', () => {
  const audio = new CombatAudio();
  const point: Point = [0, 1, 0];
  const attack = {
    tick: 0,
    kind: 'baler' as const,
    vehicleId: 1,
    angle: 0,
    heading: 0,
    center: [0, 0] as [number, number],
    from: point,
    to: point,
  };
  const impact = {
    tick: 6,
    kind: 'baler' as const,
    vehicleId: 1,
    direction: point,
    at: point,
    radius: 0,
    popped: false,
    material: 'armor' as const,
  };
  const frame = {
    session: 1,
    tick: 8,
    vehicles: [],
    driverId: null,
    attacks: [attack],
    impacts: [impact, impact],
  };
  assert.equal(audio.cues(frame, 1, true).length, 2);
  assert.equal(audio.cues(frame, 1.1, true).length, 0);
  frame.tick = 15;
  frame.attacks.push({ ...attack, tick: 11 });
  assert.equal(audio.cues(frame, 1.2, false).length, 0);
  frame.tick++;
  assert.equal(audio.cues(frame, 2, true).length, 0);
  frame.session++;
  assert.equal(audio.cues(frame, 3, true).length, 2);
});

test('tool compression has a softer return and settles even when the frame jumps', () => {
  assert.equal(toolPulse('baler', 0), 0);
  assert.ok(toolPulse('baler', 3) > toolPulse('sprayer', 3));
  assert.ok(toolPulse('baler', 10) < 0);
  assert.equal(toolPulse('baler', 20), 0);
});

test('a wide bale reaches a wall-side balloon before the wall, while intervening hay blocks it', () => {
  const arena = { ...arenaFor('barn'), obstacles: [] as ReturnType<typeof arenaFor>['obstacles'] };
  const v = { ...stockVehicle('baler'), x: 8, z: 6 };
  v.upgrades.unique = 4;
  const target = { kind: 'basic' as const, x: 8, y: 2, z: 0.43 };
  const path = flight(v, target, arena.ceiling);
  assert.ok(firstBarrier(arena, path)!.fraction < path.level);
  assert.ok(clearToolPath(arena, v, target));
  arena.obstacles.push({ x: 8, z: 2, w: 1, d: 0.5, h: 3, kind: 'hay' });
  assert.equal(clearToolPath(arena, v, target), false);
});

test('powered reels spool up, coast, reverse and hold their exact phase when paused', () => {
  const rotor = { speed: 0, angle: 0 };
  stepRotor(rotor, 18, 1 / 60);
  assert.ok(rotor.speed > 0 && rotor.speed < 18);
  const moving = { ...rotor };
  stepRotor(rotor, 0, 0);
  assert.deepEqual(rotor, moving);
  stepRotor(rotor, 0, 0.15);
  assert.ok(rotor.speed > 0 && rotor.speed < moving.speed && rotor.angle > moving.angle);
  stepRotor(rotor, -12, 0.6);
  assert.ok(rotor.speed < 0 && rotor.angle < 0);
});

test('powered reel motion is independent of render frequency', () => {
  function simulate(fps: number) {
    const rotor = { speed: 0, angle: 0 };
    for (const speed of [5, 28, 5, 0])
      for (let i = 0; i < fps; i++) stepRotor(rotor, speed, 1 / fps);
    return rotor;
  }
  const slow = simulate(30),
    fast = simulate(144);
  assert.ok(Math.abs(slow.angle - fast.angle) < 1e-10);
  assert.ok(Math.abs(slow.speed - fast.speed) < 1e-10);
});
