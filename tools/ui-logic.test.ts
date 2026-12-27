import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newRun,
  price,
  upgradePrice,
  VEHICLES,
  type OwnedVehicle,
  type Run,
  type VehicleKind,
} from '../src/sim/data';
import { forecast, stockVehicle } from '../src/ui/wave-forecast';
import { ahead } from '../src/ui/logic/ahead';
import { advise, closingKinds, livesAtStake, upgradeFixes } from '../src/ui/logic/advice';
import {
  fleetReach,
  openGaps,
  reachAxis,
  reachColumns,
  segmentsFor,
  waveColumns,
} from '../src/ui/logic/reach';
import { popsFor, trackWave } from '../src/ui/logic/wave-progress';
import { rescueFor } from '../src/ui/logic/rescue';
import { firepower } from '../src/ui/logic/firepower';
import { postmortem } from '../src/ui/logic/postmortem';
import { countRound, emptyStats, bestVehicle } from '../src/ui/logic/run-stats';
import { DEFAULT_SETTINGS, parseSettings } from '../src/ui/logic/settings';
import { nextFocus } from '../src/ui/kit/focus';
import { hotkeyOwner } from '../src/ui/kit/hotkeys';

const vehicle = (kind: OwnedVehicle['kind'], id: number, extra: Partial<OwnedVehicle> = {}) => ({
  ...stockVehicle(kind),
  id,
  ...extra,
});
const runWith = (patch: Partial<Run>): Run => ({
  ...newRun('easy', 'barn'),
  seed: 73429,
  ...patch,
});

test('segments split a flight band where the fleet stops reaching', () => {
  const harvester = vehicle('harvester', 1);
  const segments = segmentsFor([harvester], 0.6, 2.8, false);
  assert.deepEqual(
    segments.map((s) => s.verdict),
    ['ok', 'out'],
  );
  assert.equal(segments[0].max, segments[1].min);
  assert.deepEqual(segmentsFor([], 1, 2, false), [{ min: 1, max: 2, verdict: 'out' }]);
  assert.deepEqual(segmentsFor([harvester], 0.7, 0.7, true), [
    { min: 0.7, max: 0.7, verdict: 'armor' },
  ]);
});

test('the reach chart agrees with the forecast on every kind of gap', () => {
  const fleets: OwnedVehicle['kind'][][] = [
    [],
    ['harvester'],
    ['crane'],
    ['harvester', 'crane'],
    ['excavator', 'blower'],
  ];
  const waves = [
    ['barn', 'easy', 9],
    ['yard', 'medium', 35],
    ['yard', 'hard', 55],
  ] as const;
  for (const kinds of fleets)
    for (const [arena, mode, round] of waves) {
      const fleet = kinds.map((k, i) => vehicle(k, i + 1));
      const run = runWith({ arena, mode, round, fleet });
      const { threats, gaps } = forecast(run);
      const columns = reachColumns(threats, fleet);
      assert.ok(columns.length <= 5, 'one column per balloon kind');
      for (const t of threats) {
        const lane = columns.flatMap((c) => c.lanes).find((l) => l.key === t.key)!;
        assert.equal(lane.count, t.count);
        assert.equal(
          lane.segments.every((s) => s.verdict === 'ok'),
          t.coverage === 'covered',
          `${t.key} with ${kinds}`,
        );
      }
      assert.equal(
        columns.some((c) => c.verdict !== 'ok'),
        gaps.length > 0,
      );
    }
});

test('carrier cargo keeps its own lane, so covering only the carrier is not a green column', () => {
  const run = runWith({ round: 14, fleet: [vehicle('crane', 1)] });
  const carrier = waveColumns(run).find((c) => c.kind === 'carrier');
  assert.ok(carrier, 'round 14 brings carriers');
  const cargo = carrier.lanes.find((l) => l.cargo)!;
  assert.equal(cargo.count, carrier.count * 3);
  assert.equal(carrier.verdict, 'out');
});

test('the height axis is monotonic and gives low heights the most room', () => {
  const axis = reachAxis([{ max: 11.8 }], [3, 12]);
  const steps = Array.from({ length: 40 }, (_, i) => axis.at((axis.top * i) / 39));
  assert.ok(steps.every((v, i) => !i || v > steps[i - 1]));
  assert.equal(axis.at(axis.top), 1);
  assert.ok(axis.at(3) > axis.at(6) - axis.at(3));
  assert.deepEqual(reachAxis([{ max: 2.8 }]).ticks, [0, 3]);
});

