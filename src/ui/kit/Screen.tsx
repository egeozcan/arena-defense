import { useLayoutEffect, useRef, type HTMLAttributes } from 'react';
import { calm } from './motion';

const OUT = 180;

/** Parts the last screen left standing for the next one, by their data-keep name. */
let kept = new Set<string>();

/**
 * The root of a screen. When it goes, a lifeless copy of its panels slides back to the edges they
 * came from while the next screen is already live, so leaving never holds up the player. Panels are
 * the elements with a from-left, from-right, from-top or from-bottom class. A part with the same
 * `data-keep` name on both screens, such as the cash plate, neither leaves nor comes in: it stays.
 */
export function Screen({
  className = '',
  leave = true,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  /** Off when something else hides the change, such as the garage door. */
  leave?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const leaves = useRef(leave);
  leaves.current = leave;
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    for (const el of node.querySelectorAll<HTMLElement>('[data-keep]'))
      if (kept.has(el.dataset.keep!)) el.dataset.kept = '';
    return () => {
      const parts = [...node.querySelectorAll<HTMLElement>('[data-keep]')];
      const names = (kept = new Set(parts.map((el) => el.dataset.keep!)));
      // The next screen appears in the same commit or not at all.
      setTimeout(() => {
        if (kept === names) kept = new Set();
      }, 0);
      if (!leaves.current || calm() || !node.parentElement || !node.animate) return;
      const ghost = node.cloneNode(true) as HTMLElement;
      ghost.classList.add('is-leaving');
      ghost.inert = true;
      ghost.setAttribute('aria-hidden', 'true');
      // Nothing may find the copy: not a hotkey, not a label, not the cash plate.
      for (const el of ghost.querySelectorAll<HTMLElement>(
        '[id], [data-hotkey], [data-also-key], [data-cash]',
      )) {
        el.removeAttribute('id');
        delete el.dataset.hotkey;
        delete el.dataset.alsoKey;
        delete el.dataset.cash;
      }
      node.parentElement.insertBefore(ghost, node);
      // By now the next screen is there, so what it kept can go from the copy.
      queueMicrotask(() => {
        for (const el of document.querySelectorAll<HTMLElement>('[data-kept]'))
          ghost.querySelector(`[data-keep="${el.dataset.keep}"]`)?.remove();
      });
      setTimeout(() => ghost.remove(), OUT);
    };
  }, []);
  return <div ref={box} className={`screen ${className}`} {...rest} />;
}
