import { toolExtension } from '../sim/projectiles';
import { PATHS, VEHICLES, type OwnedVehicle, type PathName, type VehicleKind } from '../sim/data';

export type VehicleUpgrades = OwnedVehicle['upgrades'];
export const STOCK_UPGRADES: VehicleUpgrades = { attack: 0, speed: 0, traction: 0, unique: 0 };
export const UPGRADE_COLORS = {
  attack: '#e6492f',
  speed: '#ffd45e',
  traction: '#4fb277',
  unique: '#56cadd',
};

/** How much each path deepens red, green and blue with every tier. */
const DEEPER: Record<PathName, [number, number, number]> = {
  attack: [2, 4, 3],
  speed: [3, 2, 4],
  traction: [4, 3, 2],
  unique: [4, 2, 3],
};
// The livery stays the vehicle's own: every purchase only makes it a little deeper, in whatever
// order they come. Dedicated colored hardware tells the paths apart.
export function vehicleAppearance(kind: VehicleKind, upgrades = STOCK_UPGRADES) {
  const paint = [1, 3, 5].map((i) => parseInt(VEHICLES[kind].color.slice(i, i + 2), 16));
  for (const path of PATHS)
    DEEPER[path].forEach((step, i) => {
      // Away from the end of the scale, so that no step is lost.
      paint[i] += (paint[i] < 48 ? 1 : -1) * step * upgrades[path];
    });
  return {
    paint: `#${paint.map((c) => c.toString(16).padStart(2, '0')).join('')}`,
    toolWidth: 1 + upgrades.attack * 0.055,
    reach: toolExtension(upgrades.unique),
    wheels: wheelRadii(kind, upgrades.traction),
  };
}

/** The front and rear wheels of each make, in metres. A pair of its own gives each its stance. */
const WHEELS: Partial<Record<VehicleKind, [number, number]>> = {
  // Drives in front, steers behind on a small pair.
  harvester: [0.58, 0.37],
  // Steps over the crop on four tall ones.
  sprayer: [0.56, 0.56],
  // Sits back on its haunches like a hot rod.
  baler: [0.46, 0.62],
  blower: [0.53, 0.5],
  mixer: [0.52, 0.52],
};
export function wheelRadii(kind: VehicleKind, traction = 0) {
  const grow = 1 + traction * 0.035,
    [front, rear] = WHEELS[kind] ?? [0.58, 0.43];
  return { front: front * grow, rear: rear * grow };
}

// Both the painted shell and the bolt-on plates follow this mounting point.
export function cabLayout(kind: VehicleKind) {
  const narrow = kind === 'excavator' || kind === 'crane';
  const truck = kind === 'mixer';
  return {
    narrow,
    x: narrow ? -0.36 : 0,
    y: truck ? 1.16 : 1.23,
    // The harvester's stands further forward, before the grain tank.
    // The baler's makes room for its round belly.
    z: truck ? 1.06 : kind === 'harvester' ? -0.2 : kind === 'baler' ? -0.64 : -0.5,
    width: narrow ? 0.86 : truck ? 1.25 : kind === 'harvester' ? 1.32 : 1.14,
    height: kind === 'baler' ? 0.82 : 1,
  };
}
