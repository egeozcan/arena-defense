import type { Firepower } from '../logic/firepower';
import { Icon } from './Icon';

const LEVELS: Record<Firepower, { bars: number; name: string; hint: string }> = {
  light: {
    bars: 1,
    name: 'Too weak',
    hint: 'Time will run out before everything in reach is popped',
  },
  fair: { bars: 2, name: 'Close', hint: 'It can go either way. Your abilities decide it' },
  strong: { bars: 3, name: 'Strong', hint: 'Enough to finish what it can reach in time' },
};

/**
 * Whether the fleet can finish what it reaches before the clock runs out. While balloons are out of
 * reach a good level speaks for the rest only and stays colourless, so that it never looks like an
 * all-clear.
 */
export function FirepowerMeter({ level, gap = false }: { level: Firepower; gap?: boolean }) {
  const { bars, name, hint } = LEVELS[level];
  return (
    <p className={`firepower is-${gap && level !== 'light' ? 'rest' : level}`} title={hint}>
      <Icon name="hit" />
      <span>{gap ? 'Firepower for the rest' : 'Firepower'}</span>
      {!gap && (
        <span className="firepower-bars" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <i key={n} className={n <= bars ? 'is-on' : ''} />
          ))}
        </span>
      )}
      <b className="display">{name}</b>
      <span className="sr-only">. {hint}.</span>
    </p>
  );
}
