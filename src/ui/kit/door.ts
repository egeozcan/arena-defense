import { flushSync } from 'react-dom';
import { playUi } from '../sound';
import { calm, play, spawn } from './motion';

/** Milliseconds. Together under 700, unless the next scene itself needs longer to appear. */
export const DOOR = { close: 250, shut: 90, open: 300 };

const PARTS = `
  <i class="door-curtain">
    <i class="door-paint"><i class="door-star"></i><i class="door-sign display"></i></i>
    <i class="door-slats"></i>
    <i class="door-light"></i>
    <i class="door-wave"></i>
    <i class="door-foot"><i class="door-grip"></i><i class="door-tape"></i><i class="door-grip"></i></i>
    <i class="door-shade"></i>
  </i>
  <i class="door-rail is-left"></i>
  <i class="door-rail is-right"></i>
  <i class="door-box"><i class="door-lamp"></i><i class="door-lamp"></i></i>`;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** Two frames, so that whatever `swap` mounted has been drawn. Hidden tabs get no frames. */
const drawn = () =>
  Promise.race([
    new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ),
    wait(500),
  ]);

let door: HTMLElement | null = null;
let waiting: (() => void)[] = [];
let shut: Promise<void> = Promise.resolve();
let activeWipe: Promise<void> = Promise.resolve();

/** Resolves once any in-flight roller-door transition has finished (or immediately if none). */
export function afterDoor(): Promise<void> {
  return door ? activeWipe : Promise.resolve();
}

function release() {
  const swaps = waiting;
  waiting = [];
  if (swaps.length) flushSync(() => swaps.forEach((swap) => swap()));
}
function dust(on: HTMLElement) {
  const count = 18;
  for (let i = 0; i < count; i++) {
    const puff = spawn(`door-dust ${i % 2 ? 'is-near' : ''}`, on);
    const x = ((i + 0.5) / count) * 100;
    puff.style.left = `${x}%`;
    const drift = (x - 50) * 0.08 + ((i % 3) - 1) * 1.6;
    const size = 0.8 + ((i * 7) % 5) * 0.16;
    // Solid like the smoke of a cartoon: it shrinks away and never goes glassy.
    void play(
      puff,
      [
        { transform: `translate(-50%, 45%) scale(${size * 0.3})`, opacity: 0 },
        { transform: `translate(-50%, 30%) scale(${size * 0.6})`, opacity: 1, offset: 0.04 },
        {
          transform: `translate(calc(-50% + ${drift}rem), -12%) scale(${size * 1.1})`,
          opacity: 1,
          offset: 0.36,
          easing: 'ease-in',
        },
        {
          transform: `translate(calc(-50% + ${drift * 1.8}rem), -34%) scale(0)`,
          opacity: 1,
        },
      ],
      { duration: 380 + (i % 4) * 30, delay: DOOR.close - 8, easing: 'ease-out' },
    ).then(() => puff.remove());
  }
}

/**
 * The workshop's roller door between arena and garage. It drops, `swap` changes the scene behind it,
 * and it rolls up again: `doorWipe(() => setPhase('garage'), 'Garage')`. Keys and clicks work all the
 * while. A second call while it is closing joins the first; one while it is opening swaps at once.
 */
export async function doorWipe(swap: () => void, sign = 'Garage'): Promise<void> {
  if (calm()) {
    swap();
    const veil = spawn('door-veil');
    await play(veil, [{ opacity: 1 }, { opacity: 0 }], { duration: 100 });
    veil.remove();
    return;
  }
  if (door) {
    if (door.dataset.state === 'opening') return swap();
    let doneWipe!: () => void;
  activeWipe = new Promise<void>((resolve) => {
    doneWipe = resolve;
  });
  waiting.push(swap);
    return shut;
  }
  let doneWipe!: () => void;
  activeWipe = new Promise<void>((resolve) => {
    doneWipe = resolve;
  });
  waiting.push(swap);
  const el = (door = spawn('door'));
  el.dataset.state = 'closing';
  el.innerHTML = PARTS;
  const part = (name: string) => el.querySelector<HTMLElement>(`.door-${name}`)!;
  part('sign').textContent = sign;
  const curtain = part('curtain');
  // Everything is handed over in one go, so a busy page cannot make the impact late.
  const frame = { duration: 130, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.1)' };
  void play(part('box'), [{ transform: 'translateY(-110%)' }, { transform: 'none' }], frame);
  void play(
    el.querySelector('.is-left')!,
    [{ transform: 'translateX(-110%)' }, { transform: 'none' }],
    frame,
  );
  void play(
    el.querySelector('.is-right')!,
    [{ transform: 'translateX(110%)' }, { transform: 'none' }],
    frame,
  );
  const total = DOOR.close + 90;
  const hit = DOOR.close / total;
  void play(
    curtain,
    [
      { transform: 'translateY(-104%)', easing: 'cubic-bezier(0.45, 0.05, 0.9, 0.7)' },
      { transform: 'translateY(0)', offset: hit, easing: 'ease-out' },
      { transform: 'translateY(-1.1%)', offset: hit + (1 - hit) * 0.45, easing: 'ease-in' },
      { transform: 'translateY(0)' },
    ],
    { duration: total },
  );
  void play(
    part('wave'),
    [
      { transform: 'translateY(100vh)', opacity: 0 },
      { transform: 'translateY(74vh)', opacity: 0.9, offset: 0.2 },
      { transform: 'translateY(-30vh)', opacity: 0 },
    ],
    { duration: 200, delay: DOOR.close, easing: 'ease-out', fill: 'both' },
  );
  dust(el);
  shut = wait(DOOR.close);
  await shut;
  playUi('place');
  release();
  await Promise.all([drawn(), wait(DOOR.shut)]);
  release();
  el.dataset.state = 'opening';
  const away = { duration: DOOR.open, easing: 'ease-in' } as const;
  void play(
    part('box'),
    [{ transform: 'none' }, { transform: 'none', offset: 0.7 }, { transform: 'translateY(-110%)' }],
    away,
  );
  for (const [side, x] of [
    ['.is-left', '-110%'],
    ['.is-right', '110%'],
  ])
    void play(
      el.querySelector(side)!,
      [
        { transform: 'none' },
        { transform: 'none', offset: 0.7 },
        { transform: `translateX(${x})` },
      ],
      away,
    );
  await play(
    curtain,
    [
      { transform: 'translateY(0)', easing: 'ease-out' },
      { transform: 'translateY(0.9%)', offset: 0.14, easing: 'cubic-bezier(0.5, 0, 0.4, 1)' },
      { transform: 'translateY(-106%)' },
    ],
    { duration: DOOR.open },
  );
  el.remove();
  door = null;
  doneWipe();
}
