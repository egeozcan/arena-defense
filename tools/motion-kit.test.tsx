/** @jsxRuntime automatic */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { coinCount, coinPath, shares } from '../src/ui/kit/coin-path';
import { confettiAt, confettiPieces } from '../src/ui/kit/confetti-path';
import { arrivalPose, Arrivals, FALL, HEIGHT, LASTS } from '../src/render/arrival';
import type { OwnedVehicle } from '../src/sim/data';

const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  requestAnimationFrame: (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 4),
  cancelAnimationFrame: (id: number) => clearTimeout(id),
  IS_REACT_ACT_ENVIRONMENT: true,
});
dom.window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never;
const { act, useState } = await import('react');
const { createRoot } = await import('react-dom/client');
const { doorWipe, DOOR } = await import('../src/ui/kit/door');
const { flyCoins, useCashInFlight } = await import('../src/ui/kit/coins');
const { updateSettings } = await import('../src/ui/logic/settings');
const { CountUp } = await import('../src/ui/kit/ResultPlate');
const { Screen } = await import('../src/ui/kit/Screen');

beforeEach(() => {
  document.documentElement.dataset.motion = 'full';
});

test('coins leave the source, reach the target and share out the whole amount', () => {
  for (const amount of [1, 7, 292, 1234, 99999]) {
    const coins = coinCount(amount);
    assert.ok(coins >= 3 && coins <= 12);
    assert.equal(
      shares(amount, coins).reduce((a, b) => a + b, 0),
      amount,
    );
  }
  for (const from of [
    { x: 800, y: 700 },
    { x: 180, y: 48 },
  ]) {
    const path = coinPath(from, { x: 400, y: 300 }, 2, 8);
    assert.deepEqual([path[0].x, path[0].y], [from.x, from.y]);
    assert.ok(Math.hypot(path.at(-1)!.x - 400, path.at(-1)!.y - 300) < 0.01);
    assert.ok(
      path.every((p) => p.y > 0),
      'never above the screen',
    );
    assert.ok(path.slice(2).every((p, i) => Math.abs(p.angle - path[i + 1].angle) <= Math.PI));
  }
});

test('confetti is the same every time, starts off screen and is falling at the end', () => {
  const paper = confettiPieces(40, 16 / 9);
  assert.deepEqual(paper, confettiPieces(40, 16 / 9));
  for (const p of paper) {
    const first = confettiAt(p, 0).x;
    assert.ok(first < 0.03 || first > 16 / 9 - 0.03);
    assert.ok(confettiAt(p, 3.4).y > confettiAt(p, 3).y);
  }
});

test('a dropped vehicle falls, squashes and stands exactly at rest', () => {
  assert.equal(arrivalPose(0).height, HEIGHT);
  assert.ok(arrivalPose(FALL - 0.01).tall > 1.1);
  assert.ok(arrivalPose(FALL).tall < 0.75);
  assert.deepEqual(arrivalPose(LASTS), { height: 0, tall: 1, rock: 0 });
  assert.deepEqual(arrivalPose(Infinity), { height: 0, tall: 1, rock: 0 });
});

test('only a vehicle the player has just put down drops', () => {
  const v = (id: number, x: number, placed = true) =>
    ({ id, x, z: 5, placed, kind: 'harvester', rotation: 0 }) as OwnedVehicle;
  const arrivals = new Arrivals();
  arrivals.note([v(1, 4)], true);
  assert.equal(arrivals.live.size, 0, 'a loaded run stands already');
  arrivals.note([v(1, 4), v(2, 9)], true);
  assert.deepEqual([...arrivals.live.keys()], [2]);
  arrivals.step(LASTS + 0.01);
  assert.equal(arrivals.live.size, 0);
  arrivals.note([v(1, 6), v(2, 9)], true);
  assert.deepEqual([...arrivals.live.keys()], [1], 'moved');
  arrivals.note([v(1, 6, false), v(2, 9)], true);
  assert.equal(arrivals.live.size, 0, 'recalled');
  arrivals.note([v(1, 8), v(2, 12)], false);
  arrivals.note([v(1, 8), v(2, 12)], true);
  assert.equal(arrivals.live.size, 0, 'moved between rounds');
});

test('the door swaps once while shut, in time, and leaves nothing behind', async () => {
  let swaps = 0;
  const begin = performance.now();
  const first = doorWipe(() => swaps++);
  const second = doorWipe(() => swaps++);
  assert.equal(document.querySelectorAll('.door').length, 1);
  assert.equal(swaps, 0);
  await Promise.all([first, second]);
  assert.equal(swaps, 2);
  assert.equal(document.querySelector('.door'), null);
  assert.ok(performance.now() - begin < 700);
  assert.ok(DOOR.close + DOOR.shut + DOOR.open < 700);
});

test('reduced motion swaps at once', async () => {
  document.documentElement.dataset.motion = 'reduced';
  let swapped = false;
  const done = doorWipe(() => (swapped = true));
  assert.equal(swapped, true);
  await done;
  assert.equal(document.querySelector('.fx-layer')?.childElementCount, 0);
});

test('the cash plate holds money back until its coins land, and lets go when there is no plate', async () => {
  let shown = -1;
  function Cash() {
    shown = useCashInFlight();
    return null;
  }
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Cash />));
  await act(async () => void flyCoins(() => null, 292, { delay: 20 }));
  assert.equal(shown, 292);
  await act(async () => void (await new Promise((r) => setTimeout(r, 40))));
  assert.equal(shown, 0);
  await act(async () => root.unmount());
});

test('a leaving screen drops a copy nothing can press, without the parts the next one keeps', async () => {
  let go = () => {};
  function App() {
    const [next, setNext] = useState(false);
    go = () => setNext(true);
    return next ? (
      <Screen key="b" className="b">
        <div className="from-top" data-keep="cash" />
      </Screen>
    ) : (
      <Screen key="a" className="a">
        <div className="from-top" data-keep="cash" />
        <button id="start" data-hotkey="enter" className="from-bottom" />
      </Screen>
    );
  }
  dom.window.Element.prototype.animate = (() => ({ finished: Promise.resolve() })) as never;
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<App />));
  await act(async () => go());
  const ghost = document.querySelector('.screen.a.is-leaving')!;
  assert.ok(ghost);
  assert.equal(ghost.querySelector('[data-hotkey], [id], [data-keep]'), null);
  assert.ok(document.querySelector('.b [data-kept]'));
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(document.querySelector('.is-leaving'), null);
  await act(async () => root.unmount());
});

test('result numbers count from zero, but stand at their final value in reduced motion', async () => {
  for (const [motion, first] of [
    ['full', '$0'],
    ['reduced', '$292'],
  ] as const) {
    updateSettings({ motion });
    const root = createRoot(document.getElementById('root')!);
    await act(async () => root.render(<CountUp value={292} prefix="$" delay={500} />));
    assert.equal(document.querySelector('.count-up [aria-hidden]')!.textContent, first, motion);
    await act(async () => root.unmount());
  }
});
