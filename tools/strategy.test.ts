import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES,
  VEHICLES,
  arenaFor,
  balloonHeightRange,
  newRun,
  upgradePrice,
  vehiclePrice,
  waveFor,
  type Mode,
  type OwnedVehicle,
  type Run,
  type VehicleKind,
} from '../src/sim/data';
import {
  armorDamageFactor,
  canTargetBalloon,
  targetHeightRange,
  terrainSpeedFactor,
  toolIntervalTicks,
  vehicleStats,
  vehicleTool,
} from '../src/sim/capabilities';
import {
  abilityCooldownTicks,
  abilityCost,
  sellRefund,
  sellVehicle,
  vehicleAbilityCooldownTicks,
} from '../src/sim/economy';
import { hayHandling } from '../src/sim/hay';
import { driverAreaTargets } from '../src/sim/vehicle-pilot';
import { initPhysics, Simulation } from '../src/sim/engine';
import {
  CONTRACT_IDS,
  DIRECTIVE_ROUNDS,
  MUTUAL_EXCLUSIONS,
  compactOverCap,
  contractCap,
  contractOffers,
  crosswindStrength,
  directiveChoices,
  directivesValid,
  freshSeed,
  gustLowerAmount,
  isBenchmarkRound,
  isContractRound,
  leanCap,
  pendingDirective,
  pitchforkRadius,
  popCashFactor,
  popRushConfig,
  regenIntervalTicks,
  roundPlan,
  roundPlanFor,
  speedClearDeadline,
  supplyGrantCash,
  unwantedParked,
  type DirectiveId,
} from '../src/sim/strategy';
import { parseSavedRun } from '../src/ui/save';
import { forecast, stockVehicle } from '../src/ui/wave-forecast';
import { fleetReach, waveColumns } from '../src/ui/logic/reach';
import { launchWords, startLine } from '../src/ui/screens/deploy/words';
import { firepower } from '../src/ui/logic/firepower';
import { advise } from '../src/ui/logic/advice';
import { strategyAhead } from '../src/ui/logic/ahead';

await initPhysics();

function makeVehicle(
  kind: VehicleKind,
  id: number,
  extra: Partial<OwnedVehicle> = {},
): OwnedVehicle {
  return {
    ...stockVehicle(kind),
    id,
    spent: VEHICLES[kind].cost,
    x: 8 + (id % 4) * 3,
    z: 5 + Math.floor(id / 4) * 3,
    ...extra,
  };
}

test('freshSeed produces distinct positive seeds and runs diverge across fresh seeds while staying deterministic', () => {
  const s1 = freshSeed(73429);
  const s2 = freshSeed(s1);
  assert.ok(s1 >= 10000 && s1 !== 73429);
  assert.ok(s2 >= 10000 && s2 !== s1);

  const planA1 = Array.from({ length: 20 }, (_, i) => roundPlanFor('hard', i + 11, s1));
  const planA2 = Array.from({ length: 20 }, (_, i) => roundPlanFor('hard', i + 11, s1));
  const planB = Array.from({ length: 20 }, (_, i) => roundPlanFor('hard', i + 11, s2));
  assert.deepEqual(planA1, planA2, 'same seed is 100% deterministic');
  assert.notDeepEqual(planA1, planB, 'different seeds diverge in round plans');
});

test('benchmark rounds are always standard and condition-free; consecutive themed rounds vary without immediate repeats', () => {
  const benchmarks = [1, 2, 3, 6, 8, 10, 20, 30, 40, 50, 60];
  for (const mode of ['easy', 'medium', 'hard'] as Mode[]) {
    for (const seed of [73429, 123456, 987654]) {
      for (const round of benchmarks) {
        assert.equal(isBenchmarkRound(round), true);
        const plan = roundPlanFor(mode, round, seed);
        assert.equal(plan.archetype, 'standard', `${mode} R${round} seed=${seed}`);
        assert.deepEqual(plan.conditions, [], `${mode} R${round} seed=${seed} has no conditions`);
      }
    }
  }
  // Check themed rotation R11..R59 on Hard has all 6 themed archetypes and no adjacent repeats across block seams
  const seen = new Set<string>();
  let prev = '';
  for (let r = 11; r <= 59; r++) {
    if (r % 10 === 0) {
      prev = '';
      continue;
    }
    const arch = roundPlanFor('hard', r, 73429).archetype;
    seen.add(arch);
    assert.notEqual(arch, prev, `consecutive repeat at R${r}`);
    prev = arch;
  }
  assert.equal(seen.size, 6, 'all 6 themed archetypes appear');
});

