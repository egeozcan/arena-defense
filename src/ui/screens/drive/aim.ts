import {
  canTargetBalloon,
  targetHeightRange,
  vehicleStats,
  vehicleTool,
} from '../../../sim/capabilities';
import type { VehicleKind } from '../../../sim/data';
import type { Balloon, SimVehicle } from '../../../sim/engine';
import { clearToolPath } from '../../../sim/projectiles';
import { angleDifference } from '../../../sim/vehicle-motion';
import {
  driverAreaTargets,
  driverSide,
  driverTarget,
  driverViewAngle,
  isContactTool,
  type DriverInput,
} from '../../../sim/vehicle-pilot';
import type { IconName } from '../../kit/Icon';
import type { SimView } from '../../sim-client';

/** What the player does with an aimed tool, and what the tool is doing meanwhile. */
const AIMED: Record<
  Exclude<VehicleKind, 'harvester' | 'bulldozer'>,
  [act: string, busy: string]
> = {
  sprayer: ['spray', 'Spraying'],
  excavator: ['dig', 'Digging'],
  crane: ['swing', 'Swinging'],
  baler: ['press', 'Pressing'],
  blower: ['blow', 'Blowing'],
  mixer: ['pour', 'Pouring'],
};

export interface Aim {
  /** The balloon the plate names. */
  target?: Balloon;
  /** Metres over the floor from the vehicle to it. */
  distance: number;
  /** ready: act now. idle: get into position. warn: this one will not pop like this. */
  tone: 'ready' | 'idle' | 'warn';
  icon: IconName;
  label: string;
}

const metres = (gap: number, where: string) =>
  gap < 1 ? `Just ${where} your reach` : `${Math.round(gap)} m ${where} your reach`;

/**
 * Two or three words for the driver: what to do about the balloon ahead. `next` is the one the
 * scene outlines, which always goes first, so that the picture and the words speak of the same one.
 */
export function readAim(
  v: SimVehicle,
  sim: Pick<SimView, 'arena' | 'balloons'> & Partial<Pick<SimView, 'run' | 'tick'>>,
  input: DriverInput,
  next?: Balloon,
): Aim {
  const ctx = sim.run ? { ...sim.run, tick: sim.tick } : undefined;
  const contact = isContactTool(v.kind),
    { cone } = vehicleTool(v, ctx),
    { range } = vehicleStats(v, ctx),
    side = driverSide(v, input);
  const touched = driverAreaTargets(
    v,
    sim.balloons,
    contact ? v.angle : driverViewAngle(v, input),
    contact ? side : undefined,
    ctx,
  );
  const target = next ?? touched[0] ?? driverTarget(v, input, sim.balloons);
  const distance = target ? Math.hypot(target.x - v.x, target.z - v.z) : 0;
  const say = (tone: Aim['tone'], icon: IconName, label: string): Aim => ({
    target,
    distance,
    tone,
    icon,
    label,
  });
  if (v.state === 'stuck') return say('warn', 'alert', 'Reverse with S and steer clear');
  if (!target)
    return contact
      ? say('idle', 'hit', 'Drive into balloons')
      : say('idle', 'target', 'Aim at a balloon');
  if (!touched.length && !canTargetBalloon(v, target.y, target.armor, ctx)) {
    const [low, high] = targetHeightRange(v, ctx);
    if (target.y > high) return say('warn', 'height', metres(target.y - high, 'above'));
    if (target.y < low) return say('warn', 'height', metres(low - target.y, 'below'));
    return say('warn', 'shield', 'Armor needs upgrades');
  }
  if (contact) {
    const facing = v.angle + (side === 'rear' ? Math.PI : 0),
      bearing = Math.atan2(target.x - v.x, target.z - v.z);
    return Math.abs(angleDifference(bearing, facing)) <= cone
      ? say('ready', 'hit', 'Drive into it')
      : say('idle', 'rot', 'Turn to face it');
  }
  const hold = `Hold to ${AIMED[v.kind as keyof typeof AIMED][0]}`;
  if (touched.length) return say('ready', 'mouse', hold);
  if (distance > range) return say('idle', 'range', `${Math.ceil(distance - range)} m closer`);
  if (cone) return say('idle', 'target', 'Aim at it');
  return clearToolPath(sim.arena, v, target, v.x, v.z, ctx)
    ? say('ready', 'mouse', hold)
    : say('warn', 'alert', 'Shot blocked by scenery');
}

/** What the tool is doing, with its name when it works by itself. The dial beside it shows how far it has recovered. */
export function toolState(
  v: SimVehicle,
  tick: number,
  firing: boolean,
): { tool?: string; text: string; icon: IconName; busy: boolean } {
  if (v.kind === 'harvester')
    return { tool: 'Header', text: 'always cutting', icon: 'hit', busy: true };
  if (v.kind === 'bulldozer')
    return { tool: 'Blade', text: 'always pushing', icon: 'hit', busy: true };
  if (v.pendingShots.length) return { text: 'Lining up', icon: 'target', busy: true };
  if (firing) return { text: AIMED[v.kind][1], icon: 'hit', busy: true };
  // Shorter breaks than this would only flicker.
  if (v.attackTick - tick > 12) return { text: 'Getting ready', icon: 'clock', busy: false };
  return { text: 'Ready', icon: 'check', busy: true };
}

/** Compass bearing in degrees, clockwise from north, which is the far wall in the arena view. */
export function bearingOf(angle: number) {
  return (((180 - (angle * 180) / Math.PI) % 360) + 360) % 360;
}
