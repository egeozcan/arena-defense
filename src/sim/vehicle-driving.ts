import { grip, type Arena, type OwnedVehicle, type VehicleKind } from './data';
import {
  terrainHandlingFactor,
  terrainRouteCost,
  terrainSpeedFactor,
  type StrategyContext,
} from './capabilities';
import { createTravelProbe, type TrafficBody } from './traffic';
import {
  angleDifference,
  driveVehicle,
  MAX_STEER,
  type DriveControl,
  type VehicleMotion,
} from './vehicle-motion';

interface DrivingGoal {
  x: number;
  z: number;
  faceDirection?: { x: number; z: number };
  faceTarget?: { x: number; z: number; range: number };
}

interface Pose {
  motion: VehicleMotion;
  x: number;
  z: number;
  first: DriveControl | null;
  last: DriveControl | null;
  cost: number;
  score: number;
}

// Cruising completes the evaluated arc; close header alignment follows targets sooner.
export const DRIVE_PLAN_TICKS = 45;
export const HEADER_PLAN_TICKS = 18;

export const approachSpeed = (speed: number, distance: number, traction: number) =>
  Math.min(speed, distance * 8, Math.sqrt(34 * traction * distance));

export function terrainTravelCost(
  arena: Arena,
  v: OwnedVehicle,
  sx: number,
  sz: number,
  tx: number,
  tz: number,
  ctx?: StrategyContext,
) {
  const distance = Math.hypot(tx - sx, tz - sz);
  const samples = Math.max(1, Math.ceil(distance / 0.25));
  let cost = 0;
  for (let i = 0; i < samples; i++) {
    const t = (i + 0.5) / samples;
    cost += terrainRouteCost(v, grip(arena, sx + (tx - sx) * t, sz + (tz - sz) * t), ctx);
  }
  return (distance * cost) / samples;
}