test('archetype mechanical twists and Easy modifier unlock gating hold', () => {
  // Easy R11-R19 never leaks fleeing/regen/armor modifiers before mode unlock rounds
  for (const seed of [73429, 44444, 88888, 123456]) {
    for (let r = 1; r <= 20; r++) {
      const wave = waveFor(r, seed, 'easy');
      if (r < MODES.easy.flee.start) assert.ok(wave.every((s) => !s.fleeing), `Easy R${r} flee`);
      if (r < MODES.easy.regen.start) assert.ok(wave.every((s) => !s.regen), `Easy R${r} regen`);
      if (r < MODES.easy.armor.start) assert.ok(wave.every((s) => !s.armor), `Easy R${r} armor`);
    }
  }
  // Find a flank round and confirm ~85% enter via flankGate
  let flankChecked = false;
  let siegeChecked = false;
  for (let seed = 1000; seed < 1200 && (!flankChecked || !siegeChecked); seed++) {
    const plan = roundPlanFor('medium', 12, seed);
    if (plan.archetype === 'flank' && !plan.conditions.includes('ambush') && !flankChecked) {
      const wave = waveFor(12, seed, 'medium');
      const mainCount = wave.filter((s) => s.gate === plan.flankGate).length;
      assert.ok(mainCount / wave.length > 0.8, `flank main gate share ${mainCount}/${wave.length}`);
      flankChecked = true;
    }
    if (plan.archetype === 'siege' && !siegeChecked) {
      const wave = waveFor(12, seed, 'medium');
      const carriers = wave.filter((s) => s.kind === 'carrier');
      const earlyCarriers = wave.slice(0, Math.floor(wave.length / 2)).filter((s) => s.kind === 'carrier');
      assert.ok(carriers.length >= 4 && earlyCarriers.length >= Math.floor(carriers.length * 0.5));
      siegeChecked = true;
    }
  }
  assert.ok(flankChecked && siegeChecked);
});

test('difficulty condition cadence, incompatibility rules, and terrain preservation hold', () => {
  // 3-arg arenaFor and Easy 4-arg arenaFor are identical
  for (const arena of ['barn', 'yard'] as const) {
    for (let r = 1; r <= 20; r++) {
      assert.deepEqual(arenaFor(arena, r, 73429, 'easy'), arenaFor(arena, r, 73429));
    }
  }
  // Easy never gets updraft, regrowth, slick, hayfield, or duals
  for (const seed of [73429, 20001, 55555]) {
    for (let r = 1; r <= 20; r++) {
      const plan = roundPlanFor('easy', r, seed);
      assert.ok(plan.conditions.length <= 1);
      for (const c of plan.conditions) {
        assert.ok(c === 'crosswind' || c === 'ambush', `unexpected Easy condition ${c}`);
      }
    }
  }
  // Medium never gets >1 condition; Hard R25-59 gets dual compatible conditions; incompatible pairs banned
  let hardDuals = 0;
  for (let r = 1; r <= 60; r++) {
    const mp = roundPlanFor('medium', r, 73429);
    assert.ok(mp.conditions.length <= 1);
    const hp = roundPlanFor('hard', r, 73429);
    assert.ok(hp.conditions.length <= 2);
    if (hp.conditions.length === 2) {
      assert.ok(r >= 25 && !isBenchmarkRound(r));
      hardDuals++;
    }
    for (const p of [mp, hp]) {
      if (p.archetype === 'flank') assert.ok(!p.conditions.includes('ambush'));
      if (p.archetype === 'cascade') assert.ok(!p.conditions.includes('regrowth'));
      if (p.archetype === 'skyraid') {
        assert.ok(!p.conditions.includes('updraft'));
        assert.ok(!p.conditions.includes('regrowth'));
        assert.ok(!p.conditions.includes('ambush'));
        assert.ok(!p.conditions.includes('hayfield'));
        assert.ok(!p.conditions.includes('slick'));
      }
      if (p.archetype === 'convoy') assert.ok(!p.conditions.includes('regrowth'));
      if (p.archetype === 'siege') {
        assert.ok(!p.conditions.includes('hayfield'));
        assert.ok(!p.conditions.includes('regrowth'));
      }
      assert.ok(!(p.conditions.includes('slick') && p.conditions.includes('hayfield')));
    }
  }
  assert.ok(hardDuals >= 3, `expected Hard R25-59 dual conditions, saw ${hardDuals}`);
});

test('crosswind is cyclic, fades near downwind walls, and does not pin balloons', () => {
  assert.equal(crosswindStrength('hard', ['crosswind'], 0), 0);
  assert.equal(crosswindStrength('hard', ['crosswind'], 179), 0);
  assert.ok(crosswindStrength('hard', ['crosswind'], 240) > 0.8);
  assert.equal(crosswindStrength('hard', ['crosswind'], 540), 0, 'lull phase');
  assert.ok(crosswindStrength('hard', ['crosswind'], 840) > 0.8, 'second gust cycle');

  // Find a crosswind round and run sim for 10 seconds; all balloons stay cleanly inside bounds
  let windSeed = 0;
  for (let s = 1000; s < 1300; s++) {
    if (roundPlanFor('hard', 12, s).conditions.includes('crosswind')) {
      windSeed = s;
      break;
    }
  }
  assert.ok(windSeed > 0);
  const run = { ...newRun('hard', 'barn', windSeed), round: 12, fleet: [makeVehicle('harvester', 1)] };
  const sim = new Simulation(run);
  for (let t = 0; t < 600 && !sim.summary; t++) sim.step();
  for (const b of sim.balloons) {
    assert.ok(b.x >= 0.5 && b.x <= sim.arena.width - 0.5, `balloon x=${b.x} out of bounds`);
  }
  sim.dispose();
});