test('advice deploys an owned counter before it spends anything', () => {
  const run = runWith({
    round: 9,
    cash: 5000,
    fleet: [vehicle('harvester', 1), vehicle('sprayer', 2), vehicle('crane', 3, { placed: false })],
  });
  const advice = advise(run);
  assert.equal(advice.kind, 'deploy');
  assert.equal(advice.kind === 'deploy' && advice.vehicleId, 3);
  assert.ok(advice.fix);
});

test('a recommended purchase is affordable', () => {
  for (const round of [1, 5, 9, 14, 19])
    for (const cash of [400, 1200, 5000]) {
      const run = runWith({ round, cash, fleet: [vehicle('harvester', 1)] });
      const advice = advise(run);
      if (!forecast(run).gaps.length) {
        assert.equal(advice.kind, 'ready');
        continue;
      }
      if (!advice.fix) {
        assert.equal(advice.kind, 'save');
        continue;
      }
      assert.ok(advice.kind === 'buy' || advice.kind === 'upgrade');
      assert.ok('cost' in advice && advice.cost <= cash, `round ${round} with $${cash}`);
    }
});

test('an upgrade that needs three tiers is priced as three tiers', () => {
  const crane = vehicle('crane', 1);
  const run = runWith({
    arena: 'yard',
    mode: 'medium',
    round: 35,
    cash: 655,
    fleet: [crane, vehicle('excavator', 2), vehicle('harvester', 3)],
  });
  const fix = upgradeFixes(run, forecast(run).threats, run.fleet).find(
    (f) => f.vehicle.kind === 'crane' && f.path === 'attack',
  )!;
  assert.equal(fix.tier, 3);
  assert.equal(
    fix.total,
    [1, 2, 3].reduce((sum, tier) => sum + upgradePrice(run, crane, 'attack', tier), 0),
  );
  const advice = advise({ ...run, cash: 0 });
  assert.equal(advice.fix, false, 'nothing affordable closes the gap, so nothing is gold');
  assert.equal(advice.kind, 'save');
});

test('an empty floor asks for a vehicle that reaches the first wave', () => {
  const run = runWith({ round: 1, cash: 650, fleet: [] });
  const advice = advise(run);
  assert.equal(advice.kind, 'buy');
  if (advice.kind !== 'buy') return;
  assert.equal(advice.cost, price(run, VEHICLES[advice.vehicle].cost));
  assert.ok(closingKinds(run).includes(advice.vehicle));
});

test('wave progress counts nested pops and never runs backwards', () => {
  assert.equal(popsFor({ kind: 'layered', layer: 3 }), 7);
  assert.equal(popsFor({ kind: 'carrier', layer: 1 }), 4);
  const layered = { kind: 'layered' as const, layer: 2 },
    basic = { kind: 'basic' as const, layer: 1 };
  const track = trackWave([layered, basic, basic]);
  assert.deepEqual(track([], 3), {
    done: 0,
    field: 0,
    coming: 1,
    toGo: 5,
    left: 3,
    kinds: [
      { kind: 'basic', count: 2 },
      { kind: 'layered', count: 1 },
    ],
  });
  const mid = track([{ kind: 'layered', layer: 1 }], 1);
  assert.equal(mid.toGo, 2);
  assert.equal(mid.left, 2);
  assert.ok(Math.abs(mid.done + mid.field + mid.coming - 1) < 1e-9);
  const regrown = track([layered], 1);
  assert.equal(regrown.done, mid.done);
  assert.equal(track([], 0).done, 1);
});

test('the post-mortem names the biggest group and why it was left', () => {
  const high = { kind: 'high' as const, float: 7, armor: false, layer: 1 },
    basic = { kind: 'basic' as const, float: 1, armor: false, layer: 1 };
  const fleet = [vehicle('harvester', 1)];
  const [result, rest] = postmortem([basic, high, high, high], fleet);
  assert.equal(result.cause, 'reach');
  assert.equal(result.count, 3);
  assert.equal(result.lives, 6);
  assert.deepEqual([rest.kind, rest.lives, rest.cause], ['basic', 1, 'time']);
  assert.ok(result.counters.includes('crane') && !result.counters.includes('harvester'));
  assert.equal(postmortem([{ ...basic, armor: true }], fleet)[0].cause, 'armor');
  assert.deepEqual(postmortem([], fleet), []);
});

