import type { CSSProperties, ReactNode } from 'react';

/** From the start of a stamp to the moment it hits. */
export const STAMP_HIT = 170;

/**
 * Something is stamped onto the page: it comes down large, squashes, and a ring runs out from under
 * it. For a tier badge that was just installed, or a verdict such as "No lives lost". Give it a new
 * `key` to stamp again.
 */
export function Stamp({
  children,
  delay = 0,
  tilt = -3,
  tone = 'gold',
  className = '',
}: {
  children: ReactNode;
  /** Milliseconds before it starts to come down. */
  delay?: number;
  /** Degrees it comes to rest at. */
  tilt?: number;
  tone?: 'gold' | 'mint' | 'sky';
  className?: string;
}) {
  return (
    <span
      className={`stamp stamp-${tone} ${className}`}
      style={{ '--delay': `${delay}ms`, '--tilt': `${tilt}deg` } as CSSProperties}
    >
      <i className="stamp-shadow fx" aria-hidden="true" />
      <i className="stamp-ring fx" aria-hidden="true" />
      <i className="stamp-rays fx" aria-hidden="true" />
      <span className="stamp-body">{children}</span>
    </span>
  );
}