test('updraft agrees between simulation spawn heights, forecast, and reach chart', () => {
  let seed = 0;
  for (let s = 1000; s < 1400; s++) {
    const p = roundPlanFor('hard', 12, s);
    if (p.conditions.includes('updraft')) {
      seed = s;
      break;
    }
  }
  assert.ok(seed > 0);
  const arena = arenaFor('barn', 12, seed, 'hard');
  const [low, high] = balloonHeightRange('basic', 12, arena, ['updraft'], 'hard');
  assert.ok(low > 1.4 && high > 3.5, `updraft basic range [${low}, ${high}]`);
  // Stock harvester (max 1.8m) now leaves part of basic/layered out of reach on updraft!
  const run = { ...newRun('hard', 'barn', seed), round: 12, fleet: [makeVehicle('harvester', 1)] };
  const brief = forecast(run);
  assert.ok(brief.gaps.some((g) => g.kind === 'basic' && g.max > 3.5));
  const cols = waveColumns(run, run.fleet);
  const basicCol = cols.find((c) => c.kind === 'basic')!;
  assert.ok(basicCol.max > 3.5 && basicCol.verdict !== 'ok');

  const sim = new Simulation(run);
  for (let t = 0; t < 180 && !sim.summary; t++) sim.step();
  const spawnedBasic = sim.balloons.filter((b) => b.kind === 'basic');
  assert.ok(spawnedBasic.length > 0);
  assert.ok(spawnedBasic.every((b) => b.float >= low - 0.05 && b.float <= high + 0.05));
  sim.dispose();
});

test('ambush splits two surges, blocks premature early-finish, and early-shift never rewinds ticks', () => {
  let seed = 0;
  for (let s = 1000; s < 1500; s++) {
    const p = roundPlanFor('medium', 12, s);
    if (p.conditions.includes('ambush')) {
      seed = s;
      break;
    }
  }
  assert.ok(seed > 0);
  const plan = roundPlanFor('medium', 12, seed);
  assert.equal(plan.surgeTick, 840);
  const wave = waveFor(12, seed, 'medium');
  assert.ok(wave.some((s) => s.tick < 480) && wave.some((s) => s.tick >= 840));

  // Fleet with no air counter leaves high-flyers unreachable, yet canFinishEarly must stay false while surge 2 is pending
  const run = {
    ...newRun('medium', 'barn', seed),
    round: 12,
    fleet: [makeVehicle('harvester', 1)],
  };
  const sim = new Simulation(run);
  for (let t = 0; t < 400; t++) sim.step();
  assert.ok(sim.pending > 0);
  assert.equal(sim.canFinishEarly, false, 'cannot finish early while ambush surge 2 is queued');

  // Force early surge 2 shift when surge 1 is cleared early, ensure surgeTick advances >= tick + 90 and stays monotonic
  sim.balloons.length = 0;
  sim.deferred.length = 0;
  // Advance spawnIndex to first surge 2 spawn
  while (sim.spawnIndex < sim.wave.length && sim.wave[sim.spawnIndex].tick < sim.surgeTick) {
    sim.spawnIndex++;
  }
  const beforeTick = sim.tick;
  sim.step();
  assert.ok(sim.surgeTick >= beforeTick + 89, `surgeTick=${sim.surgeTick} after early clear at ${beforeTick}`);
  assert.ok(sim.wave[sim.spawnIndex].tick >= sim.tick, 'early shift never rewinds below sim.tick');
  sim.dispose();
});

test('regrowth bloom shortens regen interval on Med and Hard', () => {
  assert.equal(regenIntervalTicks('easy', []), 300);
  assert.equal(regenIntervalTicks('medium', ['regrowth']), 210);
  assert.equal(regenIntervalTicks('hard', ['regrowth']), 180);
});

