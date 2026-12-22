import type { ReactNode } from 'react';
import { art } from './art';
import { Icon } from './Icon';
import { calm } from './motion';

/** Reach and armor come in two halves: how it fails and how it works. */
const PAIRS = { reach: true, armor: true, rush: false, drive: false };
export type LessonClip = keyof typeof PAIRS;

/**
 * One idea of the game: a short silent clip over a title and a sentence. The clip loads when the
 * lesson appears. Calm visuals show its still instead, which holds the best moment of each half.
 */
export function Lesson({
  clip,
  title,
  children,
}: {
  clip: LessonClip;
  title: string;
  children: ReactNode;
}) {
  const still = art(`howto/${clip}.webp`);
  return (
    <section className="lesson well">
      <div className={`lesson-clip ${PAIRS[clip] ? 'is-pair' : ''}`} aria-hidden="true">
        {calm() ? (
          <img src={still} width="1136" height="400" alt="" draggable={false} />
        ) : (
          <video width="1136" height="400" poster={still} autoPlay muted loop playsInline>
            <source src={art(`howto/${clip}.webm`)} type="video/webm" />
            <source src={art(`howto/${clip}.mp4`)} type="video/mp4" />
          </video>
        )}
        {PAIRS[clip] && (
          <>
            <span className="lesson-verdict is-wrong">
              <Icon name="close" />
            </span>
            <span className="lesson-verdict is-right">
              <Icon name="check" />
            </span>
          </>
        )}
      </div>
      <h3>{title}</h3>
      <p>{children}</p>
    </section>
  );
}
