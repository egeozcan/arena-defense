import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../logic/settings';

/** A number that rolls to its new value. */
export function Rolling({
  value,
  from,
  prefix = '',
  ms = 500,
  delay = 0,
}: {
  value: number;
  /** Start here on first render instead of showing the value at once. */
  from?: number;
  prefix?: string;
  ms?: number;
  delay?: number;
}) {
  const [shown, setShown] = useState(from ?? value);
  const at = useRef(shown);
  useEffect(() => {
    const start = at.current;
    if (start === value) return;
    if (reducedMotion()) {
      at.current = value;
      setShown(value);
      return;
    }
    let id = 0;
    const begin = performance.now() + delay;
    function step(now: number) {
      const t = Math.min(1, Math.max(0, (now - begin) / ms));
      at.current = t === 1 ? value : Math.round(start + (value - start) * (1 - (1 - t) ** 3));
      setShown(at.current);
      if (t < 1) id = requestAnimationFrame(step);
    }
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value, ms, delay]);
  return (
    <span className="num">
      <span aria-hidden="true">
        {prefix}
        {shown.toLocaleString('en-US')}
      </span>
      <span className="sr-only">
        {prefix}
        {value.toLocaleString('en-US')}
      </span>
    </span>
  );
}
