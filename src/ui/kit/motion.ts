/** Shared by every moving piece of the kit. Only transform and opacity move, and nothing waits. */

/** True when the player asked for calm visuals. The shell mirrors the setting onto <html>. */
export function calm() {
  return typeof document !== 'undefined' && document.documentElement.dataset.motion === 'reduced';
}

/** A place on the screen: CSS pixels, or the middle of an element. */
export type Spot = { x: number; y: number } | Element;
export function pointOf(spot: Spot) {
  if (!('getBoundingClientRect' in spot)) return spot;
  const box = spot.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** Adds an element for the length of an effect, on a layer above the screens that ignores clicks. */
export function spawn(className: string, parent?: Element) {
  let layer = parent;
  if (!layer) {
    layer = document.querySelector('.fx-layer') ?? undefined;
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'fx-layer';
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
  }
  const el = document.createElement('i');
  el.className = className;
  layer.append(el);
  return el;
}

/** Plays an animation and resolves when it has ended, was cancelled, or cannot run at all. */
export async function play(
  el: Element,
  frames: Keyframe[],
  options: KeyframeAnimationOptions,
): Promise<void> {
  if (!el.animate) return;
  try {
    await el.animate(frames, { fill: 'both', ...options }).finished;
  } catch {
    // Cancelled because its element left the page.
  }
}

/** A small jump on something that just changed: a counter, a plate that caught a coin. */
export function bump(el: Element | null | undefined, strength = 1) {
  if (!el || calm()) return;
  const [wide, low] = [1 + 0.1 * strength, 1 - 0.08 * strength];
  void play(
    el,
    [
      { scale: '1 1' },
      { scale: `${wide} ${low}`, offset: 0.22, easing: 'ease-in-out' },
      { scale: `${1 - 0.03 * strength} ${1 + 0.07 * strength}`, offset: 0.55 },
      { scale: '1 1' },
    ],
    { duration: 260, easing: 'ease-out', fill: 'none' },
  );
}

/** Shows a key going down when it is pressed from the keyboard, where :active never applies. */
export function pressKey(el: Element) {
  if (calm()) return;
  void play(
    el,
    [
      { translate: '0 0' },
      { translate: '0 0.3125rem', offset: 0.3 },
      { translate: '0 -0.125rem', offset: 0.7 },
      { translate: '0 0' },
    ],
    { duration: 180, easing: 'ease-out', fill: 'none' },
  );
}
