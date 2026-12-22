import type { CSSProperties, ReactNode } from 'react';
import { Foreman } from './Foreman';

/**
 * A coach mark: the foreman and a plate with one short hint. It never takes focus or blocks clicks.
 * Position it with `style` or `className`; the tail is on the lower edge, at `--tail` from the left.
 */
export function Hint({
  title,
  step,
  children,
  className = '',
  style,
}: {
  title: string;
  /** For example "1 of 3". */
  step?: string;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <aside className={`hint ${className}`} style={style} role="status">
      <Foreman mood="point" />
      <div className="hint-plate plate">
        <header>
          <h3>{title}</h3>
          {step && <span className="label">{step}</span>}
        </header>
        <p>{children}</p>
      </div>
    </aside>
  );
}
