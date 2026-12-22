import { useCallback, useState } from 'react';

/** Moments worth one short hint, each shown once per browser. */
export type CoachMark = 'buy' | 'place' | 'start' | 'drive';
const KEY = 'balloon-arena-coach-v1';

function read(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

export function useCoach() {
  const [seen, setSeen] = useState(read);
  const finish = useCallback((mark: CoachMark) => {
    setSeen((old) => {
      if (old.has(mark)) return old;
      const next = new Set(old).add(mark);
      try {
        localStorage.setItem(KEY, JSON.stringify([...next]));
      } catch {
        // Without storage the hint can return on the next visit. That is harmless.
      }
      return next;
    });
  }, []);
  return { needs: (mark: CoachMark) => !seen.has(mark), finish };
}
