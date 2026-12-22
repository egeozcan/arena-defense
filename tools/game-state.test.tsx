/** @jsxRuntime automatic */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import type { Game } from '../src/ui/game/useGame';
import type { Run } from '../src/sim/data';

const dom = new JSDOM('<!doctype html><div id="root"></div>', {
  pretendToBeVisual: true,
  url: 'http://localhost/',
});
// The simulation itself has its own tests; here the worker only has to say that it is ready.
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
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
  Worker: ReadyWorker,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { useGameState } = await import('../src/ui/game/useGame');
const { newRun } = await import('../src/sim/data');

const SAVE = 'balloon-arena-defense-v1';
let game: Game;
function Probe() {
  game = useGameState();
  return null;
}
let root: ReturnType<typeof createRoot> | undefined;
async function open(run: Run) {
  await act(async () => root?.unmount());
  localStorage.clear();
  localStorage.setItem(SAVE, JSON.stringify(run));
  root = createRoot(document.getElementById('root')!);
  await act(async () => {
    root!.render(<Probe />);
    await new Promise((r) => setTimeout(r, 5));
  });
  await act(async () => game.play());
}
const doing = (action: () => void) => act(async () => action());
const saved = () => JSON.parse(localStorage.getItem(SAVE)!) as Run;
/** A free spot for a harvester in the barn of round 1. */
async function park() {
  for (let x = 6; x < 40 && game.placing !== null; x += 4)
    for (let z = 6; z < 30 && game.placing !== null; z += 4) await doing(() => game.place(x, z));
}

beforeEach(() => open(newRun('easy', 'barn')));

test('a vehicle from the dock is only paid for when it lands on the floor', async () => {
  const cash = game.run.cash;
  await doing(() => game.dock('harvester'));
  assert.equal(game.placing, game.order?.id);
  assert.equal(game.run.cash, cash);
  assert.equal(saved().fleet.length, 0);
  await doing(() => game.cancelPlacing());
  assert.equal(game.run.cash, cash, 'cancelling costs nothing');
  assert.equal(game.order, null);

  await doing(() => game.dock('harvester'));
  const cost = game.order!.spent;
  await park();
  assert.equal(game.run.fleet.length, 1);
  assert.ok(game.run.fleet[0].placed);
  assert.equal(game.run.cash, cash - cost);
  assert.equal(game.order, null);
});

test('the dock deploys a waiting vehicle of that kind before it sells another', async () => {
  await doing(() => game.buy('harvester'));
  const { cash, fleet } = game.run;
  await doing(() => game.dock('harvester'));
  assert.equal(game.order, null);
  assert.equal(game.placing, fleet[0].id);
  await park();
  assert.equal(game.run.cash, cash);
  assert.equal(game.run.fleet.length, 1);
});

test('a purchase that is out of reach is refused with the shortfall', async () => {
  await doing(() => game.buy('harvester'));
  await doing(() => game.buy('crane', true));
  assert.equal(game.order, null);
  assert.ok(game.notice?.bad);
  assert.match(game.notice!.text, /costs \$\d+ more than you have/);
});

test('the launch check asks once about the same gap, then the wave starts', async () => {
  await open({ ...newRun('easy', 'barn'), round: 9, cash: 0, seed: 73429 });
  await open({ ...game.run, cash: 1000 });
  await doing(() => game.dock('harvester'));
  await park();
  assert.ok(game.briefing.gaps.length, 'high-flyers are out of reach of a harvester');
  await doing(() => game.start());
  assert.deepEqual(game.dialogs, ['launch']);
  await doing(() => game.closeDialog());
  assert.ok(game.launchSeen);
  assert.equal(game.phase, 'setup');
  await doing(() => game.start());
  assert.equal(game.phase, 'countdown');
});

test('leaving during the countdown gives back the run from before the wave', async () => {
  await doing(() => game.dock('harvester'));
  await park();
  const before = game.run;
  await doing(() => game.start(true));
  await doing(() => game.quit());
  assert.equal(game.screen, 'title');
  assert.deepEqual(game.run, before);
  assert.ok(game.hasRun);
});

test('Esc during the countdown goes back to deployment with nothing lost', async () => {
  await doing(() => game.dock('harvester'));
  await park();
  const before = game.run;
  await doing(() => game.start(true));
  assert.equal(game.phase, 'countdown');
  await doing(() => {
    window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
  });
  assert.equal(game.phase, 'setup');
  assert.equal(game.sim, null);
  assert.deepEqual(game.run, before);
});

test('a new run on the same arena starts its totals from zero', async () => {
  const old = { run: '73429-barn-easy', round: 12, pops: 900, rushes: 9, bestStreak: 80 };
  localStorage.setItem('balloon-arena-run-stats-v1', JSON.stringify({ ...old, vehicles: {} }));
  await doing(() => game.startRun('easy', 'barn'));
  assert.equal(game.stats.pops, 0);
  assert.equal(game.stats.round, 0);
  assert.equal(JSON.parse(localStorage.getItem('balloon-arena-run-stats-v1')!).pops, 0);
});

test('the vehicle under the pointer is forgotten when the screen changes', async () => {
  await doing(() => game.setHovered(7));
  await doing(() => game.openGarage());
  assert.equal(game.hovered, null);
});

test('a vehicle turns freely in the hand, and cancelling the move undoes the turn', async () => {
  await doing(() => game.dock('harvester'));
  await park();
  const before = game.run.fleet[0];
  await doing(() => game.setSelected(before.id));
  await doing(() => game.moveVehicle());
  await doing(() => game.rotateVehicle());
  assert.notEqual(game.inHand!.rotation, before.rotation);
  await doing(() => game.cancelPlacing());
  assert.deepEqual(game.run.fleet[0], before);

  // Against the wall a quarter turn does not fit, but in the hand it is nowhere yet.
  const crane = { ...before, kind: 'crane' as const, x: 0, z: 0 };
  await open({ ...game.run, fleet: [crane] });
  await doing(() => game.setSelected(crane.id));
  await doing(() => game.moveVehicle());
  await doing(() => game.rotateVehicle());
  const { rotation } = game.inHand!;
  assert.notEqual(rotation, crane.rotation);
  await park();
  assert.equal(game.run.fleet[0].rotation, rotation, 'it lands the way it was held');
});

test('clicking another vehicle while one is on the pointer keeps it there', async () => {
  await doing(() => game.dock('harvester'));
  await park();
  const [owned] = game.run.fleet;
  await open({ ...game.run, cash: 1000 });
  await doing(() => game.dock('excavator'));
  const { order } = game;
  await doing(() => game.vehicleClick(owned.id));
  assert.equal(game.order, order);
  assert.equal(game.placing, order!.id);
});

test('without a wave to start, the end of the countdown changes nothing', async () => {
  await doing(() => game.dock('harvester'));
  await park();
  await doing(() => game.start(true));
  // Esc and the last tick in one go: the tick's own effect is still on its way.
  await act(async () => {
    game.cancelCountdown();
    await new Promise((r) => setTimeout(r, 1200));
  });
  assert.equal(game.phase, 'setup');
  assert.equal(game.sim, null);
});
