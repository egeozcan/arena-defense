import { useRef } from 'react';
import { POP_RUSH } from '../../../sim/pop-rush';
import { useGame } from '../../game/useGame';
import { BumpCount, ChainMeter } from '../../kit/ChainMeter';

const SHOWN_FROM = 3;
/** The part stays a moment after a chain breaks, so that the plate does not jump back and forth. */
const LINGER = 60;

/** The chain at the right of the round plate, with the time it has left. */
export function useChain() {
  const { sim, active } = useGame();
  const seen = useRef(-Infinity);
  if (!sim || !active) return null;
  const { tick, rhythm } = sim;
  const rush = rhythm.active(tick);
  if (rush || rhythm.streak >= SHOWN_FROM) seen.current = tick;
  if (tick < seen.current) seen.current = -Infinity;
  if (tick - seen.current > LINGER) return null;
  const more = POP_RUSH.charge - rhythm.charge;
  const left = rhythm.streak ? Math.max(0, 1 - (tick - rhythm.lastPop) / POP_RUSH.chainTicks) : 0;
  return (
    <div className={`chain-panel ${rush ? 'is-rush' : ''}`}>
      <b className="display">
        {rush ? (
          'Pop Rush!'
        ) : (
          <>
            <BumpCount value={rhythm.streak} /> chain
          </>
        )}
      </b>
      <ChainMeter
        filled={rhythm.charge}
        total={POP_RUSH.charge}
        fuse={rush ? (rhythm.rushUntil - tick) / POP_RUSH.durationTicks : null}
      />
      <span className="label num">
        {rush ? 'Whole fleet speeds up' : `${more} more for Pop Rush`}
      </span>
      <span className="chain-time" aria-hidden="true">
        {!rush && <i style={{ transform: `scaleX(${left})` }} />}
      </span>
    </div>
  );
}
