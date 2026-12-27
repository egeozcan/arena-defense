/** @jsxRuntime automatic */
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import type { Game } from '../src/ui/game/useGame';
import type { OwnedVehicle, Run, VehicleKind } from '../src/sim/data';

const dom = new JSDOM('<!doctype html><div id="root"></div>', {
  pretendToBeVisual: true,
  url: 'http://localhost/',
});
class ReadyWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor() {
    setTimeout(() => this.onmessage?.({ data: { type: 'ready' } }));
  }
  postMessage() {}
  terminate() {}
}
dom.window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never;
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  localStorage: dom.window.localStorage,
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  getComputedStyle: dom.window.getComputedStyle,
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
  Worker: ReadyWorker,
  IS_REACT_ACT_ENVIRONMENT: true,
});

const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { GameProvider, useGameState } = await import('../src/ui/game/useGame');
const { DirectiveModal } = await import('../src/ui/screens/DirectiveModal');
const { NextWave } = await import('../src/ui/screens/deploy/NextWave');
const { LaunchCheck } = await import('../src/ui/screens/LaunchCheck');
const { WaveDetails } = await import('../src/ui/screens/WaveDetails');
const { newRun, VEHICLES } = await import('../src/sim/data');
const { directiveChoices, supplyGrantCash, contractCap } = await import('../src/sim/strategy');
const { afterDoor, doorWipe } = await import('../src/ui/kit/door');

const SAVE = 'balloon-arena-defense-v1';
let game: Game;

function makeVeh(kind: VehicleKind, id: number, placed = true): OwnedVehicle {
  return {
    id,
    kind,
    placed,
    x: 6 + id * 3,
    z: 6,
    rotation: 0,
    targeting: 'Nearest',
    spent: VEHICLES[kind].cost,
    upgrades: { attack: 0, speed: 0, traction: 0, unique: 0 },
  };
}

function Harness({ showNextWave = false }: { showNextWave?: boolean }) {
  game = useGameState();
  return (
    <GameProvider value={game}>
      {showNextWave && (
        <NextWave onAnswers={() => {}} onFollow={() => game.followAdvice()} />
      )}
      {game.dialogs.includes('directive') && <DirectiveModal />}
      {game.dialogs.includes('launch') && <LaunchCheck />}
      {game.dialogs.includes('details') && <WaveDetails />}
    </GameProvider>
  );
}

let root: ReturnType<typeof createRoot> | undefined;
async function open(run: Run, showNextWave = false) {
  await act(async () => root?.unmount());
  localStorage.clear();
  localStorage.setItem(SAVE, JSON.stringify(run));
  root = createRoot(document.getElementById('root')!);
  await act(async () => {
    root!.render(<Harness showNextWave={showNextWave} />);
    await new Promise((r) => setTimeout(r, 10));
  });
  await act(async () => game.play());
}
const doing = (action: () => void) => act(async () => action());

beforeEach(() => open(newRun('medium', 'barn')));
after(async () => {
  await act(async () => root?.unmount());
});

test('startRun rolls fresh seeds so consecutive runs diverge', async () => {
  await doing(() => game.startRun('medium', 'barn'));
  const firstSeed = game.run.seed;
  await doing(() => game.startRun('medium', 'barn'));
  const secondSeed = game.run.seed;
  assert.notEqual(firstSeed, secondSeed);
  assert.ok(firstSeed >= 10000 && secondSeed >= 10000);
});

test('DirectiveModal does not auto-open on loadRun, allows picking, inspecting, and Med/Hard supply grant', async () => {
  // Loading R5 directly must NOT auto-open directive modal
  await open(
    { ...newRun('medium', 'barn', 73429), round: 5, nextId: 10, fleet: [makeVeh('harvester', 1)] },
    true,
  );
  assert.equal(game.directiveDue, true);
  assert.deepEqual(game.dialogs, [], 'loadRun never auto-opens DirectiveModal');

  // NextWave shows Pick directive gold CTA
  const pickBtn = [...document.querySelectorAll('button')].find((b) =>
    /Pick directive/i.test(b.textContent ?? ''),
  );
  assert.ok(pickBtn, 'NextWave renders Pick directive button');
  await doing(() => pickBtn!.click());
  assert.ok(game.dialogs.includes('directive'));

  // DirectiveModal shows 3 choices and Decline for supply grant on Medium; autofocus stays on safe Inspect button
  const choices = directiveChoices(game.run);
  assert.equal(choices.length, 3);
  const autoFocused = document.querySelector('[role="dialog"] [data-autofocus]');
  assert.ok(
    autoFocused && /Inspect arena first/i.test(autoFocused.textContent ?? ''),
    'DirectiveModal autofocuses safe Inspect button instead of irreversible Choose button',
  );
  const declineBtn = [...document.querySelectorAll('button')].find((b) =>
    /Decline for \+\$/.test(b.textContent ?? ''),
  );
  assert.ok(declineBtn, 'Medium offers supply grant escape valve');

  // Inspect arena first closes modal while keeping directiveDue true
  const inspectBtn = [...document.querySelectorAll('button')].find((b) =>
    /Inspect arena first/i.test(b.textContent ?? ''),
  );
  assert.ok(inspectBtn);
  await doing(() => inspectBtn!.click());
  assert.equal(game.dialogs.includes('directive'), false);
  assert.equal(game.directiveDue, true);

  // Starting wave opens LaunchCheck prioritizing Pick directive
  await doing(() => game.start());
  assert.deepEqual(game.dialogs, ['launch']);
  const launchPick = [...document.querySelectorAll('[role="dialog"] button')].find((b) =>
    /Pick directive/i.test(b.textContent ?? ''),
  );
  assert.ok(launchPick);
  await doing(() => launchPick!.click());
  assert.deepEqual(game.dialogs, ['directive']);

  // Decline grants exact supply cash & clears directiveDue
  const cashBefore = game.run.cash;
  const declineNow = [...document.querySelectorAll('button')].find((b) =>
    /Decline for \+\$/.test(b.textContent ?? ''),
  )!;
  await doing(() => declineNow.click());
  assert.equal(game.run.cash, cashBefore + supplyGrantCash(5));
  assert.equal(game.run.skippedDirectives, 1);
  assert.equal(game.directiveDue, false);
  assert.deepEqual(game.dialogs, []);

  // Easy mode does NOT offer decline/skip and picking adopts the directive
  await open({
    ...newRun('easy', 'barn', 73429),
    round: 5,
    nextId: 10,
    fleet: [makeVeh('harvester', 1)],
  });
  await doing(() => game.openDialog('directive'));
  assert.equal(
    [...document.querySelectorAll('button')].some((b) => /Decline for/i.test(b.textContent ?? '')),
    false,
    'Easy has no decline/skip option',
  );
  const easyChoices = directiveChoices(game.run);
  await doing(() => game.pickDirective(easyChoices[0]));
  assert.deepEqual(game.run.directives, [easyChoices[0]]);
  assert.equal(game.directiveDue, false);
});