test('run totals count each round once and restart with a new run', () => {
  const run = runWith({ round: 1 });
  const summary = { pops: 30, rushes: 2, bestStreak: 12 };
  const live = [{ ...vehicle('harvester', 1), pops: 30 }];
  const once = countRound(emptyStats(run), run, summary, live);
  assert.equal(countRound(once, run, summary, live).pops, 30);
  const twice = countRound(once, { ...run, round: 2 }, { ...summary, bestStreak: 8 }, live);
  assert.equal(twice.pops, 60);
  assert.equal(twice.bestStreak, 12);
  assert.deepEqual(bestVehicle(twice), { id: 1, kind: 'harvester', pops: 60 });
  assert.equal(countRound(twice, { ...run, seed: 1 }, summary, live).pops, 30);
});

test('unreadable settings fall back to the defaults', () => {
  assert.deepEqual(parseSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(parseSettings('{'), DEFAULT_SETTINGS);
  const read = parseSettings('{"volume":7,"text":130,"motion":"reduced","shake":false}');
  assert.deepEqual(read, { ...DEFAULT_SETTINGS, text: 130, motion: 'reduced', shake: false });
  const levels = parseSettings('{"volume":0,"music":0.25,"effects":"loud"}');
  assert.deepEqual(levels, { ...DEFAULT_SETTINGS, volume: 0, music: 0.25 });
  assert.equal(parseSettings('{"music":-1}').music, 0.6);
  assert.equal(parseSettings('{"music":null,"effects":1}').effects, 1);
});

test('Tab wraps inside a dialog in both directions', () => {
  const stops = ['resume', 'settings', 'quit'];
  assert.equal(nextFocus(stops, 'quit', false), 'resume');
  assert.equal(nextFocus(stops, 'resume', true), 'quit');
  assert.equal(nextFocus(stops, 'resume', false), 'settings');
  assert.equal(nextFocus(stops, 'something behind the dialog', false), 'resume');
  assert.equal(nextFocus([], null, false), null);
});

test('a shown key presses the front-most enabled button that carries it', () => {
  const button = (hotkey: string, disabled = false) => ({
    dataset: { hotkey },
    disabled,
    getAttribute: () => null,
  });
  const behind = button('enter'),
    front = button('enter'),
    off = button('g', true);
  const page = (dialog: object | null) =>
    ({
      querySelectorAll: (q: string) =>
        q.startsWith('[role') ? (dialog ? [dialog] : []) : [behind, off],
    }) as unknown as Document;
  assert.equal(hotkeyOwner('Enter', page(null)), behind);
  assert.equal(hotkeyOwner('g', page(null)), null);
  assert.equal(hotkeyOwner('Enter', page({ querySelectorAll: () => [front] })), front);
  assert.equal(hotkeyOwner('Enter', page({ querySelectorAll: () => [] })), null);
});

test('lives at stake count the balloons that nothing deployed can hit', () => {
  const at = (kinds: VehicleKind[]) =>
    livesAtStake(
      { ...newRun('easy', 'barn'), round: 9, seed: 73429 },
      kinds.map((kind, id) => ({ ...stockVehicle(kind), id })),
    );
  assert.equal(at(['harvester', 'sprayer', 'excavator']), 44, '22 high-flyers at 2 lives each');
  assert.equal(at(['harvester', 'crane']), 0);
  assert.equal(
    at([]),
    forecast({ ...newRun('easy', 'barn'), round: 9, seed: 73429 }, []).livesAtRisk,
  );
});

test('a fleet that reaches everything but is too weak is told so', () => {
  const fleet = [vehicle('excavator', 1), vehicle('blower', 2)];
  const weak = runWith({ round: 14, mode: 'medium', cash: 5000, fleet });
  const { gaps } = forecast(weak, weak.fleet);
  assert.equal(gaps.length, 0);
  assert.equal(firepower(weak, weak.fleet).level, 'light');
  const advice = advise(weak);
  assert.match(advice.title, /too much for the time/);
  assert.ok(advice.kind === 'buy' || advice.kind === 'upgrade');
  assert.equal(advise({ ...weak, cash: 0 }).kind, 'save');
});

test('a gap nobody can afford to close does not hide a fleet that is too weak', () => {
  const run = runWith({ round: 35, mode: 'medium', arena: 'yard', cash: 655 });
  run.fleet = [vehicle('sprayer', 1), vehicle('excavator', 2), vehicle('bulldozer', 3)];
  const { gaps } = forecast(run, run.fleet);
  assert.ok(gaps.length);
  const advice = advise({ ...run, cash: 480 });
  assert.match(advice.title, /too weak/);
  assert.ok(advice.fix);
});

test('stranded high-flyers: gust when it brings them into reach, else the pitchfork', () => {
  const high = { kind: 'high', float: 7, armor: false };
  const digger = [vehicle('excavator', 1)];
  assert.equal(rescueFor([high], digger, () => true)?.ability, 'gust');
  assert.equal(rescueFor([high], [vehicle('harvester', 1)], () => true)?.ability, 'pitchfork');
  assert.equal(rescueFor([high], digger, (k) => k === 'pitchfork')?.ability, 'pitchfork');
  assert.equal(
    rescueFor([high], digger, () => false),
    null,
  );
  assert.equal(
    rescueFor([], digger, () => true),
    null,
  );
});

test('the reach of a fleet merges where vehicles overlap and leaves the holes', () => {
  assert.equal(fleetReach([]).length, 0);
  assert.equal(fleetReach([vehicle('harvester', 1), vehicle('excavator', 2)]).length, 1);
  assert.equal(fleetReach([vehicle('harvester', 1), vehicle('crane', 2)]).length, 2);
});

test('the advice for a weak fleet says how strong the fleet will be afterwards', () => {
  const run = runWith({ round: 35, mode: 'medium', arena: 'yard', cash: 480 });
  run.fleet = [vehicle('sprayer', 1), vehicle('excavator', 2), vehicle('bulldozer', 3)];
  const advice = advise(run);
  assert.ok(advice.kind === 'buy');
  const after = firepower(run, [...run.fleet, vehicle(advice.vehicle, 9)]).level;
  assert.deepEqual(advice.power, { from: 'light', to: after });
  assert.match(advice.body, after === 'light' ? /stays too weak/ : /^With .*:$/);
  const highGap = forecast(run, run.fleet)
    .gaps.filter((g) => g.kind === 'high')
    .reduce((sum, g) => sum + g.count, 0);
  assert.ok(highGap > 0);
  assert.equal(advice.also, `${highGap} high-flyers fly out of reach.`);
  // With money for everything it prefers a step that is enough over the biggest one.
  const rich = advise(
    runWith({
      round: 14,
      mode: 'medium',
      cash: 9000,
      fleet: [vehicle('excavator', 1), vehicle('blower', 2)],
    }),
  );
  assert.ok(rich.power);
});

test('new balloon kinds come before the ground, and no closed path is recommended', () => {
  const at = (upgrades: Partial<OwnedVehicle['upgrades']>) => {
    const v = vehicle('harvester', 1);
    return ahead(
      runWith({ round: 9, fleet: [{ ...v, upgrades: { ...v.upgrades, ...upgrades } }] }),
    );
  };
  const news = at({});
  assert.deepEqual(news[0].news, { type: 'kind', kind: 'carrier', count: 8 });
  assert.equal(news[1].title, 'Rough ground');
  assert.match(news[1].body, /Traction tier 3 on your harvester/);
  assert.doesNotMatch(at({ attack: 2, unique: 3 })[1].body, /Traction/);
  assert.ok(news.every((n) => n.round > 9 && n.round <= 12));
});

test('a real gap between reach and balloons is always wide enough to see', () => {
  const axis = reachAxis([{ max: 8.4 }]);
  const wide = openGaps(axis, [[0, 5.4]], [[6, 8.4]], 0.15);
  assert.ok(wide.at(6) - wide.at(5.4) >= 0.15 - 1e-9);
  assert.equal(wide.at(0), 0);
  assert.ok(Math.abs(wide.at(axis.top) - 1) < 1e-9);
  for (let m = 0; m < axis.top; m += 0.25) assert.ok(wide.at(m + 0.25) > wide.at(m));
  assert.equal(openGaps(axis, [[0, 6]], [[6, 8.4]], 0.15).at(3), axis.at(3), 'touching is no gap');
});
