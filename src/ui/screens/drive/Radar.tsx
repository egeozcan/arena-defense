import type { CSSProperties } from 'react';
import { targetHeightRange, vehicleStats } from '../../../sim/capabilities';
import type { BalloonKind } from '../../../sim/data';
import type { SimVehicle } from '../../../sim/engine';
import { balloonHues } from '../../../render/balloon-paint';
import type { SimView } from '../../sim-client';
import { bearingOf } from './aim';
import { blips } from './blips';

/** Units of the drawing per rem, so that marks keep their size whatever the arena measures. */
const UNIT = 16;
const WIDTH = 14 * UNIT;
const radius = (count: number) => Math.min(9.5, 4 + 1.3 * Math.sqrt(count - 1));

export function Radar({ v, sim, view }: { v: SimVehicle; sim: SimView; view: number }) {
  const { width, depth, obstacles } = sim.arena;
  const scale = WIDTH / width,
    height = depth * scale;
  const ctx = { ...sim.run, tick: sim.tick };
  const marks = blips(sim.balloons, v, width / 7, ctx);
  const above = marks.some((m) => m.above),
    below = marks.some((m) => m.below);
  const armored = marks.some((m) => m.armored);
  const [low, high] = targetHeightRange(v, ctx);
  const reached = sim.balloons.filter((b) => b.y >= low && b.y <= high).length;
  const heading = bearingOf(v.angle);
  /** Counts stand on the side away from the driver, but always inside the radar. */
  const flipped = (x: number) => x > width * 0.86 || (x < v.x && x > width * 0.14);
  return (
    <div className="drive-radar plate from-right" data-keep="drive-radar">
      <div className="drive-map well" style={{ '--ratio': width / depth } as CSSProperties}>
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          role="img"
          aria-label={`Radar, north up: ${sim.balloons.length} balloons, ${reached} at a height you reach`}
        >
          <defs>
            <linearGradient id="drive-cone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="1" stopColor="#fff" stopOpacity=".42" />
            </linearGradient>
          </defs>
          {obstacles.map((o, i) => (
            <rect
              key={i}
              className={`drive-map-${o.kind}`}
              x={(o.x - o.w / 2) * scale}
              y={(o.z - o.d / 2) * scale}
              width={o.w * scale}
              height={o.d * scale}
              rx={o.loose ? Math.min(o.w, o.d) * scale * 0.5 : 1.5}
            />
          ))}
          <g transform={`translate(${v.x * scale} ${v.z * scale})`}>
            <circle className="drive-map-range" r={vehicleStats(v, ctx).range * scale} />
            <path
              d="M0 0-37-60a70 70 0 0 1 74 0z"
              fill="url(#drive-cone)"
              transform={`rotate(${view})`}
            />
          </g>
          {sim.vehicles.map(
            (other) =>
              other.id !== v.id && (
                <rect
                  key={other.id}
                  className="drive-map-fleet"
                  x={other.x * scale - 5}
                  y={other.z * scale - 5}
                  width="10"
                  height="10"
                  rx="2.5"
                />
              ),
          )}
          {marks.map((m) => {
            const r = radius(m.count),
              hue = (look: { kind: BalloonKind; layer: number }) =>
                balloonHues(look.kind, look.layer).outer;
            return (
              <g key={m.id} transform={`translate(${m.x * scale} ${m.z * scale})`}>
                {m.beyond && (
                  <circle
                    r={m.within ? r + 3 : r - 1}
                    fill="#0e1630"
                    stroke={hue(m.beyond)}
                    strokeWidth="2.2"
                  />
                )}
                {m.within && <circle r={r} fill={hue(m.within)} stroke="#0a1022" strokeWidth="1" />}
                {m.armored && <circle className="drive-map-armor" r={r + (m.beyond ? 5.5 : 2)} />}
              </g>
            );
          })}
          <path
            className="drive-map-you"
            d="M0-9 7 8 0 4-7 8z"
            transform={`translate(${v.x * scale} ${v.z * scale}) rotate(${heading})`}
          />
        </svg>
        {marks.map(
          (m) =>
            m.count > 2 && (
              <span
                key={m.id}
                className="drive-map-count num"
                aria-hidden="true"
                data-flip={flipped(m.x) || undefined}
                style={
                  {
                    left: `${(m.x / width) * 100}%`,
                    top: `${(m.z / depth) * 100}%`,
                    '--r': `${(radius(m.count) + (m.beyond && m.within ? 4 : 0)) / UNIT}rem`,
                  } as CSSProperties
                }
              >
                {m.count}
              </span>
            ),
        )}
        <b className="drive-map-north" aria-hidden="true">
          N
        </b>
      </div>
      <ul className="drive-legend label">
        <li>
          <i className="is-dot" />
          In reach
        </li>
        {(above || below) && (
          <li>
            <i className="is-ring" />
            {above && below ? 'Out of reach' : above ? 'Too high' : 'Too low'}
          </li>
        )}
        {armored && (
          <li>
            <i className="is-armor" />
            Armor
          </li>
        )}
        {sim.vehicles.length > 1 && (
          <li>
            <i className="is-fleet" />
            Fleet
          </li>
        )}
      </ul>
    </div>
  );
}
