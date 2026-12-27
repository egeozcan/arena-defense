import {
  MODES,
  VEHICLES,
  arenaFor,
  canPlace,
  fitFleet,
  newRun,
  upgradeAllowed,
  upgradePrice,
  vehiclePrice,
  type ArenaKind,
  type Mode,
  type OwnedVehicle,
  type PathName,
  type Run,
  type VehicleKind,
} from '../src/sim/data';
import { canTargetBalloon, vehicleStats } from '../src/sim/capabilities';
import { purchaseAbility } from '../src/sim/economy';
import { balloonLives, initPhysics, Simulation, type Command } from '../src/sim/engine';
import {
  contractOffers,
  directiveChoices,
  isContractRound,
  leanCap,
  pendingDirective,
  pitchforkRadius,
  roundPlan,
  speedClearDeadline,
  supplyGrantCash,
  type ContractId,
  type DirectiveId,
} from '../src/sim/strategy';

await initPhysics();

type PolicyName =
  | 'baseline_none'
  | 'tall_lean'
  | 'wide_bulk'
  | 'burst_tactics'
  | 'heavy_armor'
  | 'adaptive_contracts'
  | 'static_autopilot';

interface CampaignResult {
  policy: PolicyName;
  mode: Mode;
  arena: ArenaKind;
  seed: number;
  won: boolean;
  reachedRound: number;
  livesLeft: number;
  maxLives: number;
  avgSecs: number;
  maxSecs: number;
  contractsTaken: number;
  contractsMet: number;
  directives: DirectiveId[];
  skyraidLoss: number;
  ambushSpeedMet: number;
  ambushSpeedTried: number;
}

function smartCommands(sim: Simulation): Command[] {
  const commands: Command[] = [];
  if (!sim.balloons.length) return commands;
  if (sim.run.contract === 'iron_discipline') return commands;
  const ctx = { ...sim.run, tick: sim.tick };
  const ready = (ability: 'gust' | 'boost' | 'pitchfork') =>
    sim.abilityReady[ability].some((tick) => tick <= sim.tick);
  const coverage = new Map(
    sim.balloons.map((b) => [
      b.id,
      sim.vehicles.filter((v) => canTargetBalloon(v, b.y, b.armor, ctx)).length,
    ]),
  );

  for (const v of sim.vehicles) {
    if (v.upgrades.unique < 3 || v.cooldown > sim.tick) continue;
    const s = vehicleStats(v, ctx);
    const useful = sim.balloons.some((b) => {
      const distance = Math.hypot(b.x - v.x, b.z - v.z);
      if (v.kind === 'harvester') return canTargetBalloon(v, b.y, b.armor, ctx);
      if (v.kind === 'excavator') return b.y < 2 && distance < 4.5;
      if (v.kind === 'crane') return b.y > 2 && distance < s.range;
      if (v.kind === 'blower') return b.y >= s.min && b.y <= s.max && distance <= s.range;
      if (v.kind === 'sprayer') return distance < 3.5;
      return canTargetBalloon(v, b.y, b.armor, ctx) && distance <= s.range;
    });
    if (useful) commands.push({ ability: 'vehicle', vehicleId: v.id });
  }

  if (ready('gust') && sim.balloons.filter((b) => b.kind === 'high' && b.y > 5.2).length >= 3)
    commands.push({ ability: 'gust', dx: 0, dz: 0 });

  if (ready('boost')) {
    const scored = sim.vehicles.map((v) => {
      const s = vehicleStats(v, ctx);
      let score = 0;
      for (const b of sim.balloons) {
        if (!canTargetBalloon(v, b.y, b.armor, ctx)) continue;
        const distance = Math.hypot(b.x - v.x, b.z - v.z);
        const urgency = balloonLives(b) / Math.max(1, coverage.get(b.id)!);
        score += urgency * (distance <= s.range ? 1 : 0.35 / (1 + (distance - s.range) / s.speed));
      }
      return { v, score };
    });
    scored.sort((a, b) => b.score - a.score || a.v.id - b.v.id);
    if (scored[0]?.score > 0) commands.push({ ability: 'boost', vehicleId: scored[0].v.id });
  }

  if (ready('pitchfork')) {
    const rad = pitchforkRadius(ctx);
    const scored = sim.balloons.map((target) => ({
      target,
      score: sim.balloons.reduce(
        (sum, b) =>
          sum +
          (Math.hypot(b.x - target.x, b.z - target.z) < rad
            ? Math.min(3, b.hp) * (b.kind === 'high' ? 2 : 1)
            : 0),
        0,
      ),
    }));
    scored.sort((a, b) => b.score - a.score || a.target.id - b.target.id);
    const target = scored[0].target;
    commands.push({ ability: 'pitchfork', x: target.x, z: target.z });
  }
  return commands;
}

