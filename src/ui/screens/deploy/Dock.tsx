import { useEffect, useMemo, useRef, useState } from 'react';
import { VEHICLES, vehiclePrice, type VehicleKind } from '../../../sim/data';
import { useGame } from '../../game/useGame';
import { Icon } from '../../kit/Icon';
import { Kbd, Key } from '../../kit/Key';
import { closingKinds } from '../../logic/advice';
import { VehicleThumb } from '../../VehicleThumb';
import { stockVehicle } from '../../wave-forecast';
import { band, cannot, dollars } from './words';

const KINDS = Object.keys(VEHICLES) as VehicleKind[];

/** Garage and all eight vehicles. A parked one of a kind goes first, then a new one. */
export function Dock({
  recommended,
  pointed,
  onPoint,
  onGarage,
}: {
  /** On a first visit: the one tile that is gold. */
  recommended: VehicleKind | null;
  pointed: VehicleKind | null;
  onPoint: (kind: VehicleKind | null) => void;
  onGarage: () => void;
}) {
  const { run, parked, dock } = useGame();
  const [refused, setRefused] = useState<VehicleKind | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <nav className="dock plate from-bottom" aria-label="Vehicles to place">
      <Key className="dock-garage" icon="garage" hotkey="g" onClick={onGarage}>
        <span className="display">Garage</span>
      </Key>
      <div className="dock-tiles">
        {KINDS.map((kind, i) => {
          const cost = vehiclePrice(run, kind);
          const waiting = parked.filter((v) => v.kind === kind).length;
          const short = waiting ? 0 : Math.max(0, cost - run.cash);
          const name = VEHICLES[kind].short;
          return (
            <Key
              key={kind}
              tone={recommended === kind ? 'gold' : 'quiet'}
              className={`dock-tile well ${waiting ? 'is-parked' : ''} ${short ? 'is-short' : ''} ${refused === kind ? 'is-refused' : ''}`}
              hotkey={String(i + 1)}
              chip={false}
              sound={short ? null : 'press'}
              aria-label={
                waiting
                  ? `${name}, deploy the one you own`
                  : `${name}, ${dollars(cost)}${short ? `, ${dollars(short)} more than you have` : ''}`
              }
              onPointerEnter={() => onPoint(kind)}
              onPointerLeave={() => onPoint(null)}
              onFocus={() => onPoint(kind)}
              onBlur={() => onPoint(null)}
              onClick={() => {
                if (short) {
                  setRefused(kind);
                  clearTimeout(timer.current);
                  timer.current = window.setTimeout(() => setRefused(null), 700);
                }
                dock(kind);
              }}
            >
              <span className="vehicle-tile is-head" data-kind={kind} />
              <VehicleThumb kind={kind} />
              <Kbd>{i + 1}</Kbd>
              {waiting > 0 && (
                <span className="dock-tag">{waiting > 1 ? `${waiting} parked` : 'Parked'}</span>
              )}
              <span className="dock-name">{name}</span>
              {waiting ? (
                <span className="dock-yours">Deploy yours</span>
              ) : (
                <span className="dock-price display num">
                  {short > 0 && <Icon name="lock" size=".875rem" />}
                  {dollars(cost)}
                </span>
              )}
            </Key>
          );
        })}
      </div>
      {pointed && !recommended && <DockCard kind={pointed} />}
    </nav>
  );
}

/** What the vehicle under the pointer is for, over the dock. */
function DockCard({ kind }: { kind: VehicleKind }) {
  const { run, parked } = useGame();
  const own = parked.find((v) => v.kind === kind);
  const v = own ?? stockVehicle(kind);
  const closes = useMemo(() => closingKinds(run).includes(kind), [run, kind]);
  const short = own ? 0 : vehiclePrice(run, kind) - run.cash;
  return (
    <aside
      className="dock-card plate"
      style={{ '--slot': KINDS.indexOf(kind) } as React.CSSProperties}
      role="tooltip"
    >
      <header>
        <b className="display">{VEHICLES[kind].short}</b>
        <span className="label">{VEHICLES[kind].role}</span>
      </header>
      <p className="dock-chips">
        <span className="chip">
          <Icon name="height" size=".875rem" />
          {band(v, run)}
        </span>
        {closes && (
          <span className="chip chip-good">
            <Icon name="check" size=".875rem" />
            Hits what you miss
          </span>
        )}
        {cannot(v, run).map((text) => (
          <span key={text} className="chip dock-cannot">
            <Icon name="close" size=".75rem" />
            {text}
          </span>
        ))}
      </p>
      {short > 0 && (
        <p className="dock-short num">
          <Icon name="lock" size=".875rem" />
          {dollars(short)} more than you have
        </p>
      )}
    </aside>
  );
}
