/** @jsxRuntime automatic */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import type { Game } from '../src/ui/game/useGame';

const dom = new JSDOM('<!doctype html><div id="root"></div>', {
  pretendToBeVisual: true,
  url: 'http://localhost/',
});
dom.window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never;
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  localStorage: dom.window.localStorage,
  HTMLElement: dom.window.HTMLElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { GameProvider } = await import('../src/ui/game/useGame');
const { hotkeyOwner } = await import('../src/ui/kit/hotkeys');
const { newRun } = await import('../src/sim/data');
const { NewRun } = await import('../src/ui/screens/NewRun');
const { Pause } = await import('../src/ui/screens/Pause');
const { Quit } = await import('../src/ui/screens/Quit');
const { savedRun } = await import('../src/ui/screens/menus/run-line');

const run = { ...newRun('easy', 'barn'), round: 9 };
let calls: unknown[][] = [];
let root: ReturnType<typeof createRoot> | undefined;
/** Shows a screen on top of a game that only writes down what it is asked to do. */
async function show(Screen: () => React.ReactNode, state: Partial<Game> = {}) {
  await act(async () => root?.unmount());
  calls = [];
  const note =
    (name: string) =>
    (...args: unknown[]) =>
      void calls.push([name, ...args.filter((a) => typeof a === 'string')]);
  const game = {
    run,
    phase: 'round',
    active: true,
    driverId: null,
    lastWave: false,
    hasRun: true,
    newArena: 'barn',
    newMode: 'easy',
    ...Object.fromEntries(
      ['resume', 'openDialog', 'closeDialog', 'quit', 'startRun', 'setNewArena', 'setNewMode'].map(
        (name) => [name, note(name)],
      ),
    ),
    ...state,
  } as unknown as Game;
  root = createRoot(document.getElementById('root')!);
  await act(async () =>
    root!.render(
      <GameProvider value={game}>
        <Screen />
      </GameProvider>,
    ),
  );
}
const button = (text: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent!.startsWith(text))!;
const click = (el: HTMLElement, detail = 0) =>
  act(async () => {
    if (detail) el.focus();
    el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, detail }));
  });
// Names, not elements: printing a whole page in a failed comparison takes all the memory there is.
const name = (el: Element | null) =>
  el &&
  (el.getAttribute('aria-label') ?? el.querySelector('.key-label')?.textContent ?? el.tagName);
const focused = () => name(document.activeElement);
const enter = () => name(hotkeyOwner('Enter'));
const heading = () => document.querySelector('[role="dialog"]')!.getAttribute('aria-label');

beforeEach(() => show(Pause));

test('the pause menu opens with the focus on Resume, which owns Enter', async () => {
  assert.equal(heading(), 'Paused');
  assert.equal(focused(), 'Resume');
  assert.equal(enter(), 'Resume');
  await click(hotkeyOwner('Enter')!);
  assert.deepEqual(calls, [['resume']]);
});

test('Escape resumes', async () => {
  await click(hotkeyOwner('Escape')!);
  assert.deepEqual(calls, [['resume']]);
});

test('Quit asks first while a wave is running, and only then', async () => {
  await click(button('Quit to title'));
  assert.deepEqual(calls, [['openDialog', 'quit']]);
  await show(Pause, { phase: 'countdown', active: false });
  await click(button('Quit to title'));
  assert.deepEqual(calls, [['openDialog', 'quit']]);
  await show(Pause, { phase: 'setup', active: false });
  assert.equal(heading(), 'Menu');
  assert.equal(enter(), 'Back');
  await click(button('Quit to title'));
  assert.deepEqual(calls, [['quit']]);
});

test('a mouse click on Settings leaves Enter to Resume when the player comes back', async () => {
  await click(button('Settings'), 1);
  assert.deepEqual(calls, [['openDialog', 'settings']]);
  assert.equal(focused(), 'Paused');
});

test('in the quit dialog Enter keeps playing', async () => {
  await show(Quit);
  assert.equal(focused(), 'Keep playing');
  assert.equal(enter(), 'Keep playing');
  await click(button('Quit to title'));
  assert.deepEqual(calls, [['quit']]);
});

test('Enter starts a new run, but never replaces a saved one', async () => {
  await show(NewRun);
  assert.equal(enter(), null);
  assert.notEqual(focused(), 'Replace and start');
  assert.match(document.body.textContent!, /replaces your saved run: round 9 of 20, Barn, Easy/);
  await click(button('Replace and start'));
  assert.deepEqual(calls, [['startRun', 'easy', 'barn']]);
  await show(NewRun, { hasRun: false });
  assert.equal(focused(), 'Start');
  assert.equal(enter(), 'Start');
});

test('the run that goes is named as it is saved, after a win too', () => {
  const won = { run: { ...run, round: 20 }, phase: 'victory', lastWave: true } as const;
  assert.deepEqual(savedRun(won), { ...run, round: 21, freeplay: true });
  const lost = { run: { ...run, lives: 0 }, phase: 'summary', lastWave: false } as const;
  assert.equal(savedRun(lost).round, 9);
});
