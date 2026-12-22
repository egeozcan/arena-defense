import type { ReactNode } from 'react';

/** A labelled bar. `ghost` is where the value would go, drawn hatched past the bar. */
export function Stat({
  label,
  value,
  fill,
  ghost,
}: {
  label: string;
  value: ReactNode;
  /** 0 to 1 */
  fill: number;
  ghost?: number;
}) {
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const base = clamp(fill),
    next = ghost === undefined ? base : clamp(ghost);
  return (
    <div className="stat">
      <span className="label">{label}</span>
      <b className="num display">{value}</b>
      <span className="stat-track well" aria-hidden="true">
        <i style={{ width: `${Math.min(base, next) * 100}%` }} />
        {next !== base && (
          <i
            className={next > base ? 'gain' : 'loss'}
            style={{ width: `${Math.abs(next - base) * 100}%` }}
          />
        )}
      </span>
    </div>
  );
}
