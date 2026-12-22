import { useEffect, useRef, useState } from 'react';
import { doorWipe } from '../kit/door';
import { useGame, type Game } from './useGame';

/**
 * In and out of the garage behind the falling roller door. `leaving` turns true at once, so that
 * the panels stay where they are until the door covers them.
 */
export function useGarageDoor() {
  const game = useGame();
  const latest = useRef<Game | null>(game);
  latest.current = game;
  useEffect(
    () => () => {
      // The screen went another way while the door was falling.
      latest.current = null;
    },
    [],
  );
  const busy = useRef(false);
  const [leaving, setLeaving] = useState(false);
  async function through(go: (game: Game) => void) {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    // The showroom's code is normally here long before anyone asks for it.
    await import('../../render/Showroom').catch(() => {});
    await doorWipe(() => {
      if (latest.current) go(latest.current);
    });
    busy.current = false;
    setLeaving(false);
  }
  return { leaving, through };
}
