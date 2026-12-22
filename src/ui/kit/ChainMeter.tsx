import { useEffect, useRef, type CSSProperties } from 'react';
import { bump } from './motion';

/**
 * Ten segments towards the next Pop Rush. Each one pops as it fills, higher the closer the Rush is.
 * During a Rush the row becomes a burning fuse.
 */
export function ChainMeter({
  filled,
  total = 10,
  fuse = null,
}: {
  filled: number;
  total?: number;
  /** Share of the Rush that is left, 0 to 1, or null outside a Rush. */
  fuse?: number | null;
}) {
  return (
    <span
      className={`chain-meter ${fuse !== null ? 'is-rush' : ''}`}
      style={{ '--fuse': fuse ?? 0 } as CSSProperties}
      aria-hidden="true"
    >
      {Array.from({ length: total }, (_, i) => (
        <i
          key={i}
          className={`chain-segment ${fuse !== null || i < filled ? 'is-on' : ''}`}
          style={{ '--heat': i / (total - 1) } as CSSProperties}
        />
      ))}
      {fuse !== null && (
        <span className="chain-fuse">
          <i className="chain-fuse-bar" />
          <span className="chain-fuse-end">
            <i className="chain-spark" />
          </span>
        </span>
      )}
    </span>
  );
}

/** A count that jumps each time it goes up, harder as it grows. */
export function BumpCount({ value, max = 10 }: { value: number; max?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const before = useRef(value);
  useEffect(() => {
    if (value > before.current) bump(box.current, 0.8 + 1.4 * Math.min(1, value / max));
    before.current = value;
  }, [value, max]);
  return (
    <span ref={box} className="count-up num">
      {value}
    </span>
  );
}

/** The edge of the screen while a Rush lasts: gold frame, warm glow and slow rays. */
export function RushFrame() {
  return (
    <div className="rush-frame" aria-hidden="true">
      <i className="rush-rays fx" />
      <i className="rush-glow" />
      <i className="rush-edge" />
    </div>
  );
}
