const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** The way the driver looks, on a tape that slides under a fixed mark. */
export function Compass({ view }: { view: number }) {
  const nearest = Math.round(view / 45);
  return (
    <div
      className="drive-compass well from-top"
      data-keep="drive-compass"
      role="img"
      aria-label={`Looking ${Math.round(view)} degrees, ${POINTS[nearest % 8]}`}
    >
      {[-3, -2, -1, 0, 1, 2, 3].map((step) => {
        const point = nearest + step,
          off = (point * 45 - view) / 45;
        return (
          <span
            key={point}
            className={step ? '' : 'display'}
            style={{
              transform: `translateX(${off * 4}rem)`,
              // Gone before the end of the tape would cut it in half.
              opacity: Math.min(1, Math.max(0, (2.35 - Math.abs(off)) * 4)),
            }}
          >
            {POINTS[((point % 8) + 8) % 8]}
          </span>
        );
      })}
    </div>
  );
}
