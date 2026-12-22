import { useEffect, useRef } from 'react';
import { useGame } from '../../game/useGame';
import { Key } from '../../kit/Key';
import { livesFor, plural } from './moments';

/** 1, 2 and 3 times as fast. */
export function SpeedBar() {
  const { speed, setSpeed } = useGame();
  return (
    <div
      className="speed-bar plate from-right"
      style={{ '--stagger': '60ms' } as React.CSSProperties}
      role="group"
      aria-label="Speed"
    >
      {[1, 2, 3].map((n) => (
        <Key
          key={n}
          size="small"
          tone={speed === n ? 'cream' : 'blue'}
          hotkey={String(n)}
          chip={false}
          aria-pressed={speed === n}
          aria-label={`${n} times speed`}
          onClick={() => setSpeed(n)}
        >
          {n}×
        </Key>
      ))}
    </div>
  );
}

/** Clicks this soon after the button turned up were meant for something else. */
const GRACE = 500;

/** Gives up on what nobody can reach. Quiet while an ability could still get at it. */
export function EndWave({ hopeless }: { hopeless: boolean }) {
  const { run, sim, finishWave } = useGame();
  const born = useRef(Infinity);
  useEffect(() => {
    born.current = performance.now();
  }, []);
  const cost = livesFor(sim!.balloons);
  return (
    <Key
      className="combat-end from-right"
      tone={hopeless ? 'danger' : 'blue'}
      size="large"
      icon="flag"
      spends
      sub={
        cost < run.lives
          ? `Costs ${plural(cost, 'life', 'lives')}, skips the wait`
          : `Costs your last ${plural(run.lives, 'life', 'lives')}`
      }
      onClick={() => {
        if (performance.now() - born.current > GRACE) finishWave();
      }}
    >
      End wave now
    </Key>
  );
}
