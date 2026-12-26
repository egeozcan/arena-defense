import type { VehicleKind } from '../sim/data';
import { cabArmour, gripKit, powerPack, rearHeader } from './chassis-upgrades';
import {
  bulldozerBlade,
  craneBoom,
  craneHook,
  excavatorBoom,
  excavatorBucket,
  excavatorDip,
  mixerSpout,
} from './construction-upgrades';
import { balerTools, blowerTools, harvesterTools, sprayerBoom, sprayerTank } from './farm-upgrades';
import { vehicleAppearance, type VehicleUpgrades } from './vehicle-appearance';

// Each path owns a separate mounting zone: engine at the rear, traction on
// the undercarriage, attack at the tool, and specialist inside the tool assembly.
export function ChassisUpgrades({
  kind,
  upgrades: u,
  paint = vehicleAppearance(kind, u).paint,
  cockpit = false,
}: {
  kind: VehicleKind;
  upgrades: VehicleUpgrades;
  paint?: string;
  cockpit?: boolean;
}) {
  return (
    <>
      {kind === 'harvester' && u.unique >= 3 && rearHeader(paint)}
      {!cockpit && u.speed >= 1 && powerPack(kind, u.speed, paint)}
      {!cockpit && u.attack >= 3 && cabArmour(kind, u.attack, paint)}
    </>
  );
}

export function TractionUpgrades({
  kind,
  tier,
  paint = vehicleAppearance(kind).paint,
}: {
  kind: VehicleKind;
  tier: number;
  paint?: string;
}) {
  return tier >= 1 && gripKit(kind, tier, paint);
}

/** An articulated tool mounts each part on its corresponding moving joint; without one, all come. */
export type ToolMount = 'boom' | 'dip' | 'head' | 'tank';

export function ToolUpgrades({
  kind,
  upgrades: u,
  mount,
  paint = vehicleAppearance(kind, u).paint,
  turning = false,
}: {
  kind: VehicleKind;
  upgrades: VehicleUpgrades;
  mount?: ToolMount;
  paint?: string;
  /** Another part of the scene draws the wheels that turn. */
  turning?: boolean;
}) {
  const on = (joint: ToolMount) => !mount || mount === joint;
  switch (kind) {
    case 'harvester':
      return harvesterTools(u, paint, turning);
    case 'baler':
      return balerTools(u, paint);
    case 'blower':
      return blowerTools(u, paint);
    case 'bulldozer':
      return bulldozerBlade(u, paint);
    case 'mixer':
      return mixerSpout(u, paint);
    case 'sprayer':
      return (
        <>
          {on('tank') && sprayerTank(u, paint)}
          {on('boom') && sprayerBoom(u, paint)}
        </>
      );
    case 'excavator':
      return (
        <>
          {on('boom') && excavatorBoom(u)}
          {on('dip') && excavatorDip(u, paint)}
          {on('head') && excavatorBucket(u, paint)}
        </>
      );
    case 'crane':
      return (
        <>
          {on('boom') && craneBoom(u, paint)}
          {on('head') && craneHook(u, paint)}
        </>
      );
  }
}
