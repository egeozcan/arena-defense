import { footprint, type OwnedVehicle } from '../sim/data';

/** The corner of the footprint, for a vehicle held by its middle. */
export function cornerAt(vehicle: OwnedVehicle, x: number, z: number): [number, number] {
  const [w, d] = footprint(vehicle);
  return [Math.round(x - w / 2), Math.round(z - d / 2)];
}