function chooseDirective(run: Run, policy: PolicyName): DirectiveId | 'skip' | null {
  if (!pendingDirective(run)) return null;
  if (policy === 'baseline_none' || policy === 'static_autopilot') return null;
  const choices = directiveChoices(run);
  const yard = run.arena === 'yard';
  const prefer: Partial<Record<PolicyName, DirectiveId[]>> = {
    tall_lean: ['lean_fleet', 'air_superiority', 'heavy_hydraulics', 'all_terrain', 'pop_frenzy'],
    wide_bulk: yard
      ? ['fleet_logistics', 'air_superiority', 'pop_frenzy', 'all_terrain', 'heavy_hydraulics']
      : ['fleet_logistics', 'frontline_sweep', 'pop_frenzy', 'all_terrain', 'tactical_command'],
    burst_tactics: yard
      ? ['overclock_burst', 'air_superiority', 'fleet_logistics', 'pop_frenzy', 'all_terrain']
      : ['overclock_burst', 'frontline_sweep', 'fleet_logistics', 'pop_frenzy', 'tactical_command'],
    heavy_armor: ['heavy_hydraulics', 'air_superiority', 'all_terrain', 'fleet_logistics', 'pop_frenzy'],
    adaptive_contracts: ['fleet_logistics', 'air_superiority', 'heavy_hydraulics', 'pop_frenzy', 'all_terrain'],
  };
  const order = prefer[policy] ?? [];
  for (const id of order) if (choices.includes(id)) return id;
  return choices[0] ?? null;
}

function pickPosition(
  run: Run,
  v: OwnedVehicle,
  preferred: [number, number][],
): [number, number] | null {
  const a = arenaFor(run.arena, run.round, run.seed, run.mode);
  const candidates = [...preferred];
  for (let z = 2; z < a.depth - 3; z += 2)
    for (let x = 2; x < a.width - 3; x += 2) candidates.push([x, z]);
  for (let z = 2; z < a.depth - 3; z++)
    for (let x = 2; x < a.width - 3; x++) candidates.push([x, z]);
  return candidates.find(([x, z]) => canPlace(a, run.fleet.filter((o) => o.id !== v.id), v, x, z)) ?? null;
}

function adaptPlacementAndTargeting(run: Run, policy: PolicyName) {
  if (policy === 'static_autopilot') {
    for (const v of run.fleet) v.targeting = 'Nearest';
    return;
  }
  const plan = roundPlan(run);
  const a = arenaFor(run.arena, run.round, run.seed, run.mode);
  const hasPinpoint = !!run.directives?.includes('pinpoint');
  // Adjust targeting to match archetype/condition/directives (on Yard, keep Crane on Nearest to avoid cross-map chasing)
  for (const v of run.fleet) {
    if (v.kind === 'crane' || v.kind === 'blower')
      v.targeting = run.arena === 'yard' && !hasPinpoint ? 'Nearest' : 'Highest';
    else if (hasPinpoint) v.targeting = v.kind === 'baler' || v.kind === 'mixer' ? 'Strongest' : 'Most lives';
    else if (plan.archetype === 'siege' && (v.kind === 'baler' || v.kind === 'mixer'))
      v.targeting = 'Most lives';
    else v.targeting = 'Nearest';
  }
  // Reposition short-range units on flank or crosswind rounds
  if (plan.archetype === 'flank' || plan.conditions.includes('crosswind')) {
    const targetX =
      plan.archetype === 'flank'
        ? plan.flankGate === 0
          ? 5
          : a.width - 7
        : plan.windDir > 0
          ? a.width - 8
          : 6;
    for (const v of run.fleet) {
      if (v.kind === 'harvester' || v.kind === 'sprayer' || v.kind === 'excavator' || v.kind === 'bulldozer') {
        const spot = pickPosition(run, v, [
          [targetX, Math.round(a.depth / 2) - 1],
          [targetX, Math.round(a.depth / 3)],
          [targetX, Math.round((a.depth * 2) / 3)],
        ]);
        if (spot) [v.x, v.z] = spot;
      }
    }
  }
}

