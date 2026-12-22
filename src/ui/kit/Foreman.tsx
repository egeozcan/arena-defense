import { art } from './art';

/** point: explains something. cheer: a round or a run is won. worry: something will go wrong. */
export type Mood = 'point' | 'cheer' | 'worry';

/**
 * The foreman of the farm, from the hips up. The picture ends in a straight cut, so let its lower
 * edge touch the edge of the screen or stand behind a plate. The words next to it say everything,
 * so the picture itself is silent for screen readers.
 */
export function Foreman({ mood, className = '' }: { mood: Mood; className?: string }) {
  return (
    <img
      src={art(`foreman/${mood}.webp`)}
      width="560"
      height="600"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`foreman ${className}`}
    />
  );
}
