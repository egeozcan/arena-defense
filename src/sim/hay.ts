import {
  OBSTACLE_GAP,
  grip,
  touchesObstacle as touchesHay,
  VEHICLES,
  type Arena,
  type Obstacle,
  type OwnedVehicle,
} from './data';
import { clearSweep, sweepsObstacle } from './sweep';
import { terrainRouteCost, type StrategyContext } from './capabilities';
import { hasDirective } from './strategy';
export { touchesHay };

export type HayVehicle = Pick<OwnedVehicle, 'kind' | 'upgrades'>;
export interface HayBody {
  id: number;
  x: number;
  z: number;
  radius: number;
  vehicle?: HayVehicle;
}

export function hayHandling(v: HayVehicle, ctx?: StrategyContext) {
  const tier = v.upgrades.traction;
  const allTerrain = hasDirective(ctx, 'all_terrain');
  const crusher =
    v.kind === 'harvester' ||
    v.kind === 'excavator' ||
    (v.kind === 'bulldozer' && v.upgrades.unique >= 3);
  const pusher = v.kind === 'bulldozer' || v.kind === 'baler' || v.kind === 'mixer' || tier >= 3;
  const force =
    VEHICLES[v.kind].traction +
    Math.min(2, tier) * 0.1 +
    (tier >= 3 ? 0.2 : 0) +
    (tier >= 4 ? 0.1 : 0) +
    (tier === 5 ? 0.2 : 0) +
    (allTerrain ? 0.2 : 0);
  const boost = allTerrain ? 1.6 : 1;
  return {
    mode: crusher ? ('crush' as const) : pusher ? ('push' as const) : ('detour' as const),
    force,
    pushSpeed: (1.2 + force * 1.6) * boost,
    crushRate:
      (v.kind === 'harvester' ? 1.4 : v.kind === 'bulldozer' ? 1.1 : 0.9) *
      (1 + tier * 0.12) *
      boost,
  };
}

export function hayLabel(v: HayVehicle) {
  const h = hayHandling(v);
  return h.mode === 'crush'
    ? 'Crushes loose hay'
    : h.mode === 'push'
      ? 'Pushes loose hay; needs space'
      : 'Routes around hay';
}

export function hayOnSweep(arena: Pick<Arena, 'obstacles'>, self: HayBody, x: number, z: number) {
  const pad = self.radius + OBSTACLE_GAP;
  const minX = Math.min(self.x, x) - pad,
    maxX = Math.max(self.x, x) + pad,
    minZ = Math.min(self.z, z) - pad,
    maxZ = Math.max(self.z, z) + pad;
  for (const o of arena.obstacles)
    if (
      o.loose &&
      o.x + o.w / 2 > minX &&
      o.x - o.w / 2 < maxX &&
      o.z + o.d / 2 > minZ &&
      o.z - o.d / 2 < maxZ
    )
      return true;
  return false;
}

// Rectangular bale clearance: pushing never shoves hay through walls, stacks,
// another bale, or a teammate. No chain-pushing or diagonal corner tunneling.
function baleFits(
  arena: Arena,
  bale: Obstacle,
  x: number,
  z: number,
  bodies: HayBody[],
  self: number,
) {
  if (
    x - bale.w / 2 < 0.1 ||
    z - bale.d / 2 < 0.1 ||
    x + bale.w / 2 > arena.width - 0.1 ||
    z + bale.d / 2 > arena.depth - 0.1
  )
    return false;
  const dx = x - bale.x,
    dz = z - bale.z;
  for (const o of arena.obstacles) {
    if (o === bale) continue;
    // The bale centre sweeps a segment against the box inflated by its half extents.
    // The separating axes are x, z, and the normal to the segment.
    const w = (bale.w + o.w) / 2 + OBSTACLE_GAP,
      d = (bale.d + o.d) / 2 + OBSTACLE_GAP;
    if (
      Math.min(x, bale.x) >= o.x + w ||
      Math.max(x, bale.x) <= o.x - w ||
      Math.min(z, bale.z) >= o.z + d ||
      Math.max(z, bale.z) <= o.z - d
    )
      continue;
    if (Math.abs((o.x - bale.x) * dz - (o.z - bale.z) * dx) < w * Math.abs(dz) + d * Math.abs(dx))
      return false;
  }
  return bodies.every((b) => b.id === self || !sweepsObstacle(b, b.x - dx, b.z - dz, bale));
}

