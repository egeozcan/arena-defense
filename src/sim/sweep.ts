import { insideArena, OBSTACLE_GAP, type Arena, type Obstacle } from './data';

type Disc = { x: number; z: number; radius: number };

/** Signed distance to an interval, zero inside it. */
const gap = (v: number, half: number) => v - Math.min(half, Math.max(-half, v));

/** Exact swept disc against a box, including glancing hits at a rounded corner. */
export function sweepsObstacle(self: Disc, x: number, z: number, o: Obstacle) {
  const r = self.radius + OBSTACLE_GAP,
    w = o.w / 2,
    d = o.d / 2;
  if (
    Math.min(self.x, x) >= o.x + w + r ||
    Math.max(self.x, x) <= o.x - w - r ||
    Math.min(self.z, z) >= o.z + d + r ||
    Math.max(self.z, z) <= o.z - d - r
  )
    return false;

  // Squared distance to a box is convex along a segment. If it is increasing at
  // the start or decreasing at the end, that endpoint is the closest point.
  const dx = x - self.x,
    dz = z - self.z;
  const ax = gap(self.x - o.x, w),
    az = gap(self.z - o.z, d);
  if (ax * dx + az * dz >= 0) return ax * ax + az * az < r * r;
  const bx = gap(x - o.x, w),
    bz = gap(z - o.z, d);
  if (bx * dx + bz * dz <= 0) return bx * bx + bz * bz < r * r;

  // Otherwise the minimum is on the interior. Project the box onto the line's normal.
  const distance = Math.abs((o.x - self.x) * dz - (o.z - self.z) * dx);
  return distance < w * Math.abs(dz) + d * Math.abs(dx) + r * Math.sqrt(dx * dx + dz * dz);
}

export function clearSweep(
  arena: Arena,
  self: Disc,
  x: number,
  z: number,
  obstacles = arena.obstacles,
) {
  if (!insideArena(arena, x, z, self.radius)) return false;
  for (const o of obstacles) if (!o.loose && sweepsObstacle(self, x, z, o)) return false;
  return true;
}
