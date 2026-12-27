import { useEffect, useRef, useState } from 'react';
import { VEHICLES, type OwnedVehicle } from '../../../sim/data';
import { unwantedParked } from '../../../sim/strategy';
import { cornerAt } from '../../../render/corner';
import { screenPoint } from '../../../render/screen-point';
import { useGame } from '../../game/useGame';
import { Icon } from '../../kit/Icon';
import { Key } from '../../kit/Key';
import { bump } from '../../kit/motion';
import { VehicleThumb } from '../../VehicleThumb';
import { dollars, lower, whyNot } from './words';

/** Metres along the floor under a point of the screen. Seen from above the camera has no perspective. */
function floorAt(px: number, py: number): [number, number] | null {
  const o = screenPoint(0, 0.06, 0),
    a = screenPoint(1, 0.06, 0),
    b = screenPoint(0, 0.06, 1);
  if (!o || !a || !b) return null;
  const [ax, ay, bx, by] = [a.x - o.x, a.y - o.y, b.x - o.x, b.y - o.y];
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 1e-6) return null;
  const [dx, dy] = [px - o.x, py - o.y];
  return [(dx * by - dy * bx) / det, (ax * dy - ay * dx) / det];
}

/** Beside the pointer, while the vehicle in hand does not fit there: why not. */
export function WhyNot({ vehicle }: { vehicle: OwnedVehicle }) {
  const { arena, run, worldSurface } = useGame();
  const tag = useRef<HTMLDivElement>(null);
  const at = useRef<{ x: number; y: number } | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const look = useRef(() => {});
  look.current = () => {
    const spot = at.current && floorAt(at.current.x, at.current.y);
    const inside =
      spot && spot[0] >= 0 && spot[1] >= 0 && spot[0] < arena.width && spot[1] < arena.depth;
    // The same corner that a click would take.
    setReason(inside ? whyNot(arena, run.fleet, vehicle, ...cornerAt(vehicle, ...spot)) : null);
    if (tag.current && at.current)
      tag.current.style.translate = `calc(${at.current.x}px - 100% - 3rem) calc(${at.current.y}px - 50%)`;
  };
  useEffect(() => {
    const onFloor = (e: PointerEvent) =>
      e.target instanceof Node && !!worldSurface.current?.contains(e.target);
    const move = (e: PointerEvent) => {
      at.current = onFloor(e) ? { x: e.clientX, y: e.clientY } : null;
      look.current();
    };
    const press = (e: PointerEvent) => {
      if (onFloor(e)) bump(tag.current, 1.4);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', press);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', press);
    };
  }, [worldSurface]);
  // A turn can make it fit, or no longer fit.
  useEffect(() => look.current(), [vehicle.rotation, vehicle.id]);
  return (
    <div ref={tag} className={`deploy-why plate ${reason ? '' : 'is-off'}`} role="status">
      {reason && (
        <>
          <Icon name="close" />
          {reason}
        </>
      )}
    </div>
  );
}

/** In place of the dock while a vehicle hangs on the pointer. */
export function PlacingPlate({ vehicle }: { vehicle: OwnedVehicle }) {
  const { run, deployed, order, parked, rotateVehicle, cancelPlacing } = useGame();
  const ordered = order?.id === vehicle.id;
  const nextDeployed = deployed.length + (vehicle.placed ? 0 : 1);
  const next = unwantedParked(
    run,
    nextDeployed,
    parked.filter((v) => v.id !== vehicle.id),
  )[0];
  return (
    <section className="deploy-placing plate from-bottom" aria-label="Placing a vehicle">
      <VehicleThumb kind={vehicle.kind} />
      <div className="deploy-placing-name">
        <b className="display">{VEHICLES[vehicle.kind].short}</b>
        <span className={`num ${ordered ? 'is-paid' : 'is-free'}`}>
          {ordered
            ? `${dollars(vehicle.spent)} when you place it`
            : vehicle.placed
              ? 'Moving it costs nothing'
              : 'Yours already, nothing to pay'}
        </span>
        {next && <span className="label">Next: {lower(next.kind)}</span>}
      </div>
      <span className="deploy-click">
        <Icon name="mouse" size="1.375rem" />
        Click to place
      </span>
      <Key hotkey="r" onClick={rotateVehicle}>
        Rotate
      </Key>
      <Key hotkey="Escape" sound="back" onClick={cancelPlacing}>
        {ordered ? 'Cancel, costs nothing' : 'Cancel'}
      </Key>
    </section>
  );
}
