import type { OwnedVehicle } from './data';
import { vehicleStats, vehicleTool, type StrategyContext } from './capabilities';

export function inWindCone(
  dx: number,
  dz: number,
  angle: number,
  range: number,
  halfAngle: number,
) {
  const distance = Math.hypot(dx, dz);
  return (
    distance <= range &&
    (distance < 0.01 ||
      (dx * Math.sin(angle) + dz * Math.cos(angle)) / distance >= Math.cos(halfAngle))
  );
}

type ToolTarget = { id: number; x: number; y: number; z: number };

// A rear header is a working tool, including when the only target is behind.
// Use the same facing rule before braking and immediately before the attack.
export function toolFacing(
  v: OwnedVehicle,
  bearing: number,
  angle: number,
  ctx?: StrategyContext,
) {
  if (v.kind !== 'harvester' && v.kind !== 'bulldozer') return true;
  const difference = Math.abs(Math.atan2(Math.sin(bearing - angle), Math.cos(bearing - angle)));
  const tolerance = v.kind === 'harvester' ? 0.85 : 0.7;
  return (
    difference <= tolerance || (vehicleTool(v, ctx).rear && Math.PI - difference <= tolerance)
  );
}

// Candidates already satisfy height/armor eligibility. Target splash can extend
// beyond arm range; a second hook must choose its own center within boom range.
export function toolVictims<T extends ToolTarget>(
  v: OwnedVehicle,
  target: T,
  candidates: T[],
  x: number,
  z: number,
  angle: number,
  ctx?: StrategyContext,
): T[] {
  const s = vehicleStats(v, ctx),
    tool = vehicleTool(v, ctx);
  if (v.kind === 'baler' || v.kind === 'mixer') return [];
  if (tool.cone) {
    const inCone = candidates.filter(
      (b) =>
        inWindCone(b.x - x, b.z - z, angle, s.range, tool.cone) ||
        (tool.rear && inWindCone(b.x - x, b.z - z, angle + Math.PI, s.range, tool.cone)),
    );
    if (tool.maxVictims > 0 && inCone.length > tool.maxVictims) {
      return [...inCone]
        .sort(
          (a, b) =>
            Number(b.id === target.id) - Number(a.id === target.id) ||
            Math.hypot(a.x - target.x, a.z - target.z) -
              Math.hypot(b.x - target.x, b.z - target.z) ||
            a.id - b.id,
        )
        .slice(0, tool.maxVictims);
    }
    return inCone;
  }
  const centers = [
    target,
    ...candidates.filter(
      (b) =>
        b.id !== target.id &&
        Math.hypot(b.x - x, b.z - z) <= s.range &&
        (tool.splash === 0 || Math.hypot(b.x - target.x, b.z - target.z) >= tool.splash),
    ),
  ].slice(0, tool.targets);
  return candidates.filter(
    (b) =>
      centers.some(
        (center) =>
          b.id === center.id ||
          (tool.splash > 0 && Math.hypot(b.x - center.x, b.z - center.z) < tool.splash),
      ) ||
      (tool.shockwave > 0 && b.y < 1 && Math.hypot(b.x - x, b.z - z) < tool.shockwave),
  );
}
