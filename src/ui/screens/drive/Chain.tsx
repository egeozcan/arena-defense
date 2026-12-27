import type { CSSProperties } from 'react';
import { BumpCount, ChainMeter } from '../../kit/ChainMeter';
import type { SimView } from '../../sim-client';

/** The chain and what is missing for a Pop Rush, docked in the round plate. */
export function Chain({ sim }: { sim: SimView }) {
  const { rhythm, tick } = sim;
  const cfg = rhythm.config;
  const rushing = rhythm.active(tick);
  if (!rushing && rhythm.streak < 3) return null;
  const left = rushing ? (rhythm.rushUntil - tick) / cfg.durationTicks : null;
  const patience = Math.max(0, 1 - (tick - rhythm.lastPop) / cfg.chainTicks);
  return (
    <div className="drive-chain">
      <b className="display">
        {rushing ? (
          'Pop Rush'
        ) : (
          <>
            <BumpCount value={rhythm.streak} /> chain
          </>
        )}
      </b>
      <ChainMeter filled={rhythm.charge} total={cfg.charge} fuse={left} />
      <span className="label num">
        {rushing
          ? `${rhythm.streak} in a row`
          : `${Math.max(0, cfg.charge - rhythm.charge)} more for Pop Rush`}
      </span>
      <i
        className="drive-patience"
        aria-hidden="true"
        style={{ '--left': patience } as CSSProperties}
      />
    </div>
  );
}