function runCampaign(
  policy: PolicyName,
  mode: Mode,
  arena: ArenaKind,
  seed: number,
  forcedDirective?: DirectiveId,
): CampaignResult {
  let run: Run = newRun(mode, arena, seed);
  const rounds = MODES[mode].rounds;
  let totalSecs = 0;
  let maxSecs = 0;
  let contractsTaken = 0;
  let contractsMet = 0;
  let skyraidLoss = 0;
  let ambushSpeedTried = 0;
  let ambushSpeedMet = 0;
  let reached = 0;

  const requiredAir = () => (run.round >= 11 ? (mode === 'hard' ? 2 : 1) : run.round >= 7 ? 1 : 0);

  const buy = (kind: VehicleKind) => {
    if (kind !== 'crane' && run.fleet.filter((v) => v.kind === 'crane').length < requiredAir())
      return false;
    const cost = vehiclePrice(run, kind);
    if (run.cash < cost) return false;
    const v: OwnedVehicle = {
      id: run.nextId,
      kind,
      upgrades: { attack: 0, speed: 0, traction: 0, unique: 0 },
      spent: cost,
      placed: true,
      x: 0,
      z: 0,
      rotation: 0,
      targeting: kind === 'crane' ? 'Highest' : 'Nearest',
    };
    const a = arenaFor(run.arena, run.round, run.seed, run.mode);
    const spot = pickPosition(run, v, [
      [Math.round(a.width / 2) - 1, Math.round(a.depth / 2) - 1],
      [7, 7],
      [a.width - 8, 7],
      [10, 3],
      [Math.round(a.width / 2), a.depth - 6],
      [a.width - 9, a.depth - 8],
    ]);
    if (!spot) return false;
    [v.x, v.z] = spot;
    run.nextId++;
    run.cash -= cost;
    run.fleet.push(v);
    return true;
  };

  const upgrade = (v: OwnedVehicle, path: PathName) => {
    if (run.fleet.filter((v) => v.kind === 'crane').length < requiredAir()) return false;
    if (!upgradeAllowed(v, path)) return false;
    const cost = upgradePrice(run, v, path);
    if (cost > run.cash) return false;
    run.cash -= cost;
    v.spent += cost;
    v.upgrades[path]++;
    return true;
  };

  for (let round = 1; round <= rounds; round++) {
    reached = round;
    run.round = round;
    run.contract = undefined;
    run.fleet = fitFleet(arenaFor(run.arena, run.round, run.seed, run.mode), run.fleet);

    // Pick directive on milestone rounds (apply forcedDirective at first milestone R5, not R1)
    if (round === 5 && forcedDirective && pendingDirective(run)) {
      run.directives = [...(run.directives ?? []), forcedDirective];
    } else {
      const pick = chooseDirective(run, policy);
      if (pick === 'skip') {
        run.skippedDirectives = (run.skippedDirectives ?? 0) + 1;
        run.cash += supplyGrantCash(round);
      } else if (pick) {
        run.directives = [...(run.directives ?? []), pick];
      }
    }

    const isTall = policy === 'tall_lean' || !!run.directives?.includes('lean_fleet');
    const maxFleet = isTall ? leanCap(mode) : mode === 'hard' ? 10 : mode === 'medium' ? 8 : 6;

    // Reserve cash for air coverage first (matches tools/balance.ts --reserve-air=on)
    while (run.fleet.filter((v) => v.kind === 'crane').length < requiredAir() && run.fleet.length < maxFleet) {
      if (!buy('crane')) break;
    }

    // Core roster
    const core: [VehicleKind, number][] = isTall
      ? [
          ['harvester', 1],
          ['sprayer', 2],
          ['excavator', 5],
          ['crane', 7],
          ...(mode === 'hard' ? ([['crane', 11]] as [VehicleKind, number][]) : []),
        ]
      : [
          ['harvester', 1],
          ['sprayer', 2],
          ['baler', 4],
          ['excavator', 5],
          ['bulldozer', 6],
          ['crane', 7],
          ['blower', 9],
          ['mixer', 10],
          ['crane', 11],
          ['excavator', 22],
        ];
    for (const [kind, intro] of core) {
      if (run.fleet.length >= maxFleet) break;
      const ownedOfKind = run.fleet.filter((v) => v.kind === kind).length;
      const wantedOfKind = core.filter(([k, r]) => k === kind && round >= r).length;
      if (round >= intro && ownedOfKind < wantedOfKind) buy(kind);
    }

    // Upgrades: Cranes prioritize Attack on Med/Hard so Attack T3 isn't locked out by Unique T3
    if (mode === 'hard' && round >= 18) {
      for (const armorCrane of run.fleet.filter((v) => v.kind === 'crane')) {
        while (armorCrane.upgrades.attack < 3 && upgrade(armorCrane, 'attack')) {}
      }
    }

    // Spread tiers cleanly
    const goal = round >= 24 ? 5 : round >= 15 ? 4 : round >= 8 ? 3 : 2;
    const priority: VehicleKind[] = ['excavator', 'crane', 'sprayer', 'mixer', 'blower', 'bulldozer', 'baler', 'harvester'];
    for (const tier of [1, 2, 3, 4, 5]) {
      if (tier > goal) break;
      const ordered = [...run.fleet].sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind));
      for (const v of ordered) {
        const primary: PathName =
          v.kind === 'crane' && mode !== 'easy'
            ? 'attack'
            : arena === 'yard' && mode === 'hard' && !isTall && v.kind !== 'excavator' && v.kind !== 'sprayer'
              ? 'attack'
              : 'unique';
        const secondary: PathName = primary === 'attack' ? 'unique' : 'attack';
        if (round >= 6 && v.upgrades[primary] < tier) upgrade(v, primary);
        if (round >= 8 && tier <= 2 && v.upgrades[secondary] < tier) upgrade(v, secondary);
      }
    }

    // Abilities (buy only once spare cash exceeds $1,500 on R22+ so we never starve R14-21 Attack T3/T4)
    if (round >= 22 && run.fleet.length >= 4 && run.cash >= 1500 && policy !== 'static_autopilot') {
      for (const ab of ['gust', 'boost', 'pitchfork'] as const) {
        if (run.cash < 1200) break;
        if (run.abilities[ab] === undefined || (round >= 30 && run.abilities[ab]! < 2))
          run = purchaseAbility(run, ab);
      }
    }

    // Contract selection on adaptive_contracts policy
    const plan = roundPlan(run);
    if (policy === 'adaptive_contracts' && isContractRound(run, MODES[mode].lives) && round >= 8) {
      const offers = contractOffers(run, MODES[mode].lives);
      let chosen: ContractId | undefined;
      if (offers.includes('recovery_order') && run.lives < MODES[mode].lives * 0.8) chosen = 'recovery_order';
      else if (offers.includes('speed_clear') && plan.conditions.includes('ambush')) chosen = 'speed_clear';
      else if (offers.includes('hazard_pay') && round <= rounds - 4 && run.fleet.length >= 4) chosen = 'hazard_pay';
      else if (offers.includes('speed_clear') && round >= 10 && run.fleet.length >= 4) chosen = 'speed_clear';
      if (chosen) {
        run.contract = chosen;
        contractsTaken++;
        if (chosen === 'speed_clear' && plan.conditions.includes('ambush')) ambushSpeedTried++;
      }
    }

    adaptPlacementAndTargeting(run, policy);

    const sim = new Simulation(run);
    while (!sim.summary) {
      if (policy !== 'static_autopilot' && sim.tick % 60 === 0) {
        for (const cmd of smartCommands(sim)) sim.enqueue(cmd);
      }
      sim.step();
    }
    const s = sim.summary;
    totalSecs += s.seconds;
    maxSecs = Math.max(maxSecs, s.seconds);
    if (s.contract?.met) {
      contractsMet++;
      if (s.contract.id === 'speed_clear' && plan.conditions.includes('ambush')) ambushSpeedMet++;
    }
    if (plan.archetype === 'skyraid' && round >= 26) skyraidLoss += s.livesLost;
    run.cash += s.earned;
    const livesAfter = Math.max(0, run.lives - s.livesLost);
    run.lives =
      livesAfter > 0 && s.contract?.lives
        ? Math.min(MODES[mode].lives, livesAfter + s.contract.lives)
        : livesAfter;
    sim.dispose();
    if (run.lives <= 0) break;
  }

  return {
    policy,
    mode,
    arena,
    seed,
    won: run.lives > 0 && reached === rounds,
    reachedRound: reached,
    livesLeft: run.lives,
    maxLives: MODES[mode].lives,
    avgSecs: +(totalSecs / Math.max(1, reached)).toFixed(1),
    maxSecs: +maxSecs.toFixed(1),
    contractsTaken,
    contractsMet,
    directives: run.directives ?? [],
    skyraidLoss,
    ambushSpeedMet,
    ambushSpeedTried,
  };
}

