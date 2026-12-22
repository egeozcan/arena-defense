const STOPS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Controls inside `root` that Tab can reach, in order. */
export function tabStops(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(STOPS)].filter(
    (el) => !el.closest('[inert]') && el.getAttribute('aria-hidden') !== 'true',
  );
}

/** Where Tab goes from `current` inside a closed ring of stops. */
export function nextFocus<T>(stops: T[], current: unknown, back: boolean): T | null {
  if (!stops.length) return null;
  const at = stops.indexOf(current as T);
  if (at < 0) return back ? stops[stops.length - 1] : stops[0];
  return stops[(at + (back ? -1 : 1) + stops.length) % stops.length];
}