test('Yard Directives: milestones, mutual exclusions, draft uniqueness, and all 12 mechanical effects', () => {
  assert.deepEqual(DIRECTIVE_ROUNDS.easy, [5, 11, 17]);
  assert.deepEqual(DIRECTIVE_ROUNDS.medium, [5, 13, 22, 31]);
  assert.deepEqual(DIRECTIVE_ROUNDS.hard, [5, 16, 28, 42]);

  const base = { ...newRun('hard', 'barn', 73429), round: 5 };
  assert.equal(pendingDirective(base), true);
  assert.equal(supplyGrantCash(5), 210);

  const choices = directiveChoices(base);
  assert.equal(choices.length, 3);
  assert.equal(new Set(choices).size, 3);

  // Mutual exclusions honored in drafts & validation
  for (const [a, b] of MUTUAL_EXCLUSIONS) {
    assert.equal(directivesValid('hard', [a, b], 0), false);
    const afterPick = directiveChoices({ ...base, directives: [a] });
    assert.ok(!afterPick.includes(a) && !afterPick.includes(b));
  }
  assert.equal(directivesValid('easy', ['lean_fleet'], 1), false, 'Easy cannot skip directives');
  assert.equal(directivesValid('medium', ['lean_fleet'], 1), true);

  // 1. heavy_hydraulics: only boosts armorFactor > 0 after upgrades; stock harvester/crane stay 0, Sprayer U4 reaches 1.35
  const harvStock = makeVehicle('harvester', 1);
  const sprayerAcid = makeVehicle('sprayer', 2, { upgrades: { attack: 0, speed: 0, traction: 0, unique: 4 } });
  const hhCtx = { mode: 'hard' as const, directives: ['heavy_hydraulics' as DirectiveId] };
  assert.equal(armorDamageFactor(harvStock, hhCtx), 0);
  assert.ok(Math.abs(armorDamageFactor(sprayerAcid, hhCtx) - 1.35) < 1e-6);

  // 2. air_superiority: boosts Crane/Blower & Gust, penalizes ground tools/prices on Med/Hard
  const crane = makeVehicle('crane', 1);
  const harv = makeVehicle('harvester', 2);
  const airCtx = { mode: 'hard' as const, directives: ['air_superiority' as DirectiveId] };
  assert.ok(vehicleStats(crane, airCtx).range > vehicleStats(crane).range + 1.9);
  assert.equal(gustLowerAmount(airCtx), 4.2);
  assert.ok(
    abilityCooldownTicks({ abilities: {}, directives: ['air_superiority'] }, 'gust') <
      abilityCooldownTicks({ abilities: {} }, 'gust'),
  );
  assert.ok(toolIntervalTicks(harv, false, false, airCtx) > toolIntervalTicks(harv));
  assert.ok(vehiclePrice({ mode: 'hard', directives: ['air_superiority'] }, 'harvester') > vehiclePrice({ mode: 'hard' }, 'harvester'));

  // 3. frontline_sweep: +0.45m reach on Harvester/Dozer/Sprayer, reflected in ReachChart
  const fsCtx = { mode: 'medium' as const, directives: ['frontline_sweep' as DirectiveId] };
  assert.ok(targetHeightRange(harv, fsCtx)[1] > targetHeightRange(harv)[1] + 0.44);
  assert.ok(fleetReach([harv], fsCtx)[0][1] > fleetReach([harv])[0][1] + 0.44);

  // 4. heavy_artillery: Baler +2 pierce & +1.5m range, cost +15% on Hard
  const baler = makeVehicle('baler', 3);
  const artCtx = { mode: 'hard' as const, directives: ['heavy_artillery' as DirectiveId] };
  assert.equal(vehicleTool(baler, artCtx).pierce, vehicleTool(baler).pierce + 2);
  assert.ok(vehicleStats(baler, artCtx).range > vehicleStats(baler).range + 1.4);

  // 5. lean_fleet: owned count cap (4 Easy/Med, 5 Hard); recalling vehicles cannot bypass cap
  assert.equal(leanCap('easy'), 4);
  assert.equal(leanCap('medium'), 4);
  assert.equal(leanCap('hard'), 5);
  const fleet4 = [1, 2, 3, 4].map((id) => makeVehicle('harvester', id));
  const fleet5WithOneParked = [...fleet4, makeVehicle('sprayer', 5, { placed: false })];
  const leanMedOk = { ...newRun('medium'), directives: ['lean_fleet' as DirectiveId], fleet: fleet4 };
  const leanMedOver = { ...newRun('medium'), directives: ['lean_fleet' as DirectiveId], fleet: fleet5WithOneParked };
  assert.ok(vehicleStats(fleet4[0], leanMedOk).damage > vehicleStats(fleet4[0]).damage);
  assert.equal(vehicleStats(fleet4[0], leanMedOver).damage, vehicleStats(fleet4[0]).damage, 'recalling cannot bypass lean cap');
  assert.ok(upgradePrice(leanMedOk, fleet4[0], 'attack') < upgradePrice(newRun('medium'), fleet4[0], 'attack'));
  assert.ok(upgradePrice(leanMedOver, fleet4[0], 'attack') > upgradePrice(newRun('medium'), fleet4[0], 'attack'));

  // 6. fleet_logistics: buy discount, T1-T3 discount, T4-T5 tax on Med/Hard, deployed >= 5 speed bonus
  const bulkRun = { ...newRun('medium'), directives: ['fleet_logistics' as DirectiveId], fleet: [...fleet4, makeVehicle('crane', 5)] };
  assert.ok(vehiclePrice(bulkRun, 'crane') < vehiclePrice(newRun('medium'), 'crane'));
  assert.ok(upgradePrice(bulkRun, fleet4[0], 'attack', 2) < upgradePrice(newRun('medium'), fleet4[0], 'attack', 2));
  assert.ok(upgradePrice(bulkRun, fleet4[0], 'attack', 4) > upgradePrice(newRun('medium'), fleet4[0], 'attack', 4));
  assert.ok(vehicleStats(fleet4[0], bulkRun).speed > vehicleStats(fleet4[0]).speed);

  // 7. scrap_pivot: 95% refund, singleton speed, pop cash factor on Med/Hard
  const spRun = { ...newRun('hard'), directives: ['scrap_pivot' as DirectiveId], fleet: [harv, crane] };
  assert.equal(sellRefund(spRun, harv), Math.floor(harv.spent * 0.95));
  assert.ok(toolIntervalTicks(harv, false, false, spRun) < toolIntervalTicks(harv));
  const spDup = { ...spRun, fleet: [harv, makeVehicle('harvester', 9), crane] };
  assert.equal(toolIntervalTicks(harv, false, false, spDup), toolIntervalTicks(harv));
  assert.ok(popCashFactor(spRun) < 0.9);
  assert.equal(popCashFactor({ mode: 'easy', directives: ['scrap_pivot'] }), 1);

  // 8. all_terrain: speed factor clamped <= 1.0, traction boosts hay force, contact reach preserved
  const atCtx = { mode: 'hard' as const, directives: ['all_terrain' as DirectiveId] };
  assert.ok(terrainSpeedFactor(harv, 1.0, atCtx) <= 1.0);
  assert.ok(terrainSpeedFactor(harv, 0.5, atCtx) > terrainSpeedFactor(harv, 0.5));
  assert.ok(hayHandling(harv, atCtx).force > hayHandling(harv).force);
  assert.equal(vehicleStats(harv, atCtx).range, vehicleStats(harv).range, 'harvester contact reach preserved');
  assert.ok(vehicleStats(baler, atCtx).range < vehicleStats(baler).range);

  // 9. pop_frenzy
  const pf = popRushConfig({ mode: 'hard', directives: ['pop_frenzy'] });
  assert.equal(pf.charge, 7);
  assert.equal(pf.durationTicks, 420);
  assert.equal(pf.chainTicks, 93);

  // 10. tactical_command
  const tcRun = { ...newRun('hard'), directives: ['tactical_command' as DirectiveId] };
  assert.equal(pitchforkRadius(tcRun), 2.3);
  assert.ok(abilityCost(tcRun, 'gust') < abilityCost(newRun('hard'), 'gust'));
  assert.ok(vehicleAbilityCooldownTicks(tcRun, 'harvester') < vehicleAbilityCooldownTicks(undefined, 'harvester'));

  // 11. pinpoint: non-Nearest buff, Harvester/Dozer maxVictims cap, driverAreaTargets stays uncapped
  const ppCtx = { mode: 'hard' as const, directives: ['pinpoint' as DirectiveId] };
  const harvStrong = makeVehicle('harvester', 10, { targeting: 'Strongest' });
  assert.ok(vehicleStats(harvStrong, ppCtx).damage > vehicleStats(harvStrong).damage);
  assert.equal(vehicleTool(harvStrong, ppCtx).maxVictims, 2);
  assert.ok(toolIntervalTicks(harv, false, false, ppCtx) > toolIntervalTicks(harv), 'Nearest penalized');
  // Uncapped driverAreaTargets check
  const dummySim = new Simulation({ ...newRun('hard'), directives: ['pinpoint'], fleet: [makeVehicle('harvester', 1, { x: 10, z: 10 })] });
  const dv = dummySim.vehicles[0];
  const fakeBalloons = [1, 2, 3].map((id) => ({
    id,
    kind: 'basic' as const,
    x: dv.x + Math.sin(dv.angle) * 1.2,
    y: 0.7,
    z: dv.z + Math.cos(dv.angle) * 1.2,
    px: 0, py: 0, pz: 0, dx: 0, dz: 0, float: 0.7, hp: 1, maxHp: 1, layer: 1,
    fleeing: false, regen: false, armor: false, slowUntil: 0, lowerUntil: 0,
    lastHit: 0, hitTick: 0, spawned: 0,
  }));
  const areaHits = driverAreaTargets(dv, fakeBalloons, dv.angle, 'front', dummySim.run);
  assert.equal(areaHits.length, 3, 'driverAreaTargets stays uncapped under pinpoint');
  dummySim.dispose();

  // 12. overclock_burst: static neutral, <22s faster, >=40s slower on Med/Hard, reflected in firepower
  const obBase = { mode: 'hard' as const, directives: ['overclock_burst' as DirectiveId] };
  assert.equal(vehicleStats(harv, obBase).speed, vehicleStats(harv).speed);
  assert.ok(vehicleStats(harv, { ...obBase, tick: 600 }).speed > vehicleStats(harv).speed);
  assert.ok(vehicleStats(harv, { ...obBase, tick: 3000 }).speed < vehicleStats(harv).speed);
  const obRun = { ...newRun('hard', 'barn'), round: 14, directives: ['overclock_burst' as DirectiveId], fleet: [makeVehicle('excavator', 1), makeVehicle('blower', 2)] };
  const plainRun = { ...obRun, directives: undefined };
  assert.notEqual(firepower(obRun, obRun.fleet).share, firepower(plainRun, plainRun.fleet).share);
});

