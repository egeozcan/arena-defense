import { BALLOONS, type BalloonKind, type Arena, type OwnedVehicle, type Obstacle } from './data';
import { vehicleStats, vehicleTool, type StrategyContext } from './capabilities';

export type Point = [number, number, number];
type Target = { x: number; y: number; z: number };

// Local dimensions also used by the articulated vehicle models.
export const PRESS = { height: 2.64, reach: 1.16 };
export const SPOUT = { height: 3.38, reach: 0.96 };
export function toolExtension(tier: number) {
  return 1 + (tier >= 1 ? 0.12 : 0) + (tier >= 3 ? 0.1 : 0);
}
export function offsetPoint(
  x: number,
  z: number,
  angle: number,
  distance: number,
  y: number,
): Point {
  return [x + Math.sin(angle) * distance, y, z + Math.cos(angle) * distance];
}

export interface Flight {
  from: Point;
  to: Point;
  curve: 'line' | 'lob' | 'bale';
  // Fraction of the path at which a bale levels out. A lob uses the entire path.
  level: number;
  lift: number;
  ticks: number;
  radius: number;
}
export interface Shot extends Flight {
  kind: 'baler' | 'mixer';
  vehicleId: number;
  tick: number;
  damage: number;
  splash: number;
  pierce: number;
  hitIds: number[];
}
// Retract the press when working almost straight up or down. Otherwise a
// close balloon could sit entirely behind the opening and never be hit.
export function pressReach(tier: number, distance: number) {
  return Math.min(PRESS.reach * toolExtension(tier), Math.max(0, distance - 0.5));
}

export function flight(
  v: OwnedVehicle,
  target: Target,
  ceiling: number,
  spread = 0,
  x = v.x,
  z = v.z,
  ctx?: StrategyContext,
): Flight {
  const angle = Math.atan2(target.x - x, target.z - z);
  const distance = Math.hypot(target.x - x, target.z - z);
  if (v.kind === 'mixer') {
    const from = offsetPoint(x, z, angle, SPOUT.reach, SPOUT.height);
    return {
      from,
      to: [target.x, target.y, target.z],
      curve: 'lob',
      level: 1,
      lift: Math.max(
        0,
        Math.min(0.55 + distance * 0.15, ceiling - 0.25 - Math.max(from[1], target.y)),
      ),
      ticks: Math.round(9 + distance * 1.65),
      radius: 0.22,
    };
  }
  const range = vehicleStats(v, ctx).range;
  const reach = pressReach(v.upgrades.unique, distance);
  const radius = vehicleTool(v, ctx).baleRadius;
  const from = offsetPoint(x, z, angle, reach, PRESS.height);
  // All three barrage bales clear the same opening before separating.
  const to = offsetPoint(x, z, angle + spread, range, Math.max(radius, target.y));
  const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
  return {
    from,
    to,
    curve: 'bale',
    lift: 0,
    level: Math.max(0.08, Math.min(1, (distance - reach) / length)),
    ticks: Math.ceil(length / 0.3),
    radius,
  };
}

function height(path: Flight, t: number) {
  const u = Math.min(1, t / path.level);
  const rise = path.curve === 'bale' ? u * (2 - u) : u;
  return path.from[1] + (path.to[1] - path.from[1]) * rise + 4 * path.lift * t * (1 - t);
}
export function sample(path: Flight, t: number): Point {
  return [
    path.from[0] + (path.to[0] - path.from[0]) * t,
    height(path, t),
    path.from[2] + (path.to[2] - path.from[2]) * t,
  ];
}