// Search sequences of steering arcs, including reversing before a forward turn.
// The rollout uses the real acceleration, steering rate and swept chassis collision.
export function chooseDriveControl(
  motion: VehicleMotion,
  kind: VehicleKind,
  arena: Arena,
  body: TrafficBody,
  traffic: TrafficBody[],
  goal: DrivingGoal,
  speed: number,
  traction: number,
  previous?: DriveControl | null,
  ctx?: StrategyContext,
): DriveControl | null {
  const canTravel = createTravelProbe(arena, body.radius, traffic, ctx);
  const controls: (DriveControl | null)[] = [null];
  const initialSpeedFactor = body.vehicle
    ? terrainSpeedFactor(body.vehicle, grip(arena, body.x, body.z), ctx)
    : 1;
  // Arenas have only a few distinct grip values; cache [traction, speed] per value.
  const terrain = new Map<number, [number, number]>();
  const terrainAt = (x: number, z: number) => {
    const surface = grip(arena, x, z);
    let factors = terrain.get(surface);
    if (!factors) {
      factors = body.vehicle
        ? [
            terrainHandlingFactor(body.vehicle, surface, ctx),
            (speed * terrainSpeedFactor(body.vehicle, surface, ctx)) / initialSpeedFactor,
          ]
        : [traction, speed];
      terrain.set(surface, factors);
    }
    return factors;
  };
  for (const direction of [1, -1] as const)
    for (const steer of [-MAX_STEER, -MAX_STEER / 2, 0, MAX_STEER / 2, MAX_STEER])
      controls.push({ direction, steer, throttle: 1 });
  const heuristic = (x: number, z: number, m: VehicleMotion) => {
    const distance = Math.hypot(goal.x - x, goal.z - z);
    const bearing = Math.atan2(goal.x - x, goal.z - z);
    if (goal.faceTarget) {
      const facing = Math.abs(angleDifference(bearing, m.angle));
      return Math.max(0, distance - goal.faceTarget.range * 0.85) * 2 + facing * 4;
    }
    const direction = goal.faceDirection;
    const approach = direction ? Math.atan2(direction.x - x, direction.z - z) : bearing;
    const heading = m.angle + (!direction && m.speed < 0 ? Math.PI : 0);
    return (
      distance +
      Math.abs(angleDifference(approach, heading)) *
        (direction ? 0.9 : Math.min(1, distance / 2) * 0.5)
    );
  };
  let frontier: Pose[] = [
    { motion, x: body.x, z: body.z, first: null, last: previous ?? null, cost: 0, score: Infinity },
  ];
  let best: Pose | undefined;
  for (let depth = 0; depth < 4; depth++) {
    const next: Pose[] = [];
    let arrival: Pose | undefined;
    for (const pose of frontier)
      for (const control of controls) {
        const predicted = { ...pose.motion };
        const predictedBody = { ...body, x: pose.x, z: pose.z };
        let x = pose.x,
          z = pose.z,
          traveled = 0,
          safe = true,
          arrived = false,
          direction =
            Math.abs(predicted.speed) > 0.1
              ? Math.sign(predicted.speed)
              : (pose.last?.direction ?? 0),
          switches = 0,
          remaining = Math.hypot(goal.x - x, goal.z - z);
        for (let tick = 0; tick < DRIVE_PLAN_TICKS; tick++) {
          // Match real surface transitions, including oil entered during an arc.
          const [localTraction, localSpeed] = terrainAt(x, z);
          const limit = goal.faceTarget
            ? localSpeed
            : approachSpeed(localSpeed, remaining, localTraction);
          const [dx, dz] = driveVehicle(
            predicted,
            kind,
            [goal.x - x, goal.z - z],
            limit,
            localTraction,
            control ?? undefined,
          );
          if (!canTravel(predictedBody, x + dx, z + dz)) {
            safe = false;
            break;
          }
          // Automatic steering (null control) can also reverse. Charge every actual
          // direction change, including changes within a single predicted arc.
          const nextDirection = Math.abs(predicted.speed) > 0.1 ? Math.sign(predicted.speed) : 0;
          if (nextDirection) {
            if (direction && nextDirection !== direction) switches++;
            direction = nextDirection;
          }
          x += dx;
          z += dz;
          predictedBody.x = x;
          predictedBody.z = z;
          traveled += Math.hypot(dx, dz);
          remaining = Math.hypot(goal.x - x, goal.z - z);
          arrived = goal.faceTarget
            ? remaining <= goal.faceTarget.range - 0.1 &&
              Math.abs(angleDifference(Math.atan2(goal.x - x, goal.z - z), predicted.angle)) <= 0.5
            : remaining < 0.005 &&
              Math.abs(predicted.speed) < 0.05 &&
              (!goal.faceDirection ||
                Math.abs(
                  angleDifference(
                    Math.atan2(goal.faceDirection.x - x, goal.faceDirection.z - z),
                    predicted.angle,
                  ),
                ) < 1);
          if (arrived) break;
        }
        if (!safe) continue;
        // A gear change must save meaningful travel to justify braking and restarting.
        const cost = pose.cost + traveled * 0.08 + switches * 1.5 + 0.015;
        const candidate: Pose = {
          motion: predicted,
          x,
          z,
          first: depth === 0 ? control : pose.first,
          last: control,
          cost,
          score: cost + (arrived ? 0 : heuristic(x, z, predicted)),
        };
        if (!best || candidate.score < best.score) best = candidate;
        if (arrived && (!arrival || candidate.score < arrival.score)) arrival = candidate;
        next.push(candidate);
      }
    // Compare successful maneuvers too, instead of accepting the first control order.
    if (arrival) return arrival.first;
    next.sort((a, b) => a.score - b.score);
    // Keep distinct positions/headings so one promising turn cannot erase its alternatives.
    const seen = new Set<string>();
    frontier = next
      .filter((p) => {
        const key = `${Math.round(p.x * 2)},${Math.round(p.z * 2)},${Math.round(p.motion.angle * 4)},${Math.sign(p.motion.speed)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 12);
    if (!frontier.length) break;
  }
  return best
    ? best.first
    : { direction: motion.speed > 0 ? -1 : 1, steer: motion.steer, throttle: 0 };
}
