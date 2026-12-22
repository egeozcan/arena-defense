import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { calm } from './motion';

/** Letters land this far apart, and each takes this long to come to rest. */
export const LETTER_GAP = 30;
export const LETTER_TIME = 440;
/** When the last letter of `text` has hit the ground, for anything that should answer it. */
export function headlineLanded(text: string) {
  return Math.round((text.length - 1) * LETTER_GAP + LETTER_TIME * 0.42);
}

const LAYERS = ['edge', 'rim', 'face'] as const;

/**
 * Big moulded words over the arena: "Round cleared!", "Pop Rush!", "Ready?". The letters drop in one
 * after the other, squash and settle. `slam` throws the whole word at the screen instead.
 */
export function Headline({
  text,
  tone = 'gold',
  enter = 'drop',
  tilt = 0,
  sweep = false,
  hold,
  onDone,
  className = '',
}: {
  text: string;
  tone?: 'gold' | 'cream' | 'fire';
  enter?: 'drop' | 'slam';
  /** Degrees. */
  tilt?: number;
  /** A band of light runs over the word once it stands. */
  sweep?: boolean;
  /** Leaves by itself after this many milliseconds. Without it the word stays. */
  hold?: number;
  onDone?: () => void;
  className?: string;
}) {
  const [state, setState] = useState<'in' | 'out' | 'gone'>('in');
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (hold === undefined) return;
    const timers = [
      setTimeout(() => setState('out'), hold),
      setTimeout(() => {
        setState('gone');
        done.current?.();
      }, hold + 200),
    ];
    return () => timers.forEach(clearTimeout);
  }, [text, hold]);
  if (state === 'gone') return null;
  const letters = [...text];
  const row = (layer: string) => (
    <span key={layer} className={`headline-row headline-${layer}`}>
      {letters.map((letter, i) => (
        <span
          key={i}
          className="headline-letter"
          style={{ '--i': i, '--lean': i % 2 ? 1 : -1 } as CSSProperties}
        >
          {letter === ' ' ? '\u00a0' : letter}
        </span>
      ))}
    </span>
  );
  const landed = enter === 'slam' ? 130 : headlineLanded(text);
  return (
    <div
      className={`headline headline-${tone} is-${enter} ${state === 'out' ? 'is-leaving' : ''} ${className}`}
      style={{ '--tilt': `${tilt}deg`, '--landed': `${landed}ms` } as CSSProperties}
      role="status"
      aria-label={text}
    >
      <span className="headline-word" aria-hidden="true">
        {!calm() && <i className="headline-burst fx" />}
        {LAYERS.map(row)}
        {sweep && (
          <span className="headline-sweep fx">
            <span>{row('light')}</span>
          </span>
        )}
      </span>
    </div>
  );
}
