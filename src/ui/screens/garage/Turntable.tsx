import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { VEHICLES, type OwnedVehicle } from '../../../sim/data';
import type { VehicleUpgrades } from '../../../render/vehicle-appearance';
import { useGame } from '../../game/useGame';
import { Icon } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { reducedMotion } from '../../logic/settings';
import { traits } from './traits';

const Showroom = lazy(() =>
  import('../../../render/Showroom').then((m) => ({ default: m.Showroom })),
);

/** Without its code, after a lost connection or an update of the site, the panels still work. */
class Room extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The workshop behind the panels, with one vehicle on the turntable. */
export function Workshop({
  vehicle,
  upgrades = vehicle.upgrades,
  working,
  free,
}: {
  vehicle: OwnedVehicle;
  upgrades?: VehicleUpgrades;
  working: boolean;
  /** Rem covered by panels on each side. */
  free: { left: number; right: number; top: number; bottom: number };
}) {
  const { settings } = useGame();
  return (
    <div className="garage-room">
      <Room>
        <Suspense fallback={null}>
          <Showroom
            kind={vehicle.kind}
            upgrades={upgrades}
            working={working}
            still={reducedMotion(settings)}
            free={free}
            quality={settings.graphics}
          />
        </Suspense>
      </Room>
    </div>
  );
}

/** Name in large letters with what it can and cannot do. */
export function Nameplate({
  name,
  good,
  limits,
}: {
  name: string;
  good: string;
  limits: string[];
}) {
  return (
    <div className="garage-name from-left">
      <h1 className="outlined">{name}</h1>
      <ul>
        <li className="chip chip-good">{good}</li>
        {limits.map((text) => (
          <li key={text} className="chip">
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}
export function VehicleName({ vehicle }: { vehicle: OwnedVehicle }) {
  const { run } = useGame();
  return <Nameplate name={VEHICLES[vehicle.kind].name} {...traits(vehicle, run)} />;
}

/** Beside the vehicle: run its tool, how to look around, and what else belongs to it. */
export function Tools({
  working,
  onWorking,
  children,
}: {
  working: boolean;
  onWorking: (on: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div className="garage-tools from-left">
      <Key icon="hit" hotkey="t" aria-pressed={working} onClick={() => onWorking(!working)}>
        {working ? 'Stop tool' : 'Run tool'}
      </Key>
      <span className="garage-look">
        <Icon name="mouse" /> Drag to turn, wheel to zoom
      </span>
      {children}
    </div>
  );
}

/** Sells the vehicle after asking once, in the place of the button. */
export function SellKey({
  refund,
  pct = 70,
  last,
  allowed,
  onSell,
}: {
  refund: number;
  pct?: number;
  last: boolean;
  allowed: boolean;
  onSell: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (asking) keep.current?.focus({ preventScroll: true });
    else if (asked.current) opener.current?.focus({ preventScroll: true });
    asked.current = asking;
  }, [asking]);
  const price = `$${refund.toLocaleString('en-US')}`;
  if (!asking)
    return (
      <Key
        ref={opener}
        className="garage-sell"
        icon={allowed ? undefined : 'lock'}
        disabled={!allowed}
        onClick={() => setAsking(true)}
      >
        {allowed ? `Sell for ${price}` : 'Can’t sell, you couldn’t buy another'}
      </Key>
    );
  return (
    <div className="garage-ask plate" role="group" aria-label="Sell this vehicle?">
      <p>
        <b>Sell it with its upgrades?</b> You get {pct}% of what you paid.
        {last && ' It is your last vehicle, so buy another before the wave.'}
      </p>
      <div>
        <Key tone="danger" size="small" spends sound="buy" onClick={onSell}>
          Sell for {price}
        </Key>
        <Key ref={keep} size="small" hotkey="Escape" sound="back" onClick={() => setAsking(false)}>
          Keep it
        </Key>
      </div>
    </div>
  );
}