test('contracts: eligibility, ambush speed_clear +6s, early bonus forfeiture, compact_crew cap & sell auto-clear, iron_discipline tracking', () => {
  // speed_clear gives +6s on ambush rounds
  let ambushSeed = 0;
  for (let s = 1000; s < 1500; s++) {
    if (roundPlanFor('medium', 12, s).conditions.includes('ambush')) {
      ambushSeed = s;
      break;
    }
  }
  let calmSeed = 0;
  for (let s = 1000; s < 1500; s++) {
    if (!roundPlanFor('medium', 12, s).conditions.includes('ambush')) {
      calmSeed = s;
      break;
    }
  }
  assert.equal(
    speedClearDeadline('medium', 'barn', 12, true) -
      speedClearDeadline('medium', 'barn', 12, false),
    6,
  );

  // compact_crew eligibility strictly requires fleet.length > cap and clears when sold down to cap
  const cap = contractCap('medium', 12); // 3
  const threeFleet = [1, 2, 3].map((id) => makeVehicle('harvester', id));
  const fourFleet = [...threeFleet, makeVehicle('sprayer', 4, { placed: false })];
  const r3 = { ...newRun('medium', 'barn', 73429), round: 12, fleet: threeFleet };
  const r4 = { ...r3, fleet: fourFleet, contract: 'compact_crew' as const };
  assert.equal(
    unwantedParked(r4, 3, fourFleet.filter((v) => !v.placed)).length,
    0,
    'parked 4th vehicle is intentional at compact_crew cap 3',
  );
  assert.equal(compactOverCap(r4, 3), 0);
  const r4AllPlaced = { ...r4, fleet: fourFleet.map((v) => ({ ...v, placed: true })) };
  assert.equal(compactOverCap(r4AllPlaced, 4), 1);
  // Selling one vehicle drops fleet to 3 === cap and clears compact_crew
  const afterSell = sellVehicle({ ...r4, cash: 1000 }, 4);
  assert.equal(afterSell.fleet.length, 3);
  assert.equal(afterSell.contract, undefined);

  // iron_discipline fails if an ability is activated during the wave
  const ironRun: Run = {
    ...newRun('easy', 'barn', 73429),
    round: 1,
    contract: 'iron_discipline',
    abilities: { pitchfork: 0 },
    fleet: [makeVehicle('harvester', 1, { x: 10, z: 6 })],
  };
  const simUsed = new Simulation(ironRun);
  simUsed.enqueue({ ability: 'pitchfork', x: 8, z: 6 });
  while (!simUsed.summary) simUsed.step();
  assert.equal(simUsed.summary.cleared, true);
  assert.equal(simUsed.summary.contract?.met, false);
  assert.equal(simUsed.summary.contract?.cash, 0);
  simUsed.dispose();

  const simClean = new Simulation(ironRun);
  while (!simClean.summary) simClean.step();
  assert.equal(simClean.summary.cleared, true);
  assert.equal(simClean.summary.contract?.met, true);
  assert.ok((simClean.summary.contract?.cash ?? 0) > 0);
  simClean.dispose();

  // speed_clear forfeits early-finish bonus if deadline missed
  const scRun: Run = {
    ...newRun('hard', 'barn', 73429),
    round: 1,
    contract: 'speed_clear',
    fleet: [makeVehicle('harvester', 1, { x: 10, z: 6 })],
  };
  const scSim = new Simulation(scRun);
  // Advance tick past deadline before finishing
  scSim.tick = (speedClearDeadline('hard', 'barn', 1, false) + 5) * 60;
  scSim.wave = [];
  scSim.step();
  assert.equal(scSim.summary?.cleared, true);
  assert.equal(scSim.summary?.contract?.met, false);
  assert.equal(scSim.summary?.bonus, 0, 'missed speed_clear forfeits early bonus');
  scSim.dispose();

  // recovery_order only offered when damaged
  const fullHp = { ...newRun('medium', 'barn', 73429), round: 12, fleet: fourFleet };
  const damaged = { ...fullHp, lives: MODES.medium.lives - 10 };
  assert.ok(!contractOffers(fullHp, MODES.medium.lives).includes('recovery_order'));
  assert.ok(isContractRound(damaged, MODES.medium.lives));
  assert.ok(contractOffers(damaged, MODES.medium.lives).includes('recovery_order'));

  // advice at compact_crew cap does not suggest buying another vehicle
  const capAdvice = advise({ ...r4, cash: 5000 });
  assert.notEqual(capAdvice.kind, 'buy');
});

