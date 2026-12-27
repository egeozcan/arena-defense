import type { Vector3 } from 'three';
import { BALLOONS } from '../sim/data';
import {
  driverAreaTargets,
  driverSide,
  driverTarget,
  driverViewAngle,
  isContactTool,
  type DriverInput,
} from '../sim/vehicle-pilot';
import { vehicleStats, vehicleTool } from '../sim/capabilities';
import type { SimView } from '../ui/sim-client';
import type { DriverRig } from './driver-rig';
import { reaches, reachOf } from './reach';

const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** Leaves `v` alone up to `from` and lets it approach `to` beyond that. */
const ease = (v: number, from: number, to: number) =>
  v <= from ? v : from + (to - from) * (1 - Math.exp((from - v) / (to - from)));

/** The direction in which things leave the middle of the driver's view. */
export interface Aside {
  x: number;
  y: number;
  z: number;
}
/**
 * Outward from the aiming mark and down, seen from the seat, for something at a point in
 * arena coordinates. `seed` picks the side of what is right on the mark.
 */
export function asideFrom(
  eye: Vector3,
  look: Vector3,
  x: number,
  y: number,
  z: number,
  seed: number,
  out: Aside,
) {
  const flat = Math.hypot(look.x, look.z) || 1,
    [rx, rz] = [-look.z / flat, look.x / flat];
  const [dx, dz] = [x - eye.x, z - eye.z];
  const ahead = Math.max(0.5, dx * look.x + (y - eye.y) * look.y + dz * look.z);
  let across = (dx * rx + dz * rz) / ahead;
  if (Math.abs(across) < 0.08) across = seed % 2 ? 0.08 : -0.08;
  // Further off there is room above the mark as well.
  const low = Math.min(1, Math.max(0, (7 - ahead) / 3));
  const side = Math.sign(across) * (0.55 + Math.min(0.45, Math.abs(across) * 2));
  out.x = rx * side;
  out.z = rz * side;
  out.y = 0.3 - 0.85 * low;
  return out;
}

interface Yield {
  size: number;
  glass: number;
  mark: number;
  seen: number;
}
const PLAIN: Yield = { size: 1, glass: 0, mark: 0, seen: 0 };

/**
 * Keeps the driver's view readable: what the tool is about to hit stays solid, and the next
 * one of those is outlined. Other balloons near the seat are drawn smaller, as if a little
 * further off, and turn to glass where they would hide the road or the tool.
 */
export class CabView {
  private readonly known = new Map<number, Yield>();
  private readonly zone = new Set<number>();
  private next = -1;
  private tick = -1;
  private frame = 0;
  private contact = false;

  constructor(
    readonly driverId: number,
    private readonly input: { current: DriverInput },
    private readonly rig: DriverRig,
  ) {}

