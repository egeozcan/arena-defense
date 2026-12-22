import { VEHICLES, footprint, type OwnedVehicle } from '../sim/data';

/** Seconds from the player's click to the ground. */
export const FALL = 0.22;
export const HEIGHT = 1.7;
/** Seconds until the dust has gone, from the click. */
export const LASTS = FALL + 0.85;

export interface Pose {
  height: number;
  /** Vertical size. The width follows, so that the volume stays. */
  tall: number;
  /** Radians the vehicle rocks from side to side. */
  rock: number;
}
const REST: Pose = { height: 0, tall: 1, rock: 0 };

/** A heavy toy, `time` seconds after it was let go. */
export function arrivalPose(time: number, out: Pose = { ...REST }): Pose {
  if (time < FALL) {
    const t = Math.max(0, time) / FALL;
    out.height = HEIGHT * (1 - t * t);
    out.tall = 1 + 0.14 * t;
    out.rock = 0;
    return out;
  }
  const since = time - FALL;
  if (since > 0.6) return Object.assign(out, REST);
  const ring = Math.exp(-7.5 * since);
  // One hop on its springs, then it stands.
  out.height = since < 0.16 ? 0 : 0.16 * Math.max(0, Math.sin((since - 0.1) * 13)) * ring;
  out.tall = 1 - 0.3 * ring * Math.cos(since * 21);
  out.rock = 0.075 * ring * Math.sin(since * 17);
  return out;
}

export interface Arrival {
  time: number;
  x: number;
  z: number;
  angle: number;
  width: number;
  depth: number;
}

/**
 * Notices vehicles that the player has just put down. Loading a run, changing rounds or leaving the
 * garage moves vehicles too, but those have been standing there all along.
 */
export class Arrivals {
  readonly live = new Map<number, Arrival>();
  private known = new Map<number, string>();
  private open = false;

  note(fleet: readonly OwnedVehicle[], placing: boolean) {
    const drop = placing && this.open;
    const seen = new Map<number, string>();
    for (const v of fleet) {
      if (!v.placed) continue;
      const spot = `${v.x},${v.z}`;
      seen.set(v.id, spot);
      if (!drop || this.known.get(v.id) === spot) continue;
      const [w, d] = footprint(v);
      const [width, depth] = VEHICLES[v.kind].footprint;
      this.live.set(v.id, {
        time: 0,
        x: v.x + w / 2,
        z: v.z + d / 2,
        angle: v.rotation,
        width,
        depth,
      });
    }
    for (const id of this.live.keys()) if (!seen.has(id)) this.live.delete(id);
    this.known = seen;
    this.open = placing;
  }

  step(dt: number) {
    for (const [id, a] of this.live) if ((a.time += dt) > LASTS) this.live.delete(id);
  }
}
