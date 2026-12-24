import type { RefObject } from 'react';
import type { Group } from 'three';
import type { VehicleKind } from '../sim/data';
import type { SimVehicle } from '../sim/engine';
import type { SimView } from '../ui/sim-client';
import type { vehicleAppearance, VehicleUpgrades } from './vehicle-appearance';

export interface VehicleToolProps {
  kind: VehicleKind;
  c: string;
  tiers: VehicleUpgrades;
  appearance: ReturnType<typeof vehicleAppearance>;
  tool: RefObject<Group | null>;
  reel: RefObject<Group | null>;
  upper: RefObject<Group | null>;
  cockpit: boolean;
  sim?: SimView;
  vehicle?: SimVehicle;
  interpolation?: { current: number };
  working: boolean;
  /** It stands still to be looked at, and what it can put down is down. */
  onShow: boolean;
}
