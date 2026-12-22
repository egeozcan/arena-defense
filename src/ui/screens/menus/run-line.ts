import { MODES, type Run } from '../../../sim/data';
import type { Game } from '../../game/useGame';
import { ARENA_NAMES, MODE_NAMES } from '../../hud/TopBar';

/** "round 9 of 20" or "round 21, freeplay". */
export const roundOf = (run: Run) =>
  `round ${run.round}${run.freeplay ? ', freeplay' : ` of ${MODES[run.mode].rounds}`}`;
export const placeOf = (run: Run) => `${ARENA_NAMES[run.arena]}, ${MODE_NAMES[run.mode]}`;
export const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The run as it is stored: a round that was won is saved as the next one. */
export function savedRun({ run, phase, lastWave }: Pick<Game, 'run' | 'phase' | 'lastWave'>): Run {
  if ((phase !== 'summary' && phase !== 'victory') || run.lives <= 0) return run;
  return { ...run, round: run.round + 1, freeplay: run.freeplay || lastWave };
}
