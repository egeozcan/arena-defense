import { useEffect, useRef, type ReactNode } from 'react';
import { TARGETS, VEHICLES, type OwnedVehicle, type TargetMode } from '../../sim/data';
import { VehicleThumb } from '../VehicleThumb';
import { useGame } from '../game/useGame';
import { Icon, type IconName } from '../kit/Icon';

export interface FleetState {
  text: string;
  icon: IconName;
  tone: 'good' | 'warn' | 'info' | 'rush' | 'dim';
  /** Longer text for the tooltip. */
  full?: string;
}

export const TARGET_NAMES: Record<TargetMode, { name: string; hint: string }> = {
  Nearest: { name: 'Nearest balloon', hint: 'Less driving, more popping' },
  Strongest: { name: 'Toughest balloon', hint: 'Most health or layers first' },
  Highest: { name: 'Highest balloon', hint: 'Good for cranes and blowers' },
  Oldest: { name: 'Oldest balloon', hint: 'The ones that came in first' },
  'Most lives': { name: 'Costliest balloon', hint: 'The ones that cost most lives' },
};

/**
 * Your vehicles, one card each. The selected card opens in place and shows `panel`. With more than
 * five vehicles the closed cards shrink to one line; the rail scrolls inside itself after that.
 */
export function FleetRail({
  stateOf,
  panel,
  onPick,
  badge,
  footer,
  label = 'Your fleet',
}: {
  stateOf: (vehicle: OwnedVehicle) => FleetState;
  panel?: (vehicle: OwnedVehicle) => ReactNode;
  /** Default selects the vehicle, or closes it when it is already open. */
  onPick?: (vehicle: OwnedVehicle) => void;
  /** Small mark at the right of a card. */
  badge?: (vehicle: OwnedVehicle) => ReactNode;
  /** Below the last card, only while no card is open. */
  footer?: ReactNode;
  label?: string;
}) {
  const { run, sim, active, selected, setSelected, hovered, setHovered } = useGame();
  const fleet = active && sim ? sim.vehicles : run.fleet;
  const open = useRef<HTMLDivElement>(null);
  const counts = new Map<string, number>();
  for (const v of fleet) counts.set(v.kind, (counts.get(v.kind) ?? 0) + 1);
  useEffect(() => {
    open.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  // The rail can go while the pointer is on it, and then nothing ever leaves it.
  useEffect(() => () => setHovered(null), [setHovered]);
  if (!fleet.length) return null;
  return (
    <section
      className={`fleet-rail ${fleet.length > 5 ? 'is-long' : ''}`}
      aria-label={label}
      onPointerLeave={() => setHovered(null)}
    >
      {fleet.map((v, i) => {
        const chosen = v.id === selected,
          state = stateOf(v);
        const same = (counts.get(v.kind) ?? 0) > 1;
        return (
          <div
            key={v.id}
            ref={chosen ? open : undefined}
            className={`fleet-card plate from-right ${chosen ? 'is-chosen' : ''} ${hovered === v.id ? 'is-hovered' : ''}`}
            style={{ '--stagger': `${i * 30}ms` } as React.CSSProperties}
            data-keep={`vehicle-${v.id}`}
            onPointerEnter={() => setHovered(v.id)}
          >
            <button
              className="fleet-head"
              aria-expanded={panel ? chosen : undefined}
              onClick={() => (onPick ? onPick(v) : setSelected(chosen ? null : v.id))}
            >
              <span className="portrait vehicle-tile" data-kind={v.kind}>
                <VehicleThumb kind={v.kind} />
              </span>
              <span className="fleet-text">
                <b className="display">
                  {VEHICLES[v.kind].short}
                  {same && (
                    <small> {fleet.slice(0, i + 1).filter((o) => o.kind === v.kind).length}</small>
                  )}
                </b>
                <span className={`fleet-state tone-${state.tone}`} title={state.full}>
                  <Icon name={state.icon} size=".875rem" />
                  <span>{state.text}</span>
                </span>
              </span>
              {!chosen && v.targeting !== 'Nearest' && (
                <span
                  className="fleet-target well"
                  title={`Goes for the ${TARGET_NAMES[v.targeting].name.toLowerCase()}`}
                >
                  {TARGET_NAMES[v.targeting].name.split(' ')[0]}
                </span>
              )}
              {badge?.(v)}
            </button>
            {chosen && panel && <div className="fleet-panel">{panel(v)}</div>}
          </div>
        );
      })}
      {footer && !fleet.some((v) => v.id === selected) && footer}
    </section>
  );
}

/** Which balloon a vehicle prefers. */
export function GoesFor({ vehicle }: { vehicle: OwnedVehicle }) {
  const { setTargeting } = useGame();
  return (
    <label className="goes-for">
      <span className="label">Goes for</span>
      <span className="select well">
        <select
          value={vehicle.targeting}
          onChange={(e) => {
            setTargeting(e.target.value as TargetMode);
            e.target.blur();
          }}
        >
          {TARGETS.map((t) => (
            <option key={t} value={t} title={TARGET_NAMES[t].hint}>
              {TARGET_NAMES[t].name}
            </option>
          ))}
        </select>
        <Icon name="arrow" size=".875rem" />
      </span>
    </label>
  );
}
