import { forwardRef, useState, type CSSProperties } from 'react';
import { VEHICLES, type OwnedVehicle } from '../../sim/data';
import type { StrategyContext } from '../../sim/capabilities';
import { VehicleThumb } from '../VehicleThumb';
import {
  fleetReach,
  mergeLanes,
  openGaps,
  reachAxis,
  type ReachColumn,
  type Verdict,
} from '../logic/reach';
import { BalloonIcon } from './BalloonIcon';
import { Icon, type IconName } from './Icon';

const MARK: Record<Verdict, IconName> = { ok: 'check', armor: 'shield', out: 'alert' };

/** What one column is called where there is room for a word. */
const SHORT = {
  basic: 'Basic',
  layered: 'Layered',
  armored: 'Armored',
  high: 'High-flyer',
  carrier: 'Carrier',
} as const;

/**
 * Who can hit what, drawn as heights. Each balloon floats at the height it flies, on a capsule as
 * tall as its band: mint is covered, steel is stopped by armor, hazard stripes are out of reach. The
 * light zone behind them is where the fleet's tools work.
 */
export const ReachChart = forwardRef<
  HTMLElement,
  {
    columns: ReachColumn[];
    /** Vehicles whose combined reach is drawn as a light zone behind the balloons. */
    fleet?: OwnedVehicle[];
    /** Strategy context so directives like Frontline Sweep expand the reach zone truthfully. */
    ctx?: StrategyContext;
    /** Height band of one vehicle, drawn as a cream frame across the columns. */
    highlight?: [number, number] | null;
    /** Portraits of the vehicles that can hit each column. On by default. */
    who?: boolean;
    /** Layer count of layered balloons this round, for their colours. */
    layers?: number;
    /** Plot height in rem. */
    height?: number;
    onHoverColumn?: (vehicleIds: number[] | null) => void;
    className?: string;
  }
