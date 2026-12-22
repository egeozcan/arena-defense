import { useEffect, useRef } from 'react';
import { screenPoint } from '../../../render/screen-point';
import { useGame } from '../../game/useGame';
import { coinCount } from '../../kit/coin-path';
import { flyCoins } from '../../kit/coins';
import { bigPops } from './moments';

const IN_THE_AIR = 6;

/** Coins from the big hits to the cash plate, a few at a time. */
export function useCoinPops() {
  const { sim, active, paused } = useGame();
  const seen = useRef<number | null>(null);
  const flying = useRef(0);
  const tick = sim?.tick ?? 0;
  useEffect(() => {
    if (!sim || !active || paused) return;
    // On arrival, for example from the wheel, older pops are old news.
    const since = seen.current ?? tick;
    seen.current = tick;
    for (const hit of bigPops(sim.events, since)) {
      const coins = coinCount(hit.cash);
      const from = screenPoint(hit.x, hit.y, hit.z);
      if (!from || flying.current + coins > IN_THE_AIR) continue;
      flying.current += coins;
      void flyCoins(from, hit.cash, { quiet: true }).then(() => (flying.current -= coins));
    }
  }, [sim, active, paused, tick]);
}