test('Hard wave with directives, conditions, and contract replays deterministically', () => {
  const run: Run = {
    ...newRun('hard', 'barn', 412345),
    round: 26,
    directives: ['heavy_hydraulics', 'lean_fleet', 'overclock_burst'],
    contract: 'hazard_pay',
    abilities: { gust: 0, pitchfork: 0 },
    fleet: [
      makeVehicle('excavator', 1, { x: 9, z: 6, upgrades: { attack: 2, speed: 0, traction: 0, unique: 3 } }),
      makeVehicle('crane', 2, { x: 16, z: 8, targeting: 'Highest', upgrades: { attack: 3, speed: 0, traction: 0, unique: 2 } }),
      makeVehicle('sprayer', 3, { x: 13, z: 12, upgrades: { attack: 2, speed: 0, traction: 0, unique: 4 } }),
    ],
  };
  const a = new Simulation(run);
  for (let t = 0; t < 1800 && !a.summary; t++) {
    if (t === 300) a.enqueue({ ability: 'gust', dx: 4, dz: 0 });
    if (t === 600) a.enqueue({ ability: 'pitchfork', x: 12, z: 8 });
    a.step();
  }
  const replay = a.replay();
  const b = new Simulation(replay.run);
  let idx = 0;
  for (let t = 0; t < 1800 && !b.summary; t++) {
    while (replay.commands[idx]?.tick === b.tick) b.enqueue(replay.commands[idx++].command);
    b.step();
  }
  assert.equal(b.tick, a.tick);
  assert.equal(b.popCash, a.popCash);
  assert.deepEqual(b.balloons, a.balloons);
  assert.deepEqual(b.summary, a.summary);
  a.dispose();
  b.dispose();
});