>(function ReachChart(
  {
    columns,
    fleet = [],
    ctx,
    highlight,
    who = true,
    layers = 2,
    height = 10,
    onHoverColumn,
    className = '',
  },
  ref,
) {
  const zones = fleetReach(fleet, ctx);
  // At least 1.75 rem on the axis, of which the frame of the capsule and the balloon take some.
  const axis = openGaps(
    reachAxis(columns, highlight ?? undefined),
    zones,
    columns.flatMap((c) =>
      c.lanes.flatMap((l) =>
        l.segments.filter((s) => s.verdict === 'out').map((s): [number, number] => [s.min, s.max]),
      ),
    ),
    1.75 / height,
  );
  const crowded = columns.length > 3;
  // Keep the key in the spare shield row, clear of the flight bands even on a short plot.
  const legend = zones.length > 0 && !crowded && columns.every((c) => !c.shielded);
  /** Column under the pointer. Where there is no room for names, only this one shows its own. */
  const [over, setOver] = useState<ReachColumn | null>(null);
  const hover = (c: ReachColumn | null) => {
    setOver(c);
    onHoverColumn?.(c && c.responders.map((v) => v.id));
  };
  const pct = (m: number) => `${(axis.at(m) * 100).toFixed(2)}%`;
  const span = (low: number, high: number) =>
    `${((axis.at(high) - axis.at(low)) * 100).toFixed(2)}%`;
  return (
    <figure
      ref={ref}
      className={`reach-chart well ${crowded ? 'is-crowded' : ''} ${className}`}
      style={{ '--columns': columns.length, '--plot': `${height}rem` } as CSSProperties}
    >
      <div className="reach-heads" aria-hidden="true">
        {legend && <span className="reach-legend">Your reach</span>}
        {columns.map((c) => (
          <div
            key={c.kind}
            title={crowded ? undefined : `${c.count} ${c.name}`}
            onPointerEnter={() => hover(c)}
            onPointerLeave={() => hover(null)}
          >
            {crowded && over?.kind === c.kind && <span className="reach-tip">{SHORT[c.kind]}</span>}
            <b className="display num">{c.count}</b>
            {!crowded && <span className="reach-name">{SHORT[c.kind]}</span>}
            <span
              className="reach-shields num"
              title={c.shielded ? `${c.shielded} of these armored` : undefined}
            >
              {c.shielded > 0 && (
                <>
                  <Icon name="shield" size=".75rem" />
                  {c.shielded}
                </>
              )}
            </span>
          </div>
        ))}
      </div>
      <div className="reach-plot" aria-hidden="true">
        {axis.ticks.map((m) => (
          <span key={m} className="reach-tick num" style={{ bottom: pct(m) }}>
            {m} m
          </span>
        ))}
        {zones.map(([low, high]) => (
          <i
            key={low}
            className="reach-zone"
            style={{ bottom: pct(low), height: span(low, high) }}
          />
        ))}
        {highlight && (
          <i
            className="reach-highlight"
            style={{
              bottom: pct(highlight[0]),
              height: span(...highlight),
            }}
          />
        )}
        <div className="reach-columns">
          {mergeLanes(columns).map((c) => (
            <div
              key={c.kind}
              className={`reach-column ${c.lanes.filter((lane) => !lane.cargo).length > 1 ? 'is-split' : ''}`}
              onPointerEnter={() => hover(c)}
              onPointerLeave={() => hover(null)}
            >
              {c.lanes.map((lane) => (
                <div
                  key={lane.key}
                  className={`reach-lane ${lane.cargo ? 'is-cargo' : ''}`}
                  title={`${lane.count} ${lane.cargo ? 'dropped as cargo' : lane.armored && c.kind !== 'armored' ? 'with armor' : c.name}`}
                >
                  {lane.segments.map((s, i) => (
                    <span
                      key={i}
                      className={`capsule capsule-${s.verdict} ${lane.segments.length > 1 ? 'is-part' : ''}`}
                      style={
                        {
                          '--mid': pct((s.min + s.max) / 2),
                          '--tall': span(s.min, s.max),
                        } as CSSProperties
                      }
                    >
                      <Icon name={MARK[s.verdict]} />
                    </span>
                  ))}
                  {lane.cargo && (
                    <span
                      className="reach-balloon is-cargo"
                      style={{ bottom: `max(.75em, ${pct(0.8)})` }}
                    >
                      <BalloonIcon kind="basic" size="1.125em" />
                    </span>
                  )}
                </div>
              ))}
              <span
                className="reach-balloon"
                style={{ bottom: `max(1.1875em, ${pct((c.min + c.max) / 2)})` }}
              >
                <BalloonIcon kind={c.kind} layer={layers} size={crowded ? '1.625em' : '2em'} />
              </span>
            </div>
          ))}
        </div>
      </div>
      {who && (
        <div className="reach-who" aria-hidden="true">
          {columns.map((c) => (
            <div key={c.kind}>
              {c.responders.length ? (
                <>
                  {c.full > 0 && <VehicleThumb kind={c.responders[0].kind} small />}
                  {c.full > 1 && <span className="num">+{c.full - 1}</span>}
                  {c.responders.length > c.full && (!c.full || columns.length < 3) && (
                    <span className="reach-part">
                      <span>
                        <VehicleThumb kind={c.responders[c.full].kind} small />
                        <VehicleThumb kind={c.responders[c.full].kind} small />
                      </span>
                      {c.limits[0] === 'armor' ? <Icon name="shield" size=".875rem" /> : 'part'}
                    </span>
                  )}
                </>
              ) : (
                <span className="reach-none">None</span>
              )}
            </div>
          ))}
        </div>
      )}
      <figcaption className="sr-only">
        <ul>
          {columns.map((c) => (
            <li key={c.kind}>
              {c.label}.{' '}
              {c.responders.length
                ? `Can hit them: ${c.responders
                    .map(
                      (v, i) =>
                        VEHICLES[v.kind].short +
                        (i < c.full
                          ? ''
                          : c.limits[i - c.full] === 'armor'
                            ? ' (not the armored ones)'
                            : ' (part of the height)'),
                    )
                    .join(', ')}.`
                : 'No vehicle can hit them.'}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
});
