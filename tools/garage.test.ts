import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, upgradePrice, type OwnedVehicle, type VehicleKind } from '../src/sim/data';
import { forecast, stockVehicle } from '../src/ui/wave-forecast';
import {
  changesBetween,
  fixesWave,
  priceUpTo,
  reachableTier,
  withTier,
} from '../src/ui/screens/garage/tiers';

const vehicle = (id: number, kind: VehicleKind, placed = true): OwnedVehicle => ({
  ...stockVehicle(kind),
  id,
  placed,
});

test('one path reaches tier 5, the second stops at 2 and the others close', () => {
  let v = vehicle(1, 'harvester');
  assert.equal(reachableTier(v, 'attack'), 5);
  v = withTier(withTier(v, 'attack', 2), 'unique', 3);
  assert.equal(reachableTier(v, 'unique'), 5);
  assert.equal(reachableTier(v, 'attack'), 2);
  assert.equal(reachableTier(v, 'speed'), 0);
});

test('the price of several tiers is the sum of the steps the rules charge', () => {
  const run = newRun('easy');
  let v = vehicle(1, 'sprayer'),
    sum = 0;
  for (let tier = 1; tier <= 3; tier++) {
    sum += upgradePrice(run, v, 'unique');
    v = withTier(v, 'unique', tier);
  }
  assert.equal(priceUpTo(run, vehicle(1, 'sprayer'), 'unique', 3), sum);
  assert.equal(priceUpTo(run, v, 'unique', 3), 0);
});

test('a build compared with itself shows no changes', () => {
  const v = vehicle(1, 'excavator');
  assert.deepEqual(changesBetween(v, v), []);
  assert.ok(changesBetween(v, withTier(v, 'traction', 1)).some((c) => c.label === 'Grip'));
});

test('an upgrade gets no credit for a gap that deploying the parked vehicle closes', () => {
  const crane = vehicle(2, 'crane', false);
  const run = { ...newRun('easy'), round: 9, fleet: [vehicle(1, 'sprayer'), crane] };
  assert.ok(forecast(run, [run.fleet[0]]).gaps.length, 'round 9 needs the crane');
  assert.equal(forecast(run, run.fleet).gaps.length, 0);
  assert.equal(fixesWave(run, crane, withTier(crane, 'traction', 1))?.closes, false);
});
