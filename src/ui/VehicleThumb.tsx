import type { VehicleKind } from '../sim/data';

/** `small` is a badge of the same machine for places under some forty pixels wide. */
export function VehicleThumb({ kind, small = false }: { kind: VehicleKind; small?: boolean }) {
  return (
    <img
      src={`${import.meta.env?.BASE_URL ?? '/'}vehicles/${small ? 'small/' : ''}${kind}.png`}
      width={small ? 192 : 768}
      height={small ? 160 : 640}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="vehicle-thumb"
    />
  );
}
