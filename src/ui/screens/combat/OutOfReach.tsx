import { useRef } from 'react';
import type { Rescue } from '../../logic/rescue';
import { useGame } from '../../game/useGame';
import { Icon } from '../../kit/Icon';
import { Kbd } from '../../kit/Key';
import { abilityOf } from './AbilityBelt';
import { laterText, rescueText, strandedText } from './moments';

/** Ticks a balloon has to be stranded before it is worth a line. */
const PATIENCE = 60;

/** True once something has been out of reach for a moment, so that the line never flickers. */
export function useStranded() {
  const { sim, outOfReach } = useGame();
  const since = useRef<number | null>(null);
  if (!sim || !outOfReach.length) since.current = null;
  else if (since.current === null || sim.tick < since.current) since.current = sim.tick;
  return since.current !== null && sim!.tick - since.current >= PATIENCE;
}

/** What nothing in the fleet can hit, and the one thing that helps now. */
export function OutOfReach({ rescue }: { rescue: Rescue | null }) {
  const { sim, run, outOfReach } = useGame();
  const ability = rescue && abilityOf(rescue.ability);
  const help = rescue ? rescueText(rescue, outOfReach) : laterText(outOfReach, run);
  return (
    <div className="combat-advice plate from-top" role="status">
      <Icon name="alert" className="tone-warn" size="1.25rem" />
      <span className="num">{strandedText(outOfReach, sim!.vehicles, sim!.run)}</span>
      {help && (
        <>
          <i />
          <Icon
            name={ability ? ability.icon : 'cart'}
            className={ability ? 'tone-info' : 'tone-dim'}
            size="1.375rem"
          />
          <span className="num">{help}</span>
          {ability && <Kbd>{ability.hotkey.toUpperCase()}</Kbd>}
        </>
      )}
    </div>
  );
}