const argSeed = process.argv.find((a) => a.startsWith('--seed='))?.split('=')[1];
const argRow = process.argv.find((a) => a.startsWith('--row='))?.split('=')[1];
const seeds = argSeed ? [Number(argSeed)] : [73429, 204811];
const matrix: { label: string; policy: PolicyName; mode: Mode; arena: ArenaKind; forced?: DirectiveId }[] = [
  // Zero-directive baselines across all modes & both arenas
  { label: 'Easy Barn baseline (0 dir)', policy: 'baseline_none', mode: 'easy', arena: 'barn' },
  { label: 'Easy Yard baseline (0 dir)', policy: 'baseline_none', mode: 'easy', arena: 'yard' },
  { label: 'Med Barn baseline (0 dir)', policy: 'baseline_none', mode: 'medium', arena: 'barn' },
  { label: 'Med Yard baseline (0 dir)', policy: 'baseline_none', mode: 'medium', arena: 'yard' },
  { label: 'Hard Barn baseline (0 dir)', policy: 'baseline_none', mode: 'hard', arena: 'barn' },
  { label: 'Hard Yard baseline (0 dir)', policy: 'baseline_none', mode: 'hard', arena: 'yard' },
  // Distinct winning strategies on Hard Barn & Hard Yard
  { label: 'Hard Barn Tall (lean_fleet)', policy: 'tall_lean', mode: 'hard', arena: 'barn', forced: 'lean_fleet' },
  { label: 'Hard Yard Tall (lean_fleet)', policy: 'tall_lean', mode: 'hard', arena: 'yard', forced: 'lean_fleet' },
  { label: 'Hard Barn Wide (fleet_logistics)', policy: 'wide_bulk', mode: 'hard', arena: 'barn', forced: 'fleet_logistics' },
  { label: 'Hard Yard Wide (fleet_logistics)', policy: 'wide_bulk', mode: 'hard', arena: 'yard', forced: 'fleet_logistics' },
  // Specific edge-case directives
  { label: 'Hard Yard Burst (overclock_burst)', policy: 'burst_tactics', mode: 'hard', arena: 'yard', forced: 'overclock_burst' },
  { label: 'Hard Barn Heavy (heavy_hydraulics)', policy: 'heavy_armor', mode: 'hard', arena: 'barn', forced: 'heavy_hydraulics' },
  { label: 'Hard Yard Heavy (heavy_hydraulics)', policy: 'heavy_armor', mode: 'hard', arena: 'yard', forced: 'heavy_hydraulics' },
  // Adaptive + Contracts vs Static Autopilot comparison
  { label: 'Med Yard Adaptive+Contracts', policy: 'adaptive_contracts', mode: 'medium', arena: 'yard' },
  { label: 'Hard Barn Adaptive+Contracts', policy: 'adaptive_contracts', mode: 'hard', arena: 'barn' },
  { label: 'Hard Yard Adaptive+Contracts', policy: 'adaptive_contracts', mode: 'hard', arena: 'yard' },
  { label: 'Hard Barn Static Autopilot', policy: 'static_autopilot', mode: 'hard', arena: 'barn' },
  { label: 'Hard Yard Static Autopilot', policy: 'static_autopilot', mode: 'hard', arena: 'yard' },
];

