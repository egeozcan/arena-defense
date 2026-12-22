import { useRef } from 'react';
import { VEHICLE_ABILITIES, type OwnedVehicle } from '../../../sim/data';
import { useGame } from '../../game/useGame';
import { FleetRail, GoesFor, type FleetState } from '../../hud/FleetRail';
import { Icon } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { liveState } from './moments';

/** A word stands this long before the next one, because tools start and stop several times a second. */
const STANDS = 450;
/** Tier of the special path that brings a vehicle's own ability. */
const ABILITY_TIER = 3;

/** The fleet during a wave: what each vehicle is doing, and the controls of the open one. */
export function LiveFleet() {
  const { sim, active, armed, selected, setSelected, vehicleClick } = useGame();
  const { enterVehicle, useVehicleAbility: fire } = useGame();
  const words = useRef(new Map<number, { state: FleetState; since: number }>());
  const live = (v: OwnedVehicle) => sim?.vehicles.find((o) => o.id === v.id);

  function stateOf(v: OwnedVehicle): FleetState {
    const vehicle = live(v);
    if (!active || !vehicle || !sim!.tick)
      return v.placed
        ? { text: 'Ready', icon: 'check', tone: 'good' }
        : { text: 'Parked', icon: 'alert', tone: 'warn' };
    const next = liveState(vehicle, sim!.vehicleStatus(vehicle), sim!.tick);
    const shown = words.current.get(v.id);
    const now = performance.now();
    if (shown && (shown.state.text === next.text || now - shown.since < STANDS)) return shown.state;
    words.current.set(v.id, { state: next, since: now });
    return next;
  }
  /** Seconds until the vehicle's own ability is back, or null when it has none. */
  function recharge(v: OwnedVehicle) {
    const vehicle = live(v);
    if (!vehicle || !active || v.upgrades.unique < ABILITY_TIER) return null;
    return Math.max(0, Math.ceil((vehicle.cooldown - sim!.tick) / 60));
  }

  return (
    <FleetRail
      stateOf={stateOf}
      onPick={(v) => {
        if (armed === 'boost') vehicleClick(v.id);
        else setSelected(selected === v.id ? null : v.id);
      }}
      badge={(v) =>
        recharge(v) === 0 && (
          <span className="combat-star" title={`${VEHICLE_ABILITIES[v.kind].name} is ready`}>
            <Icon name="star" />
            <span className="sr-only">{VEHICLE_ABILITIES[v.kind].name} is ready</span>
          </span>
        )
      }
      panel={
        active
          ? (v) => {
              const wait = recharge(v);
              return (
                <>
                  <Key size="small" icon="wheel" hotkey="f" onClick={() => enterVehicle(v.id)}>
                    Drive it yourself
                  </Key>
                  {wait !== null && (
                    <Key
                      size="small"
                      icon="star"
                      hotkey="x"
                      chip={!wait}
                      aria-disabled={wait > 0 || undefined}
                      sound={wait ? 'refuse' : 'press'}
                      onClick={() => !wait && fire(v.id)}
                    >
                      {VEHICLE_ABILITIES[v.kind].name}
                      {wait > 0 && <span className="combat-wait num">{wait} s</span>}
                    </Key>
                  )}
                  <div className="combat-pops">
                    <span className="label">Popped this wave</span>
                    <b className="num">{live(v)?.pops ?? 0}</b>
                  </div>
                  <GoesFor vehicle={v} />
                </>
              );
            }
          : undefined
      }
      footer={
        active && (
          <Key
            className="combat-drive from-right"
            size="small"
            icon="wheel"
            hotkey="f"
            onClick={() => enterVehicle()}
          >
            Drive one yourself
          </Key>
        )
      }
    />
  );
}