test('save.ts preserves valid strategy fields and rejects invalid directives/contracts', () => {
  // Find a round/seed where hazard_pay is offered on Hard Yard at full lives
  let offerRound = 28;
  for (let r = 10; r <= 50; r++) {
    const probe = { ...newRun('hard', 'yard', 543210), round: r };
    if (contractOffers(probe, MODES.hard.lives).includes('hazard_pay')) {
      offerRound = r;
      break;
    }
  }
  const valid: Run = {
    ...newRun('hard', 'yard', 543210),
    round: offerRound,
    directives: ['air_superiority', 'lean_fleet'],
    skippedDirectives: 1,
    contract: 'hazard_pay',
  };
  const parsed = parseSavedRun(JSON.stringify(valid));
  assert.deepEqual(parsed.directives, ['air_superiority', 'lean_fleet']);
  assert.equal(parsed.skippedDirectives, 1);
  assert.equal(parsed.contract, 'hazard_pay');

  // Unoffered contract (e.g. recovery_order at full lives) is gracefully stripped without wiping progress
  const staleContract = parseSavedRun(
    JSON.stringify({ ...valid, contract: 'recovery_order' }),
  );
  assert.equal(staleContract.round, offerRound);
  assert.equal(staleContract.contract, undefined);

  // Mutual exclusion rejected
  const excl = parseSavedRun(JSON.stringify({ ...valid, directives: ['lean_fleet', 'fleet_logistics'] }));
  assert.equal(excl.round, 1, 'mutually exclusive directives recover cleanly');

  // Easy non-zero skippedDirectives rejected
  const easySkip = parseSavedRun(JSON.stringify({ ...newRun('easy'), round: 6, skippedDirectives: 1 }));
  assert.equal(easySkip.round, 1);

  // Unknown contract rejected
  const badContract = parseSavedRun(JSON.stringify({ ...valid, contract: 'bogus_contract' }));
  assert.equal(badContract.round, 1);

  // strategyAhead reports upcoming directive and condition milestones cleanly
  const upcoming = strategyAhead({ ...newRun('hard', 'barn', 73429), round: 4 });
  assert.ok(upcoming.some((u) => u.round === 5 && u.kind === 'directive'));
  assert.ok(CONTRACT_IDS.length === 5);

  // Selling the only unique>=3 vehicle when no global abilities are owned clears iron_discipline
  const withUnique: Run = {
    ...newRun('hard', 'barn', 73429),
    round: 14,
    cash: 1000,
    contract: 'iron_discipline',
    fleet: [
      makeVehicle('harvester', 1),
      makeVehicle('excavator', 2, { upgrades: { attack: 0, speed: 0, traction: 0, unique: 3 } }),
    ],
  };
  const afterSell = sellVehicle(withUnique, 2);
  assert.equal(afterSell.contract, undefined, 'selling last ability source clears iron_discipline');
});