export interface HayContact {
  bale: Obstacle;
  x: number;
  z: number;
}
// Pure prediction shared by routing, steering rollouts, and actual movement.
// A prediction never alters the arena. The engine commits only a successful sweep.
export function hayContacts(
  arena: Arena,
  self: HayBody,
  x: number,
  z: number,
  bodies: HayBody[],
  maxPush = Infinity,
  ctx?: StrategyContext,
): HayContact[] | null {
  const contacts: HayContact[] = [];
  const dx = x - self.x,
    dz = z - self.z,
    distance = Math.hypot(dx, dz);
  const h = self.vehicle && hayHandling(self.vehicle, ctx);
  if (!clearSweep(arena, self, x, z)) return null;
  for (const bale of arena.obstacles) {
    if (!bale.loose || !sweepsObstacle(self, x, z, bale)) continue;
    if (!h || h.mode === 'detour') return null;
    if (h.mode === 'crush') {
      contacts.push({ bale, x: bale.x, z: bale.z });
      continue;
    }
    // Mud needs stronger grip; boosting does not increase pushing force.
    if (!distance || h.force * (0.65 + 0.35 * grip(arena, bale.x, bale.z)) < 0.48) return null;
    // Find the first touch, even when both ends of a long sweep are clear.
    // The bale follows the chassis for exactly the remaining travel.
    const ux = dx / distance,
      uz = dz / distance;
    let low = 0,
      high = distance + self.radius * 2 + Math.hypot(bale.w, bale.d);
    const from = { x: x - ux * high, z: z - uz * high, radius: self.radius };
    for (let j = 0; j < 18; j++) {
      const mid = (low + high) / 2;
      if (sweepsObstacle(from, x - ux * mid, z - uz * mid, bale)) low = mid;
      else high = mid;
    }
    if (high > maxPush + 0.002) return null;
    const contact = { bale, x: bale.x + ux * high, z: bale.z + uz * high };
    if (!baleFits(arena, bale, contact.x, contact.z, bodies, self.id)) return null;
    contacts.push(contact);
  }
  // Simultaneously pushed bales must not overlap either.
  if (
    contacts.some((a, i) =>
      contacts
        .slice(i + 1)
        .some(
          (b) =>
            Math.abs(a.x - b.x) < (a.bale.w + b.bale.w) / 2 + OBSTACLE_GAP &&
            Math.abs(a.z - b.z) < (a.bale.d + b.bale.d) / 2 + OBSTACLE_GAP,
        ),
    )
  )
    return null;
  return contacts;
}

export function hayDriveSpeed(
  arena: Arena,
  self: HayBody,
  speed: number,
  ctx?: StrategyContext,
) {
  if (!self.vehicle) return speed;
  const h = hayHandling(self.vehicle, ctx);
  return h.mode === 'push' &&
    arena.obstacles.some((o) => o.loose && touchesHay(o, self.x, self.z, self.radius + 0.5))
    ? Math.min(speed, h.pushSpeed)
    : speed;
}

export function hayRouteCost(
  arena: Arena,
  v: OwnedVehicle,
  x: number,
  z: number,
  radius: number,
  ctx?: StrategyContext,
) {
  const h = hayHandling(v, ctx);
  const surface = grip(arena, x, z);
  const contact = arena.obstacles.some((o) => o.loose && touchesHay(o, x, z, radius));
  // Extra time estimates favor an easy detour over clearing an unnecessary bale.
  return (
    terrainRouteCost(v, surface, ctx) +
    (contact
      ? h.mode === 'crush'
        ? VEHICLES[v.kind].speed / h.crushRate
        : VEHICLES[v.kind].speed / h.pushSpeed
      : 0)
  );
}
