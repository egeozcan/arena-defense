import type { MouseEvent } from 'react';

/**
 * After a mouse click the button lets go of the focus, so that a following Enter presses the
 * forward button and not this one again. Keyboard users keep their place.
 */
export const thenRelease = (action: () => void) => (e: MouseEvent<HTMLElement>) => {
  if (e.detail > 0) {
    const dialog = e.currentTarget.closest<HTMLElement>('[role="dialog"]');
    if (dialog) dialog.focus({ preventScroll: true });
    else e.currentTarget.blur();
  }
  action();
};