test('toggling contracts updates forecast live and compact_crew suppresses unwanted parked + auto-clears on sell', async () => {
  const cap = contractCap('medium', 12); // 3
  const fleet = [
    makeVeh('harvester', 1, true),
    makeVeh('sprayer', 2, true),
    makeVeh('excavator', 3, true),
    makeVeh('crane', 4, false),
  ];
  await open(
    {
      ...newRun('medium', 'barn', 73429),
      round: 12,
      cash: 1000,
      nextId: 10,
      directives: ['lean_fleet'],
      fleet,
    },
    true,
  );
  const standardTotal = game.briefing.total;
  await doing(() => game.setContract('hazard_pay'));
  assert.ok(game.briefing.total > standardTotal, 'hazard_pay increases forecasted balloons live');

  // Switch to compact_crew: 3 deployed, 1 parked -> unwanted is empty, setup() does not pick up parked vehicle
  await doing(() => game.setContract('compact_crew'));
  assert.equal(game.deployed.length, cap);
  assert.equal(game.unwanted.length, 0);
  assert.equal(game.overCap, 0);
  await doing(() => game.setup());
  assert.equal(game.placing, null, 'setup does not force auto-pickup at compact_crew cap');

  // Opening WaveDetails renders cleanly with archetype, conditions, contract, and directives
  await doing(() => game.openDialog('details'));
  assert.ok(document.body.textContent?.includes('Skeleton Crew'));
  assert.ok(document.body.textContent?.includes('Lean Crew'));
  await doing(() => game.closeDialog());

  // Selling the parked 4th vehicle in garage drops fleet to cap and auto-clears compact_crew
  await doing(() => game.openGarage('upgrades', 4));
  await doing(() => game.sell());
  assert.equal(game.run.fleet.length, cap);
  assert.equal(game.run.contract, undefined, 'selling down to cap auto-clears compact_crew');

  // Unoffered contract cannot be armed via setContract
  await doing(() => game.setContract('recovery_order'));
  assert.equal(game.run.contract, undefined, 'unoffered recovery_order rejected at full lives');
});

test('double-invoking pickDirective or skipDirective in one tick never duplicates directive or grant', async () => {
  await open({
    ...newRun('medium', 'barn', 73429),
    round: 5,
    nextId: 10,
    fleet: [makeVeh('harvester', 1)],
  });
  const first = directiveChoices(game.run)[0];
  await doing(() => {
    game.pickDirective(first);
    game.pickDirective(first);
  });
  assert.deepEqual(game.run.directives, [first]);

  await open({
    ...newRun('medium', 'barn', 73429),
    round: 5,
    nextId: 10,
    fleet: [makeVeh('harvester', 1)],
  });
  const cashBefore = game.run.cash;
  await doing(() => {
    game.skipDirective();
    game.skipDirective();
  });
  assert.equal(game.run.skippedDirectives, 1);
  assert.equal(game.run.cash, cashBefore + supplyGrantCash(5));
});

test('F2: overlapping doorWipe calls during closing still resolve afterDoor()', async () => {
  let swaps = 0;
  const origAnimate = HTMLElement.prototype.animate;
  HTMLElement.prototype.animate = (() => ({ finished: Promise.resolve() })) as never;
  try {
    const first = doorWipe(() => {
      swaps++;
    }, 'Garage');
    // Second call joins while door is closing
    const second = doorWipe(() => {
      swaps++;
    }, 'Arena');
    const after = afterDoor();
    const resolved = await Promise.race([
      after.then(() => true),
      new Promise<boolean>((r) => setTimeout(() => r(false), 1500)),
    ]);
    await Promise.all([first, second]);
    assert.equal(resolved, true, 'afterDoor() must resolve after overlapping doorWipe() calls');
    assert.equal(swaps, 2);
  } finally {
    HTMLElement.prototype.animate = origAnimate;
  }
});
