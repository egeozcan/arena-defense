import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arenaFor, VEHICLES, type VehicleKind } from '../src/sim/data';
import type { Balloon, SimVehicle } from '../src/sim/engine';
import { driverEye, neutralDriverInput } from '../src/sim/vehicle-pilot';
import { stockVehicle } from '../src/ui/wave-forecast';
import { bearingOf, readAim, toolState } from '../src/ui/screens/drive/aim';
import { blips } from '../src/ui/screens/drive/blips';

const arena = { ...arenaFor('barn', 1, 1), obstacles: [] };
/** Faces +z from the middle of the floor. */
const seat = (kind: VehicleKind, more: Partial<SimVehicle> = {}) =>
  ({
    ...stockVehicle(kind),
    id: 1,
    x: 20,
    z: 10,
    angle: 0,
    speed: 0,
    state: 'idle',
    attackTick: 0,
    pendingShots: [],
    ...more,
  }) as unknown as SimVehicle;
const balloon = (more: Partial<Balloon> = {}) =>
  ({ id: 7, kind: 'basic', layer: 1, x: 20, y: 1.2, z: 12, armor: false, ...more }) as Balloon;
/** What the reticle says when it points at a balloon straight ahead. */
const label = (v: SimVehicle, b?: Balloon) => {
  const [, eye, ahead] = driverEye(v.kind);
  const pitch = b ? Math.atan2(b.y - eye, b.z - v.z - ahead) : 0;
  return readAim(v, { arena, balloons: b ? [b] : [] }, { ...neutralDriverInput(), pitch }).label;
};

test('the reticle says whether to drive into it or to hold the button', () => {
  for (const kind of ['harvester', 'bulldozer'] as const)
    assert.equal(label(seat(kind), balloon()), 'Drive into it');
  const aimed = Object.keys(VEHICLES).filter((k) => k !== 'harvester' && k !== 'bulldozer');
  assert.equal(aimed.length, 6);
  for (const kind of aimed as VehicleKind[]) {
    const y = Math.max(1.2, VEHICLES[kind].min + 0.3);
    assert.match(label(seat(kind), balloon({ y })), /^Hold to /, kind);
  }
});

test('the reticle says what is in the way', () => {
  assert.match(label(seat('harvester'), balloon({ y: 5, z: 16 })), /above your reach$/);
  assert.equal(label(seat('harvester'), balloon({ armor: true })), 'Armor needs upgrades');
  const range = VEHICLES.sprayer.range;
  assert.equal(label(seat('sprayer'), balloon({ z: 10 + range + 2.4 })), '3 m closer');
  assert.equal(
    label(seat('sprayer', { state: 'stuck' }), balloon()),
    'Reverse with S and steer clear',
  );
  assert.equal(label(seat('crane')), 'Aim at a balloon');
});

test('the outlined balloon is the one the plate names', () => {
  const near = balloon({ id: 1, z: 11.5 }),
    marked = balloon({ id: 2, z: 12.5 });
  const aim = readAim(
    seat('harvester'),
    { arena, balloons: [near, marked] },
    neutralDriverInput(),
    marked,
  );
  assert.equal(aim.target?.id, 2);
});

test('the tool says when it is not ready', () => {
  assert.equal(toolState(seat('crane', { attackTick: 90 }), 0, false).text, 'Getting ready');
  assert.equal(toolState(seat('crane'), 0, false).text, 'Ready');
  assert.equal(toolState(seat('crane'), 0, true).text, 'Swinging');
});

test('north is the far wall and turning right goes clockwise', () => {
  assert.equal(bearingOf(Math.PI), 0);
  assert.equal(Math.round(bearingOf(Math.PI / 2)), 90);
  // Looking right lowers the angle in the simulation.
  assert.ok(bearingOf(Math.PI / 2 - 0.1) > bearingOf(Math.PI / 2));
});

test('radar marks keep every balloon and show both what is in reach and what is not', () => {
  const crowd = [
    balloon({ id: 1, y: 9, kind: 'high' }),
    balloon({ id: 2, y: 9, kind: 'high' }),
    balloon({ id: 3 }),
    balloon({ id: 4, x: 4, y: 9, kind: 'high' }),
  ];
  const marks = blips(crowd, stockVehicle('harvester'), 4);
  assert.equal(
    marks.reduce((sum, m) => sum + m.count, 0),
    crowd.length,
  );
  assert.deepEqual(
    marks.map((m) => [m.within?.kind, m.beyond?.kind, m.above]),
    [
      ['basic', 'high', true],
      [undefined, 'high', true],
    ],
  );
});
