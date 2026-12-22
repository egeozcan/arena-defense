import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { bump, calm } from './motion';
import { Rolling } from './Rolling';

const FIRST = 0,
  GAP = 110,
  FALL = 200;
/** When plate number `index` touches down, in milliseconds after it appears. Start counts here. */
export function plateLanded(index: number) {
  return FIRST + index * GAP + FALL;
}

/** A plate that drops onto the page and lands with a line of light and dust at both ends. */
export function ResultPlate({
  index = 0,
  className = '',
  children,
}: {
  /** Position in the row. Later plates land later. */
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="landing" style={{ '--delay': `${FIRST + index * GAP}ms` } as CSSProperties}>
      <i className="landing-line fx" aria-hidden="true" />
      <i className="landing-dust is-left fx" aria-hidden="true" />
      <i className="landing-dust is-right fx" aria-hidden="true" />
      <div className={`landing-plate plate ${className}`}>{children}</div>
    </div>
  );
}

/** Counts up from zero after `delay` and jumps when it arrives. */
export function CountUp({
  value,
  prefix,
  delay = 0,
  ms = 700,
}: {
  value: number;
  prefix?: string;
  delay?: number;
  ms?: number;
}) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (calm()) return;
    const timer = setTimeout(() => bump(box.current, 1.8), delay + ms);
    return () => clearTimeout(timer);
  }, [value, delay, ms]);
  return (
    <span ref={box} className="count-up">
      <Rolling value={value} from={0} prefix={prefix} delay={delay} ms={ms} />
    </span>
  );
}