test('F1: armed eligible contracts stay offered and preserved across buys, upgrades, saves, and unrelated sells', () => {
  // Find a seed/round where eligible expands from 2 to 4 as fleet/abilities grow
  let tested = 0;
  for (let seed = 100; seed < 400 && tested < 25; seed++) {
    const baseRun: Run = {
      ...newRun('hard', 'barn', seed),
      round: 12,
      cash: 2000,
      nextId: 10,
      fleet: [makeVehicle('harvester', 1), makeVehicle('sprayer', 2)],
    };
    const initial = contractOffers(baseRun, MODES.hard.lives);
    if (!initial.length) continue;
    tested++;
    for (const armed of initial) {
      const grown: Run = {
        ...baseRun,
        contract: armed,
        abilities: { gust: 0 },
        fleet: [
          makeVehicle('harvester', 1, { upgrades: { attack: 0, speed: 0, traction: 0, unique: 3 } }),
          makeVehicle('sprayer', 2),
          makeVehicle('excavator', 3),
          makeVehicle('crane', 4),
        ],
      };
      const offersAfterGrowth = contractOffers(grown, MODES.hard.lives);
      assert.ok(
        offersAfterGrowth.includes(armed),
        `seed=${seed}: armed ${armed} dropped from [${offersAfterGrowth.join(',')}] after fleet/ability growth`,
      );
      const reloaded = parseSavedRun(JSON.stringify(grown));
      assert.equal(reloaded.contract, armed, `seed=${seed}: parseSavedRun stripped armed ${armed}`);
      // Selling an unrelated vehicle (dropping fleet from 4 to 3 = cap) must preserve armed speed_clear/hazard_pay
      const afterUnrelatedSell = sellVehicle(grown, 4);
      assert.equal(
        afterUnrelatedSell.contract,
        armed,
        `seed=${seed}: unrelated sell stripped still-eligible ${armed}`,
      );
    }
  }
  assert.ok(tested >= 20, 'verified across >= 20 contract seeds');
});

test('F3 & F7 & F8: Easy copy avoids directive/supply grant wording, baseline arenaFor preserves main surface coords, and hazard_pay/recovery_order settle end-to-end', () => {
  // F3: Easy copy consistency
  const easyRun = { ...newRun('easy', 'barn', 73429), round: 5, fleet: [makeVehicle('harvester', 1)] };
  const brief = forecast(easyRun);
  const sLine = startLine({
    briefing: brief,
    deployed: easyRun.fleet,
    parked: [],
    tooWeak: false,
    advice: { kind: 'ready', title: 'Ready', body: '' },
    pendingDirective: true,
    ctx: easyRun,
  });
  assert.match(sLine, /Crew perk/i);
  const lWords = launchWords({
    briefing: brief,
    deployed: easyRun.fleet,
    parked: [],
    lives: 150,
    pendingDirective: true,
    ctx: easyRun,
  });
  assert.match(lWords.title, /crew perk/i);
  assert.doesNotMatch(lWords.body, /supply grant/i);
  const easyAhead = strategyAhead({ ...easyRun, round: 4 });
  const perkAhead = easyAhead.find((u) => u.round === 5 && u.kind === 'directive');
  assert.ok(perkAhead && /Crew perk/i.test(perkAhead.title), 'strategyAhead says Crew perk on Easy');

  // F7: 3-arg arenaFor preserves main surface RNG draw order and coordinates
  const baselineBarn5 = arenaFor('barn', 5, 73429);
  assert.equal(baselineBarn5.surfaces?.length, 3);
  assert.ok(Math.abs(baselineBarn5.surfaces![0].x - 12.706242786757649) < 1e-9);
  assert.ok(Math.abs(baselineBarn5.surfaces![0].z - 12.480016559865325) < 1e-9);
  assert.ok(Math.abs(baselineBarn5.surfaces![0].w - 7.2615596409887075) < 1e-9);
  assert.ok(Math.abs(baselineBarn5.surfaces![0].d - 5.8525148797780275) < 1e-9);

  // F8.5: end-to-end hazard_pay pop-cash damper and recovery_order healing payout
  const squad = [
    makeVehicle('harvester', 1, { x: 14, z: 12, upgrades: { attack: 3, speed: 2, traction: 0, unique: 2 } }),
    makeVehicle('sprayer', 2, { x: 18, z: 12, upgrades: { attack: 3, speed: 0, traction: 0, unique: 2 } }),
    makeVehicle('excavator', 3, { x: 22, z: 12, upgrades: { attack: 2, speed: 0, traction: 0, unique: 2 } }),
  ];
  const hzRun: Run = { ...newRun('medium', 'barn', 73429), round: 6, contract: 'hazard_pay', fleet: squad };
  const hzSim = new Simulation(hzRun);
  while (!hzSim.summary) hzSim.step();
  assert.equal(hzSim.summary.cleared, true);
  assert.equal(hzSim.summary.contract?.met, true);
  assert.ok(hzSim.summary.popCash < hzSim.summary.pops * 10, 'hazard_pay dampens per-pop cash');
  hzSim.dispose();

  const recRun: Run = {
    ...newRun('medium', 'barn', 73429),
    round: 6,
    lives: 80,
    contract: 'recovery_order',
    fleet: squad,
  };
  const recSim = new Simulation(recRun);
  while (!recSim.summary) recSim.step();
  assert.equal(recSim.summary.cleared, true);
  assert.equal(recSim.summary.contract?.met, true);
  assert.equal(recSim.summary.contract?.lives, 8);
  recSim.dispose();
});
