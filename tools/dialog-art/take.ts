import {
  arenaFor,
  newRun,
  type ArenaKind,
  type BalloonKind,
  type VehicleKind,
} from '../../src/sim/data';
import type { AttackEvent, Balloon, ImpactEvent, PopEvent, SimVehicle } from '../../src/sim/engine';
import { PopRhythm } from '../../src/sim/pop-rush';
import { angleDifference, motionAt } from '../../src/sim/vehicle-motion';
import type { SimView } from '../../src/ui/sim-client';
import type { VehicleUpgrades } from '../../src/render/vehicle-appearance';
import { balloonHues } from '../../src/render/balloon-paint';

type Point = [number, number, number];

/**
 * A round that follows a script instead of rules. It has the fields of `SimView` that the
 * renderer reads, so the game draws it like any other round.
 */
export class Take {
  run;
  arena;
  tick = 1;
  balloons: Balloon[] = [];
  vehicles: SimVehicle[] = [];
  bales = [];
  events: PopEvent[] = [];
  attacks: AttackEvent[] = [];
  shots = [];
  impacts: ImpactEvent[] = [];
  winds = [];
  clouds = [];
  gust = { until: 0, dx: 0, dz: 0 };
  summary = null;
  rhythm = new PopRhythm();
  driverId: number | null = null;
  interpolation = 1;
  private ids = 0;

  constructor(arena: ArenaKind = 'barn') {
    this.run = newRun('easy', arena);
    this.arena = { ...arenaFor(arena), surfaces: [] };
  }
  get view() {
    return this as unknown as SimView;
  }
  get flightTick() {
    return this.tick - 1;
  }
  get effectTick() {
    return this.tick;
  }
  get pops() {
    return this.events.length;
  }

  vehicle(
    kind: VehicleKind,
    x: number,
    z: number,
    angle: number,
    upgrades: Partial<VehicleUpgrades> = {},
  ) {
    const v = {
      ...motionAt(angle),
      id: ++this.ids,
      kind,
      upgrades: { attack: 0, speed: 0, traction: 0, unique: 0, ...upgrades },
      spent: 0,
      placed: true,
      rotation: angle,
      targeting: 'Nearest',
      x,
      z,
      px: x,
      pz: z,
      toolAngle: angle,
      ptoolAngle: angle,
      firedTick: -1e6,
      pressRetraction: 0,
      boostUntil: 0,
      activeUntil: 0,
      state: 'idle',
    } as unknown as SimVehicle;
    this.vehicles.push(v);
    return v;
  }

  balloon(kind: BalloonKind, at: Point, layer = 1, armor = kind === 'armored') {
    const [x, y, z] = at;
    const b = {
      id: ++this.ids,
      kind,
      layer,
      maxLayer: layer,
      hp: 1,
      maxHp: 1,
      x,
      y,
      z,
      px: x,
      py: y,
      pz: z,
      spawned: -100,
      hitTick: -100,
      fleeing: false,
      regen: false,
      armor,
      dx: 0,
      dz: 1,
    } as unknown as Balloon;
    this.balloons.push(b);
    return b;
  }

  /** Puts a vehicle somewhere for this tick; wheels, dust and sway follow from the change. */
  move(v: SimVehicle, x: number, z: number, angle = v.angle) {
    const [dx, dz, turn] = [x - v.x, z - v.z, angleDifference(angle, v.angle)];
    const run = dx * Math.sin(angle) + dz * Math.cos(angle);
    const speed = run * 60;
    Object.assign(v, { x, z, px: x, pz: z, angle, pangle: angle });
    v.acceleration = (speed - v.speed) * 60;
    v.speed = speed;
    [v.vx, v.vz] = [dx * 60, dz * 60];
    v.travel += run;
    v.leftTravel += run - turn * 0.82;
    v.rightTravel += run + turn * 0.82;
    v.ptravel = v.travel;
    v.pleftTravel = v.leftTravel;
    v.prightTravel = v.rightTravel;
    v.yawRate = turn * 60;
    // The body leans against its own springs.
    const give = (now: number, goal: number) => now + (goal - now) * 0.12;
    v.pitch = v.ppitch = give(v.pitch, Math.max(-0.05, Math.min(0.05, -v.acceleration * 0.004)));
    v.roll = v.proll = give(v.roll, Math.max(-0.05, Math.min(0.05, v.yawRate * speed * 0.004)));
  }
  aim(v: SimVehicle, angle: number) {
    v.toolAngle = v.ptoolAngle = angle;
  }
  place(b: Balloon, x: number, y: number, z: number) {
    Object.assign(b, { x, y, z, px: x, py: y, pz: z });
  }

  /** The tool swings, with its sweep of light when `show` is on. */
  fire(v: SimVehicle, to: Point, show = true) {
    v.firedTick = this.tick;
    v.state = 'attacking';
    if (show)
      this.attacks.push({
        kind: v.kind,
        vehicleId: v.id,
        tick: this.tick,
        from: to,
        to,
        angle: v.toolAngle,
        heading: v.angle,
        center: [v.x, v.z],
      });
  }
  impact(
    v: SimVehicle,
    at: Point,
    material: ImpactEvent['material'],
    direction: Point = [Math.sin(v.toolAngle), 0.2, Math.cos(v.toolAngle)],
  ) {
    this.impacts.push({
      kind: v.kind,
      vehicleId: v.id,
      tick: this.tick,
      at,
      direction,
      material,
      radius: 0,
      popped: material !== 'armor',
    });
  }
  /** `kind` sets the size of the burst, where the balloon's own would fill the picture. */
  pop(b: Balloon, kind = b.kind) {
    this.balloons.splice(this.balloons.indexOf(b), 1);
    const { id, x, y, z } = b;
    this.events.push({
      id,
      x,
      y,
      z,
      kind,
      tick: this.tick,
      color: balloonHues(b.kind, b.layer).outer,
    });
    this.rhythm.pop(this.tick);
  }
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Smooth step from 0 to 1 while `t` runs from `from` to `to`. */
export const ramp = (t: number, from: number, to: number) => {
  const s = clamp((t - from) / (to - from));
  return s * s * (3 - 2 * s);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