  /** What the tool is after changes with the simulation, not with every frame. */
  private aim(sim: SimView) {
    if (sim.tick === this.tick) return;
    this.tick = sim.tick;
    this.zone.clear();
    const v = sim.vehicles.find((v) => v.id === this.driverId);
    if (!v) return void (this.next = -1);
    const ctx = { ...sim.run, tick: sim.tick };
    const input = this.input.current,
      side = driverSide(v, input),
      contact = isContactTool(v.kind),
      { range } = vehicleStats(v, ctx);
    let next = -1;
    if (contact) {
      // The strip the header is about to sweep.
      const angle = v.angle + (side === 'rear' ? Math.PI : 0),
        [fx, fz] = [Math.sin(angle), Math.cos(angle)],
        reach = reachOf(v, ctx),
        brim = v.kind === 'bulldozer' ? -0.2 : -0.36;
      let best = Infinity;
      for (const b of sim.balloons) {
        if (!reaches(reach, b.y, b.armor)) continue;
        const [dx, dz] = [b.x - v.x, b.z - v.z],
          ahead = dx * fx + dz * fz,
          aside = Math.abs(dx * fz - dz * fx);
        const { radius } = BALLOONS[b.kind];
        if (ahead < 0.9 || ahead > range + 3.4 || aside > 1.55 + radius) continue;
        this.zone.add(b.id);
        // One mark at a time, and it does not hop between two that are equally near.
        const cost = ahead + aside * 1.3 - (b.id === this.next ? 0.9 : 0);
        // Marked is only what the driver can see over the tool.
        const over = (b.y + radius * 0.6 - this.rig.eye.y) / ahead;
        if (cost < best && ahead > 1.5 && over > brim) [best, next] = [cost, b.id];
      }
    } else {
      const direct = driverTarget(v, input, sim.balloons);
      if (vehicleTool(v, ctx).cone)
        for (const b of driverAreaTargets(v, sim.balloons, driverViewAngle(v, input), side, ctx))
          this.zone.add(b.id);
      if (direct) {
        // What the driver points at stays as it is, also where the tool cannot get to it.
        this.zone.add(direct.id);
        if (
          reaches(reachOf(v, ctx), direct.y, direct.armor) &&
          Math.hypot(direct.x - v.x, direct.z - v.z) < range + 1
        )
          next = direct.id;
      }
    }
    this.next = next;
    this.contact = contact;
  }

  /** Works out all balloons for this frame. `delta` is the time since the last one. */
  update(sim: SimView, alpha: number, delta: number, calm: boolean) {
    this.aim(sim);
    this.frame++;
    const { rig, known } = this,
      [ex, ey, ez] = [rig.eye.x + sim.arena.width / 2, rig.eye.y, rig.eye.z + sim.arena.depth / 2];
    const quick = 1 - Math.exp(-Math.min(delta, 0.1) * 12);
    for (const b of sim.balloons) {
      const dx = b.px + (b.x - b.px) * alpha - ex,
        dy = b.py + (b.y - b.py) * alpha - ey,
        dz = b.pz + (b.z - b.pz) * alpha - ez,
        far = Math.hypot(dx, dy, dz);
      const own = known.get(b.id);
      if (far > 11 && b.id !== this.next) {
        if (own) known.delete(b.id);
        continue;
      }
      const { radius } = BALLOONS[b.kind],
        meant = this.zone.has(b.id),
        ahead = dx * rig.look.x + dy * rig.look.y + dz * rig.look.z;
      const wide = radius / Math.max(0.2, far),
        big = radius > 0.65 ? 1.25 : 1;
      // The wide lens stretches what is near the edge of the picture.
      const lens = Math.max(0.45, ahead / far) ** 1.5;
      const cap =
        (meant ? ease(wide / lens, 0.12, 0.18 * big) : ease(wide / lens, 0.075, 0.11 * big)) * lens;
      let glass = 0;
      if (!meant) {
        const off = Math.acos(Math.min(1, ahead / far));
        glass = Math.max(
          smooth(2.7, 1.5, far),
          0.8 *
            // Before a header the space is for the road, before a jet it holds what to aim at.
            (this.contact ? smooth(5.2, 3.4, far) : smooth(3.6, 2.4, far)) *
            smooth(0.36, 0.2, off - wide * 0.5),
        );
      }
      const size = (cap / wide) * smooth(0.55, 1.25, far);
      const mark = b.id === this.next ? 1 : 0;
      const y = own ?? { size, glass, mark: calm ? mark : 0, seen: 0 };
      if (!own) known.set(b.id, y);
      y.size += (size - y.size) * quick;
      y.glass += (glass - y.glass) * quick;
      y.mark += (mark - y.mark) * quick;
      y.seen = this.frame;
    }
    if (known.size > 40) for (const [id, y] of known) if (y.seen !== this.frame) known.delete(id);
  }

  of(id: number) {
    return this.known.get(id) ?? PLAIN;
  }
  /** These share an extra pass with others of their kind, so they are listed first. */
  special(id: number) {
    const y = this.known.get(id);
    return !!y && (y.glass > 0.02 || y.mark > 0.02);
  }
}
