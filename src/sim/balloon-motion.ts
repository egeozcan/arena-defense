import {
  BALLOONS,
  cabHeight,
  vehicleRadius,
  type Arena,
  type BalloonKind,
  type Obstacle,
  type OwnedVehicle,
  type Random,
} from './data';

type Point = { x: number; y: number; z: number };
type Cab = Pick<OwnedVehicle, 'x' | 'z' | 'kind'>;
const directions = Array.from({ length: 6 }, (_, side) => {
  const angle = (side * Math.PI) / 3;
  return [Math.cos(angle), Math.sin(angle)];
});

/** A balloon against a stack, including the horizontal run from a gate into its lane. */
export function balloonTouches(
  o: Obstacle,
  radius: number,
  x: number,
  y: number,
  z: number,
  endX = x,
) {
  if (y - radius >= o.h) return false;
  if (Math.abs(z - o.z) >= radius + o.d / 2) return false;
  const dx = Math.max(0, Math.min(x, endX) - o.x - o.w / 2, o.x - Math.max(x, endX) - o.w / 2);
  const dz = Math.max(0, Math.abs(z - o.z) - o.d / 2);
  return dx * dx + dz * dz + Math.max(0, y - o.h) ** 2 < radius * radius;
}

/** Sphere against the arena boundaries, stacks and the cylindrical cabs. */
function clearBalloon(
  arena: Arena,
  vehicles: readonly Cab[],
  radius: number,
  x: number,
  y: number,
  z: number,
  gate = false,
) {
  if (
    x < radius ||
    z < radius ||
    y < radius ||
    x > arena.width - radius ||
    z > arena.depth - radius ||
    y > arena.ceiling - radius
  )
    return false;
  // At a gate, also leave an open path into the lane past the first stack.
  const lane = gate ? Math.max(3, Math.min(arena.width - 3, x)) : x;
  for (const o of arena.obstacles) if (balloonTouches(o, radius, x, y, z, lane)) return false;
  for (const v of vehicles) {
    const above = y - cabHeight(v);
    if (above >= radius) continue;
    const reach =
      vehicleRadius(v) + (above <= 0 ? radius : Math.sqrt(radius * radius - above * above));
    if ((x - v.x) ** 2 + (z - v.z) ** 2 < reach * reach) return false;
  }
  return true;
}

/** Gates, splits and dropped cargo can all be occupied. Keep the intended height
 * and look locally for a free spot without drawing another random number. */
export function balloonEntry(
  arena: Arena,
  vehicles: readonly Cab[],
  balloons: readonly (Point & { kind: BalloonKind })[],
  kind: BalloonKind,
  origin: Point,
  gate = false,
): Point | null {
  const radius = BALLOONS[kind].radius;
  const y = Math.max(radius, Math.min(arena.ceiling - radius, origin.y));
  const free = (x: number, z: number) => {
    if (!clearBalloon(arena, vehicles, radius, x, y, z, gate)) return false;
    for (const b of balloons)
      if (
        (x - b.x) ** 2 + (y - b.y) ** 2 + (z - b.z) ** 2 <
        (radius + BALLOONS[b.kind].radius) ** 2
      )
        return false;
    return true;
  };
  if (free(origin.x, origin.z)) return { ...origin, y };
  // Try a hexagonal lattice, one ring at a time, starting toward the gate.
  // This keeps a simultaneous pack together without starting two bodies inside each other.
  const step = 2 * radius + 0.002;
  const outward = origin.x < arena.width / 2 ? -1 : 1;
  for (let ring = 1; ring * step < arena.width + arena.depth; ring++) {
    for (let i = 0; i < ring; i++) {
      const along = ((i + Math.floor(ring / 2)) % ring) - ring / 2;
      const out = (ring * Math.sqrt(3)) / 2;
      for (const [cos, sin] of directions) {
        const x = origin.x + outward * step * (cos * out - sin * along);
        const z = origin.z + step * (sin * out + cos * along);
        if (free(x, z)) return { x, y, z };
      }
    }
  }
  return null;
}

