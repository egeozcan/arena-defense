import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newRun,
  type ArenaKind,
  type Mode,
  type OwnedVehicle,
  type PathName,
  type Run,
  type VehicleKind,
} from '../src/sim/data';
import { canTargetBalloon } from '../src/sim/capabilities';
import { initPhysics, Simulation } from '../src/sim/engine';
import { firepower } from '../src/ui/logic/firepower';
import { stockVehicle } from '../src/ui/wave-forecast';

await initPhysics();

const KINDS: VehicleKind[] = [
  'harvester',
  'sprayer',
  'excavator',
  'crane',
  'baler',
  'blower',
  'bulldozer',
  'mixer',
];
const RANK = { light: 0, fair: 1, strong: 2 };
const vehicle = (
  kind: VehicleKind,
  id: number,
  upgrades: Partial<Record<PathName, number>> = {},
): OwnedVehicle => {
  const v = stockVehicle(kind);
  return { ...v, id, upgrades: { ...v.upgrades, ...upgrades } };
};
const at = (mode: Mode, arena: ArenaKind, round: number): Run => ({
  ...newRun(mode, arena),
  round,
});

test('an empty fleet, or one that hits nothing in the wave, is light', () => {
  assert.deepEqual(firepower(at('easy', 'barn', 1), []), { level: 'light', share: 0 });
  // A crane cannot hit below 3 m, where all of round 2 flies.
  assert.deepEqual(firepower(at('easy', 'barn', 2), [vehicle('crane', 1)]), {
    level: 'light',
    share: 0,
  });
});

test('more of the same vehicle never lowers the share, and enough of them are strong', () => {
  const run = at('medium', 'yard', 18);
  for (const kind of KINDS) {
    let last = 0;
    for (let n = 1; n <= 12; n++) {
      const { share } = firepower(
        run,
        Array.from({ length: n }, (_, i) => vehicle(kind, i)),
      );
      assert.ok(share >= last, `${n} × ${kind}: ${share} after ${last}`);
      last = share;
    }
  }
  const crew = (n: number) => Array.from({ length: n }, (_, i) => vehicle('sprayer', i));
  assert.equal(firepower(run, crew(1)).level, 'light');
  assert.equal(firepower(run, crew(12)).level, 'strong');
});

test('power upgrades raise the share and in the end the level', () => {
  const run = at('hard', 'barn', 30);
  for (const kind of KINDS)
    for (const path of ['attack', 'speed'] as const) {
      let last = 0;
      for (let tier = 0; tier <= 5; tier++) {
        const { share } = firepower(run, [vehicle(kind, 1, { [path]: tier })]);
        // Attack 3 also opens armor to some tools, which adds work as well as damage.
        const opens = path === 'attack' && tier === 3;
        assert.ok(opens || share >= last, `${kind} ${path} ${tier}: ${share} after ${last}`);
        last = share;
      }
    }
  const levels = [{}, { attack: 2, unique: 2 }, { attack: 2, unique: 5 }].map(
    (upgrades) =>
      firepower(
        run,
        (['sprayer', 'excavator', 'mixer', 'crane', 'sprayer', 'excavator'] as const).map((k, i) =>
          vehicle(k, i, upgrades),
        ),
      ).level,
  );
  assert.equal(levels[0], 'light');
  assert.equal(levels[2], 'strong');
  assert.ok(RANK[levels[1]] <= RANK[levels[2]]);
});

test('balloons out of reach do not count', () => {
  // Round 8 sends high-flyers far above every sprayer.
  const fleet = [vehicle('sprayer', 1), vehicle('sprayer', 2)];
  const low = firepower(at('easy', 'barn', 8), fleet);
  assert.equal(low.level, 'strong', 'the high-flyers are for the reach chart to report');
  // With a crane they become work, so a third vehicle adds little.
  const both = firepower(at('easy', 'barn', 8), [...fleet, vehicle('crane', 3)]);
  assert.ok(both.share < low.share * 1.5, `${low.share} to ${both.share}`);
  // Armor that bounces off is out of reach too.
  const soft = firepower(at('easy', 'barn', 6), [vehicle('harvester', 1)]);
  const hard = firepower(at('easy', 'barn', 6), [vehicle('bulldozer', 1)]);
  assert.ok(soft.share > hard.share);
});

test('a later round asks more of the same fleet', () => {
  const fleet = KINDS.map((kind, i) => vehicle(kind, i, { attack: 2, unique: 2 }));
  const shares = [10, 20, 40, 60].map((round) => firepower(at('hard', 'yard', round), fleet).share);
  assert.deepEqual(
    shares,
    [...shares].sort((a, b) => b - a),
  );
});

test('round 60 on Hard is quick enough for every render', () => {
  const run = at('hard', 'yard', 60);
  const fleet = Array.from({ length: 12 }, (_, i) =>
    vehicle(KINDS[i % 8], i, i % 2 ? { attack: 1, unique: i % 6 } : {}),
  );
  const times = Array.from({ length: 21 }, () => {
    const start = performance.now();
    firepower(run, fleet);
    return performance.now() - start;
  }).sort((a, b) => a - b);
  // It takes about 2 ms. The fastest run tells that apart from a busy test machine.
  assert.ok(times[0] < 15, `${times[0].toFixed(1)} ms`);
});

/** Reachable balloons left when the clock runs out, or 0 as soon as they are all gone. */
function leftBehind(run: Run) {
  const sim = new Simulation(run);
  try {
    const reachable = () =>
      sim.balloons.filter((b) => sim.vehicles.some((v) => canTargetBalloon(v, b.float, b.armor)));
    while (!sim.summary && !(sim.canFinishEarly && !reachable().length)) sim.step();
    return reachable().length;
  } finally {
    sim.dispose();
  }
}

const spots = [
  [12, 16],
  [22, 16],
  [30, 16],
  [22, 22],
];
const pinned: [
  'strong' | 'light',
  Mode,
  ArenaKind,
  number,
  [VehicleKind, Partial<Record<PathName, number>>?][],
][] = [
  ['strong', 'easy', 'barn', 5, [['sprayer'], ['baler']]],
  [
    'strong',
    'medium',
    'barn',
    10,
    [
      ['sprayer', { attack: 2, unique: 3 }],
      ['excavator', { attack: 3, unique: 2 }],
      ['crane', { attack: 2, unique: 2 }],
      ['mixer', { attack: 2, unique: 2 }],
    ],
  ],
  ['light', 'hard', 'barn', 12, [['excavator']]],
];
for (const [level, mode, arena, round, fleet] of pinned)
  test(`${level} holds in the simulation: ${mode} ${arena} round ${round}, ${fleet.map(([k]) => k).join(', ')}`, () => {
    const run = at(mode, arena, round);
    run.fleet = fleet.map(([kind, upgrades], i) => ({
      ...vehicle(kind, i + 1, upgrades),
      x: spots[i][0],
      z: spots[i][1],
    }));
    assert.equal(firepower(run, run.fleet).level, level);
    const left = leftBehind(run);
    if (level === 'strong') assert.equal(left, 0);
    else assert.ok(left > 20, `${left} left`);
  });