const rows = argRow !== undefined ? [matrix[Number(argRow)]].filter(Boolean) : matrix;
if (argRow === undefined) console.log('=== Strategic Depth Balance Matrix ===');
for (const row of rows) {
  const runs = seeds.map((seed) => runCampaign(row.policy, row.mode, row.arena, seed, row.forced));
  const summary = runs
    .map(
      (r) =>
        `s${r.seed}:${r.won ? 'WIN' : `R${r.reachedRound}`}(${r.livesLeft}/${r.maxLives}hp,avg${r.avgSecs}s,max${r.maxSecs}s${
          r.contractsTaken ? `,ctr${r.contractsMet}/${r.contractsTaken}` : ''
        }${r.skyraidLoss ? `,sky-${r.skyraidLoss}` : ''}${
          r.ambushSpeedTried ? `,ambSpd${r.ambushSpeedMet}/${r.ambushSpeedTried}` : ''
        })`,
    )
    .join(' | ');
  console.log(`${row.label.padEnd(36)} ${summary}`);
}

if (argRow === undefined) {
// Verify speed_clear deadline on ambush waves explicitly
console.log('\n=== Speed Clear Deadline Audit (Barn vs Yard, Calm vs Ambush) ===');
for (const mode of ['easy', 'medium', 'hard'] as Mode[]) {
  for (const arena of ['barn', 'yard'] as ArenaKind[]) {
    const r = mode === 'easy' ? 16 : mode === 'medium' ? 28 : 45;
    let ambSeed = 0;
    for (let s = 1000; s < 1600; s++) {
      if (roundPlan({ mode, round: r, seed: s }).conditions.includes('ambush')) {
        ambSeed = s;
        break;
      }
    }
    if (!ambSeed) continue;
    console.log(
      `${mode}/${arena} R${r} ambush deadline: ${speedClearDeadline(mode, arena, r, true)}s (calm: ${speedClearDeadline(mode, arena, r, false)}s)`,
    );
  }
}
}
