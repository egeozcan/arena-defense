import { useEffect, useState } from 'react';

/** False for the first moment of a screen, so that a key pressed in the fight cannot leave it. */
export function useSettled(ms = 500) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return settled;
}
