import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arenaFor, canPlace, newRun, type OwnedVehicle, type Run } from '../src/sim/data';
import { advise, livesAtStake } from '../src/ui/logic/advice';
import { firepower } from '../src/ui/logic/firepower';
import { waveColumns } from '../src/ui/logic/reach';
import { forecast, stockVehicle } from '../src/ui/wave-forecast';
import {
  band,
  launchWords,
  mergeLanes,
  startLine,
  waveFacts,
  waveIntro,
  whyNot,
  withThisLine,
} from '../src/ui/screens/deploy/words';

const vehicle = (kind: OwnedVehicle['kind'], id: number, extra: Partial<OwnedVehicle> = {}) => ({
  ...stockVehicle(kind),
  id,
  ...extra,
});
const runWith = (patch: Partial<Run>): Run => ({ ...newRun('easy', 'barn'), ...patch });
function words(run: Run) {
  const deployed = run.fleet.filter((v) => v.placed),
    parked = run.fleet.filter((v) => !v.placed),
    briefing = forecast(run),
    tooWeak = deployed.length > 0 && firepower(run, deployed).level === 'light';
  return {
    start: startLine({ briefing, deployed, parked, tooWeak, advice: advise(run) }),
    launch: launchWords({ briefing, deployed, parked, lives: livesAtStake(run, deployed) }),
  };
}
const ground = [vehicle('sprayer', 1, { x: 24, z: 9 }), vehicle('excavator', 2, { x: 32, z: 14 })];

test('Start wave and the launch check name a gap by its balloons and its price in lives', () => {
  const run = runWith({ round: 9, fleet: ground });
  const { start, launch } = words(run);
  assert.equal(start, '22 can’t be hit');
  assert.equal(launch.title, 'Nothing reaches 22 high-flyers');
  assert.match(launch.body, /^They cost you 44 lives/);
});

test('without a problem Start wave counts, and without a vehicle it asks for one', () => {
  assert.equal(words(runWith({ fleet: [] })).start, 'Place a vehicle first');
  const run = runWith({ fleet: [vehicle('harvester', 1, { x: 20, z: 14 })] });
  assert.equal(words(run).start, `${forecast(run).total} balloons, 1 vehicle`);
});

test('a parked vehicle and a weak fleet have words of their own', () => {
  const parked = runWith({
    fleet: [vehicle('harvester', 1, { x: 20, z: 14 }), vehicle('sprayer', 2, { placed: false })],
  });
  assert.equal(words(parked).start, 'Sprayer still parked');
  assert.equal(words(parked).launch.title, 'Your sprayer is still parked');
  const weak = runWith({
    arena: 'yard',
    mode: 'medium',
    round: 14,
    fleet: [vehicle('excavator', 1, { x: 30, z: 24 }), vehicle('blower', 2, { x: 42, z: 16 })],
  });
  assert.equal(words(weak).start, 'Firepower too weak');
  assert.equal(words(weak).launch.title, 'Time will run out');
});

test('the vehicle in hand counts as deployed', () => {
  const run = runWith({ round: 9, fleet: ground });
  const crane = vehicle('crane', 3),
    dozer = vehicle('bulldozer', 3);
  assert.equal(
    withThisLine('crane', waveColumns(run, [...ground, crane])),
    'With this crane you reach all of them.',
  );
  assert.equal(
    withThisLine('bulldozer', waveColumns(run, [...ground, dozer])),
    'With this dozer, 22 still can’t be hit.',
  );
});

test('a spot that does not fit says why, and only then', () => {
  const arena = arenaFor('barn', 1);
  const crane = vehicle('crane', 9);
  for (let x = 0; x < arena.width; x++)
    for (let z = 0; z < arena.depth; z++)
      assert.equal(
        whyNot(arena, ground, crane, x, z) === null,
        canPlace(arena, ground, crane, x, z),
        `${x}, ${z}`,
      );
  assert.equal(whyNot(arena, ground, crane, 0, 14), 'Too close to the edge');
  assert.equal(whyNot(arena, ground, crane, 33, 29), 'Hay in the way');
  assert.equal(whyNot(arena, ground, crane, 24, 9), 'Too close to your sprayer');
});

test('lanes share a capsule only where the fleet treats them alike', () => {
  const run = runWith({ arena: 'yard', mode: 'medium', round: 35, fleet: [] });
  for (const fleet of [
    [],
    [vehicle('sprayer', 1)],
    [vehicle('harvester', 1)],
    [vehicle('crane', 1)],
  ]) {
    const columns = waveColumns(run, fleet);
    mergeLanes(columns).forEach((c, i) => {
      const before = columns[i].lanes,
        total = (lanes: typeof before) => lanes.reduce((n, l) => n + l.count, 0);
      assert.equal(total(c.lanes), total(before));
      assert.deepEqual(
        new Set(c.lanes.flatMap((l) => l.segments.map((s) => s.verdict))),
        new Set(before.flatMap((l) => l.segments.map((s) => s.verdict))),
      );
    });
  }
});

test('details say who reaches how far, and who would', () => {
  const run = runWith({
    round: 9,
    fleet: [...ground, vehicle('harvester', 3), vehicle('crane', 4, { placed: false })],
  });
  const facts = waveFacts(run, waveColumns(run), forecast(run).layers);
  assert.deepEqual(
    facts.map((f) => f.title),
    ['33 layered balloons, 0.6 to 2.8 m high', '22 high-flyers, 6 to 8.4 m high'],
  );
  assert.deepEqual(facts[0].notes, ['Your harvester only reaches the lower ones, up to 1.5 m.']);
  assert.equal(facts[1].notes[0], 'No tool on the floor reaches them.');
  assert.equal(facts[1].notes[1], 'Your crane does, but it isn’t deployed yet.');
  assert.match(facts[1].notes[2], /blower/);
  assert.equal(
    waveIntro(run),
    '55 balloons through both gates in 3 minutes. Popping every layer takes 121 pops.',
  );
  assert.equal(band(vehicle('crane', 1)), 'Hits 3 to 12 m');
});
