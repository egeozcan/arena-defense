import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, type OwnedVehicle, type Run, type VehicleKind } from '../src/sim/data';
import type { PopEvent } from '../src/sim/engine';
import { advise } from '../src/ui/logic/advice';
import { postmortem } from '../src/ui/logic/postmortem';
import { stockVehicle } from '../src/ui/wave-forecast';
import { comebackFor } from '../src/ui/screens/combat/comeback';
import {
  bigPops,
  chargeOf,
  clock,
  freeSpot,
  laterText,
  liveState,
  rescueText,
  strandedText,
} from '../src/ui/screens/combat/moments';

const own = (kind: VehicleKind, id = 1, more: Partial<OwnedVehicle> = {}): OwnedVehicle => ({
  ...stockVehicle(kind),
  id,
  ...more,
});
const high = { kind: 'high', float: 7, armor: false } as const;
const run = (more: Partial<Run> = {}): Run => ({ ...newRun(), round: 9, ...more });

test('the clock rounds up and never goes below zero', () => {
  assert.deepEqual([180, 59.2, 9.99, 0, -1].map(clock), ['3:00', '1:00', '0:10', '0:00', '0:00']);
});

test('a vehicle has one state in one or two words', () => {
  const v = {
    ...own('crane'),
    state: 'attacking',
    target: 1,
    wait: 0,
    yieldUntil: 0,
    boostUntil: 0,
  } as const;
  const word = (status: string, more = {}) => liveState({ ...v, ...more }, status, 100).text;
  assert.equal(word('Attacking High-flyer'), 'Hoisting');
  assert.equal(word('Moving to High-flyer', { state: 'moving' }), 'Chasing');
  assert.equal(word('Replanning route', { state: 'stuck' }), 'Stuck');
  assert.equal(word('Yielding to traffic', { state: 'moving', yieldUntil: 200 }), 'Waiting');
  assert.equal(word('Clearing hay', { state: 'clearing' }), 'Clearing hay');
  assert.equal(word('Out of reach · 0–2 m', { state: 'idle' }), 'Can’t reach');
  assert.equal(word('Armor needs upgrades', { state: 'idle' }), 'Too weak');
});

test('the line about stranded balloons names them, one or many', () => {
  const fleet = [own('harvester')];
  assert.equal(strandedText([high, high], fleet), '2 high-flyers are out of reach');
  assert.equal(strandedText([high], fleet), '1 high-flyer is out of reach');
  const mixed = [high, { kind: 'carrier', float: 3, armor: false } as const];
  assert.equal(strandedText(mixed, fleet), '2 balloons are out of reach');
  const box = { kind: 'armored', float: 1, armor: true } as const;
  assert.equal(strandedText([box, box], fleet), 'Nothing can hurt 2 armored balloons');
});

test('the help says how many it helps', () => {
  assert.equal(
    rescueText({ ability: 'gust', helps: 2 }, [high, high]),
    'Gust brings all of them down for 10 s',
  );
  assert.equal(
    rescueText({ ability: 'gust', helps: 1 }, [high, high]),
    'Gust brings 1 of them down for 10 s',
  );
  assert.equal(rescueText({ ability: 'gust', helps: 1 }, [high]), 'Gust brings it down for 10 s');
});

test('with nothing ready it points at a vehicle that could have hit them, a parked one first', () => {
  assert.match(laterText([high], run())!, /^A (crane|blower) can hit them/);
  const parked = run({ fleet: [own('crane', 1, { placed: false })] });
  assert.match(laterText([high], parked)!, /^Your parked crane/);
});

test('a charge fills up over the cooldown, and one of two is enough', () => {
  const tier0 = run({ abilities: { gust: 0 } });
  assert.deepEqual(chargeOf('gust', tier0, [900], 0), {
    owned: true,
    ready: false,
    wait: 15,
    filled: 0.5,
    charges: [false],
  });
  const both = chargeOf('gust', run({ abilities: { gust: 2 } }), [900, 0], 10);
  assert.equal(both.ready, true);
  assert.equal(chargeOf('boost', tier0, [0], 10).owned, false);
});

test('coins come from four pops in one hit or from a carrier, and only once', () => {
  const pop = (tick: number, x: number, kind: PopEvent['kind'] = 'basic'): PopEvent => ({
    id: tick,
    x,
    y: 1,
    z: 0,
    color: '',
    kind,
    tick,
  });
  const four = [10, 12, 14, 16].map((t) => pop(t, 1));
  assert.equal(bigPops(four, 0)[0].cash, 4);
  assert.equal(bigPops(four, 16).length, 0);
  assert.equal(bigPops(four.slice(1), 0).length, 0);
  assert.equal(bigPops([pop(5, 0, 'carrier')], 0).length, 1);
  assert.equal(bigPops([...four.slice(2), pop(15, 30), pop(16, 30)], 0).length, 0);
});

test('the title lands where it hides the fewest balloons, and in the middle when all is free', () => {
  const free = { left: 0, top: 0, width: 1000, height: 600 };
  const size = { width: 400, height: 150 };
  const home = { x: 500, y: 300 };
  assert.deepEqual(freeSpot([], free, size, home), home);
  const pile = Array.from({ length: 20 }, (_, i) => ({ x: 480 + i, y: 300 }));
  const spot = freeSpot(pile, free, size, home);
  assert.ok(Math.abs(spot.x - 490) >= 200 || Math.abs(spot.y - 300) >= 75);
  assert.ok(spot.x >= 200 && spot.x <= 800 && spot.y >= 75 && spot.y <= 525);
});

test('after a defeat the fix is priced, true, and says what the player goes back with', () => {
  const before = run({ cash: 655, fleet: [own('harvester')] });
  const left = Array.from({ length: 22 }, () => ({ ...high, layer: 1 }));
  const shown = postmortem(left, before.fleet);
  const fix = comebackFor(before, advise(before), shown);
  assert.match(fix.title, /\$\d/);
  assert.match(fix.body, /You go back with \$655\.$/);
  const broke = run({ cash: 0, fleet: [own('harvester')] });
  assert.equal(comebackFor(broke, advise(broke), shown).title, 'Sell a vehicle or start over');
});