const escape = Array.from({ length: 32 }, (_, i) => {
  const angle = (i * Math.PI) / 16;
  return [Math.cos(angle), Math.sin(angle)];
});

/** A kinematic vehicle can pinch a balloon against a wall faster than the
 * contact solver can slide it sideways. Leave ordinary contacts to physics.
 * Only correct residual penetration, trying the smallest displacement first. */
export function freePinchedBalloon(
  arena: Arena,
  vehicles: readonly Cab[],
  kind: BalloonKind,
  p: Point,
) {
  const r = BALLOONS[kind].radius;
  if (clearBalloon(arena, vehicles, r - 0.008, p.x, p.y, p.z)) return null;
  const x = Math.max(r, Math.min(arena.width - r, p.x));
  const z = Math.max(r, Math.min(arena.depth - r, p.z));
  const y = Math.max(r, Math.min(arena.ceiling - r, p.y));
  // Rapier leaves a small resting contact. Requiring zero penetration here
  // would reject even a free slide parallel to an otherwise level wall.
  const contact = r - 0.002;
  if (clearBalloon(arena, vehicles, contact, x, y, z)) return { x, y, z };
  for (let d = 0.01; d < 2 * r; d *= 1.2) {
    // Let a balloon resting on a roof rise a little instead of falling off its side.
    if (clearBalloon(arena, vehicles, contact, x, y + d, z)) return { x, y: y + d, z };
    for (const [dx, dz] of escape) {
      const u = Math.max(r, Math.min(arena.width - r, x + d * dx));
      const w = Math.max(r, Math.min(arena.depth - r, z + d * dz));
      if (clearBalloon(arena, vehicles, contact, u, y, w)) return { x: u, y, z: w };
    }
  }
  return balloonEntry(arena, vehicles, [], kind, p);
}

interface Drifter {
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  kind: BalloonKind;
  fleeing: boolean;
}

export function chooseBalloonHeading(
  arena: Arena,
  b: Drifter,
  vehicles: readonly { x: number; z: number }[],
  rng: Random,
) {
  const heading = Math.atan2(b.dz, b.dx);
  let desired = heading + (rng.next() - 0.5) * 1.1;
  let nearest: { x: number; z: number } | undefined;
  let distance = b.fleeing ? 5 : 2.8;
  for (const vehicle of vehicles) {
    const gap = Math.hypot(vehicle.x - b.x, vehicle.z - b.z);
    if (gap < distance) {
      nearest = vehicle;
      distance = gap;
    }
  }
  const dodge = !!nearest && (b.fleeing || rng.next() < 0.45);
  if (nearest && dodge) {
    const away = Math.atan2(b.z - nearest.z, b.x - nearest.x);
    const turn = Math.atan2(Math.sin(away - heading), Math.cos(away - heading));
    const limit = b.kind === 'armored' ? 0.45 : b.fleeing ? 2 : 1.2;
    desired = heading + Math.max(-limit, Math.min(limit, turn));
  }
  const radius = BALLOONS[b.kind].radius + 0.15;
  const clear = (angle: number) => {
    for (const step of [0.7, 1.5, 2.4]) {
      const x = b.x + Math.cos(angle) * step,
        z = b.z + Math.sin(angle) * step;
      if (x < radius || z < radius || x > arena.width - radius || z > arena.depth - radius)
        return false;
      if (
        arena.obstacles.some(
          (o) =>
            b.y - BALLOONS[b.kind].radius < o.h &&
            Math.abs(x - o.x) < o.w / 2 + radius &&
            Math.abs(z - o.z) < o.d / 2 + radius,
        )
      )
        return false;
    }
    return true;
  };
  // Choose an open heading only on a decision tick. Physics can still bounce between decisions.
  const options = [
    desired,
    desired + Math.PI / 4,
    desired - Math.PI / 4,
    desired + Math.PI / 2,
    desired - Math.PI / 2,
    desired + Math.PI,
  ];
  const chosen = options.find(clear) ?? Math.atan2(arena.depth / 2 - b.z, arena.width / 2 - b.x);
  return { dx: Math.cos(chosen), dz: Math.sin(chosen), dodge };
}
