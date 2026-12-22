import { useSyncExternalStore } from 'react';
import { playUi } from '../sound';
import { coinCount, coinPath, shares } from './coin-path';
import { bump, calm, play, pointOf, spawn, type Spot } from './motion';

let held = 0;
const listeners = new Set<() => void>();
function hold(change: number) {
  held += change;
  listeners.forEach((l) => l());
}
/**
 * Money that is still in the air. The run owns it already; the cash plate shows the balance minus
 * this, so that it rises when the coins land and not before.
 */
export function useCashInFlight() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => held,
    () => 0,
  );
}

const FLIGHT = 640;
const STAGGER = 38;

function plate() {
  return document.querySelector<HTMLElement>('[data-cash]');
}
function money(amount: number) {
  return `$${Math.abs(amount).toLocaleString('en-US')}`;
}
/** A flash with short rays where a coin arrives. */
function glint(at: { x: number; y: number }, big: boolean) {
  const el = spawn('coin-glint');
  el.style.left = `${at.x}px`;
  el.style.top = `${at.y}px`;
  void play(
    el,
    [
      { transform: `scale(0.3) rotate(0deg)`, opacity: 1 },
      { transform: `scale(${big ? 1.5 : 0.9}) rotate(24deg)`, opacity: 0.9, offset: 0.45 },
      { transform: `scale(${big ? 1.9 : 1.1}) rotate(36deg)`, opacity: 0 },
    ],
    { duration: big ? 300 : 200, easing: 'ease-out' },
  ).then(() => el.remove());
}
/** "+$443" or "−$340" by the plate: up from below for a gain, dropping away for a price. */
function tag(text: string, gain: boolean, delay: number) {
  const box = plate()?.getBoundingClientRect();
  if (!box) return;
  const el = spawn(`coin-tag display num ${gain ? 'is-gain' : 'is-price'}`);
  el.textContent = text;
  el.style.left = `${box.left + box.width / 2}px`;
  el.style.top = `${box.bottom + 14}px`;
  void play(
    el,
    [
      { transform: 'translate(-50%, -60%) scale(0.5)', opacity: 0 },
      { transform: 'translate(-50%, 0) scale(1.25, 0.85)', opacity: 1, offset: 0.12 },
      { transform: 'translate(-50%, 0) scale(1)', opacity: 1, offset: 0.24 },
      { transform: 'translate(-50%, 10%) scale(1)', opacity: 1, offset: 0.72 },
      { transform: `translate(-50%, ${gain ? -60 : 90}%) scale(0.8)`, opacity: 0 },
    ],
    { duration: 900, delay, easing: 'ease-out' },
  ).then(() => el.remove());
}

async function throwCoins(
  from: { x: number; y: number },
  to: { x: number; y: number },
  coins: number,
  landed: (coin: number) => void,
) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  await Promise.all(
    Array.from({ length: coins }, async (_, i) => {
      const path = coinPath(from, to, i, coins, rem);
      const coin = spawn('coin');
      const tail = spawn('coin-tail', coin);
      spawn('coin-edge', coin);
      const face = spawn('coin-face', coin);
      face.textContent = '$';
      const time = { duration: FLIGHT, delay: i * STAGGER };
      const turns = 2 + (i % 2);
      void play(
        tail,
        path.map((p, k) => ({
          transform: `rotate(${p.angle}rad) scaleX(${Math.min(1.6, p.speed / (rem * 1.8))})`,
          opacity: k > 1 ? 0.95 : 0,
        })),
        time,
      );
      void play(
        face,
        path.map((_, k) => ({
          transform: `scaleX(${Math.max(0.12, Math.abs(Math.cos((k / (path.length - 1)) * turns * Math.PI)))})`,
        })),
        time,
      );
      await play(
        coin,
        path.map((p, k) => {
          const t = k / (path.length - 1);
          const scale = t < 0.2 ? 0.4 + t * 4 : t > 0.8 ? 1.2 - (t - 0.8) * 1.6 : 1.2;
          return {
            transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${scale.toFixed(3)})`,
            opacity: k ? 1 : 0,
          };
        }),
        time,
      );
      coin.remove();
      landed(i);
    }),
  );
}

/**
 * Money comes in: coins jump out of `from` and arc to the cash plate, which jumps and counts up as
 * each one lands. Call it in the handler that adds the money to the run. The run never waits; the
 * plate just keeps showing the old balance until the coins are there.
 */
export async function flyCoins(
  /** A function is asked when the coins leave, for a place that is not on the screen yet. */
  from: Spot | (() => Spot | null | undefined),
  amount: number,
  {
    delay = 0,
    quiet = false,
  }: {
    /** Milliseconds before the coins leave. */
    delay?: number;
    /** Leaves out the "+$443" under the plate, for when the sum is already on the screen. */
    quiet?: boolean;
  } = {},
) {
  if (calm() || amount <= 0) return;
  hold(amount);
  if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
  const source = typeof from === 'function' ? from() : from;
  const target = plate();
  // The player has moved on. Nothing to show, and the balance is simply right again.
  if (!source || !target) return hold(-amount);
  const to = pointOf(target.querySelector('.icon') ?? target);
  const coins = coinCount(amount);
  const parts = shares(amount, coins);
  if (!quiet) tag(`+${money(amount)}`, true, FLIGHT);
  await throwCoins(pointOf(source), to, coins, (coin) => {
    hold(-parts[coin]);
    playUi('coin');
    const last = coin === coins - 1;
    bump(plate(), last ? 1.5 : 0.9);
    glint(to, last);
  });
}

/** Money goes out: the price drops from the cash plate and coins arc to what was bought. */
export async function payCoins(to: Spot, amount: number) {
  const source = plate();
  if (calm() || !source || amount <= 0) return;
  const target = pointOf(to);
  bump(source, 1.3);
  tag(`−${money(amount)}`, false, 0);
  await throwCoins(
    pointOf(source.querySelector('.icon') ?? source),
    target,
    Math.min(8, coinCount(amount)),
    () => glint(target, false),
  );
}