type Barrier = { fraction: number; material: Obstacle['kind'] | 'wall' };
// Clip the horizontal sweep first. Both paths have their minimum height at
// one end of the clipped interval. Only a descending contact needs refinement.
export function firstBarrier(arena: Arena, path: Flight, start = 0, end = 1): Barrier | undefined {
  const { from, to, radius } = path;
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  let closest: Barrier | undefined;
  const edge = Math.min(
    dx > 0 ? (arena.width - radius - from[0]) / dx : dx < 0 ? (radius - from[0]) / dx : Infinity,
    dz > 0 ? (arena.depth - radius - from[2]) / dz : dz < 0 ? (radius - from[2]) / dz : Infinity,
  );
  if (edge <= end) {
    end = Math.max(start, edge);
    closest = { fraction: end, material: 'wall' };
  }
  for (const o of arena.obstacles) {
    const w = o.w / 2 + radius,
      d = o.d / 2 + radius;
    const x = o.x - from[0],
      z = o.z - from[2];
    let enter = start,
      leave = end;
    if (Math.abs(dx) < 1e-8) {
      if (Math.abs(x) > w) continue;
    } else {
      enter = Math.max(enter, (x - Math.sign(dx) * w) / dx);
      leave = Math.min(leave, (x + Math.sign(dx) * w) / dx);
      if (enter > leave) continue;
    }
    if (Math.abs(dz) < 1e-8) {
      if (Math.abs(z) > d) continue;
    } else {
      enter = Math.max(enter, (z - Math.sign(dz) * d) / dz);
      leave = Math.min(leave, (z + Math.sign(dz) * d) / dz);
      if (enter > leave) continue;
    }
    const top = o.h + radius;
    if (height(path, enter) > top) {
      if (height(path, leave) > top) continue;
      for (let i = 0; i < 12; i++) {
        const mid = (enter + leave) / 2;
        if (height(path, mid) > top) enter = mid;
        else leave = mid;
      }
      enter = leave;
    }
    end = enter;
    closest = { fraction: enter, material: o.kind };
  }
  return closest;
}

export function lineBarrier(arena: Arena, from: Point, to: Point, radius = 0) {
  return firstBarrier(arena, { curve: 'line', from, to, radius, level: 1, lift: 0, ticks: 1 });
}

export function splashReaches(arena: Arena, at: Point, radius: number, b: Target) {
  return (
    Math.hypot(b.x - at[0], b.y - at[1], b.z - at[2]) <= radius &&
    !lineBarrier(arena, at, [b.x, b.y, b.z])
  );
}

export function clearToolPath(
  arena: Arena,
  v: OwnedVehicle,
  target: Target & { kind: BalloonKind },
  x = v.x,
  z = v.z,
  ctx?: StrategyContext,
) {
  if (v.kind !== 'baler' && v.kind !== 'mixer') return true;
  const path = flight(v, target, arena.ceiling, 0, x, z, ctx);
  if (lineBarrier(arena, [x, path.from[1], z], path.from, path.radius)) return false;
  const barrier = firstBarrier(arena, path, 0, path.level);
  if (!barrier) return true;
  if (v.kind !== 'baler') return false;
  // A wide bale can touch a balloon before its center reaches a wall.
  // Use the very same clipped segment as advanceShots, including the
  // near-vertical case where the arc levels out just above the press.
  const at = sample(path, barrier.fraction);
  const start = sample(
    path,
    Math.max(0, Math.ceil(barrier.fraction * path.ticks) - 1) / path.ticks,
  );
  return (
    entryFraction(target, start, at, path.radius + BALLOONS[target.kind].radius) <= 1 &&
    !lineBarrier(arena, at, [target.x, target.y, target.z])
  );
}

// First contact along this tick's swept segment, including overlap on exit.
export function entryFraction(b: Target, from: Point, to: Point, radius: number) {
  const x = b.x - from[0],
    y = b.y - from[1],
    z = b.z - from[2];
  const c = x * x + y * y + z * z - radius * radius;
  if (c <= 0) return 0;
  const dx = to[0] - from[0],
    dy = to[1] - from[1],
    dz = to[2] - from[2];
  const length = dx * dx + dy * dy + dz * dz;
  const along = x * dx + y * dy + z * dz;
  const discriminant = along * along - length * c;
  if (along <= 0 || discriminant < 0) return Infinity;
  return (along - Math.sqrt(discriminant)) / length;
}
