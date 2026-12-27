import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import {
  BALLOONS,
  LAYER_COLORS,
  MODES,
  VEHICLES,
  TARGETS,
  Random,
  arenaFor,
  cabHeight,
  footprint,
  grip,
  clearPosition,
  vehicleRadius,
  fitFleet,
  waveFor,
  balloonHeightRange,
  type AbilityKind,
  type Arena,
  type BalloonKind,
  type OwnedVehicle,
  type Obstacle,
  type VehicleKind,
  type Run,
  type Spawn,
  type TargetMode,
} from './data';
import { abilityCooldownTicks, vehicleAbilityCooldownTicks } from './economy';
import {
  conditionDriftScale,
  contractCap,
  contractDriftScale,
  contractHpScale,
  contractLabel,
  contractReward,
  crosswindStrength,
  gustLowerAmount,
  pitchforkRadius,
  popCashFactor,
  popRushConfig,
  regenIntervalTicks,
  roundPlan,
  speedClearDeadline,
  type ContractId,
  type RoundPlan,
} from './strategy';
import { hayContacts, hayDriveSpeed, hayHandling, hayOnSweep, touchesHay } from './hay';
import { findPath, pathCosts } from './pathfinding';
import { canTravel, trafficCells, yieldPath, type TrafficBody } from './traffic';
import {
  angleDifference,
  beginMotionTick,
  driveVehicle,
  finishMotionTick,
  motionAt,
  stopAtCollision,
  type VehicleMotion,
  type DriveControl,
  MAX_STEER,
} from './vehicle-motion';
import {
  driverTarget,
  driverAreaTargets,
  isContactTool,
  driverEye,
  driverMotionInput,
  isCrawler,
  driverViewAngle,
  neutralDriverInput,
  sanitizeDriverInput,
  type DriverInput,
} from './vehicle-pilot';
import {
  approachSpeed,
  chooseDriveControl,
  terrainTravelCost,
  DRIVE_PLAN_TICKS,
  HEADER_PLAN_TICKS,
} from './vehicle-driving';
import {
  balloonEntry,
  balloonTouches,
  chooseBalloonHeading,
  freePinchedBalloon,
} from './balloon-motion';
import { PopRhythm, POP_RUSH } from './pop-rush';
import {
  armorDamageFactor,
  canTargetBalloon,
  vehicleStats,
  vehicleTool,
  toolIntervalTicks,
  terrainSpeedFactor,
  terrainHandlingFactor,
  type StrategyContext,
} from './capabilities';
import { inWindCone, toolFacing, toolVictims } from './vehicle-tools';
import {
  clearToolPath,
  flight,
  firstBarrier,
  lineBarrier,
  offsetPoint,
  sample,
  entryFraction,
  splashReaches,
  type Point,
  type Shot,
  toolExtension,
  pressReach,
  PRESS,
} from './projectiles';
// World position of the working edge, independent of the selected victim.
function toolOrigin(v: SimVehicle, angle: number, rear: boolean): Point {
  const reach = toolExtension(v.upgrades.unique);
  const port = (d: number, y: number, heading = angle) => offsetPoint(v.x, v.z, heading, d, y);
  switch (v.kind) {
    case 'sprayer':
      return v.upgrades.unique === 5 ? port(0.65, 2.7, v.angle) : port(1.64, 0.93, v.angle);
    case 'blower': {
      const pivot = port(0.65, 2.2, v.angle);
      return offsetPoint(pivot[0], pivot[2], v.toolAngle, 0.6, pivot[1]);
    }
    case 'harvester':
      return port(1.95, rear ? 0.6 : v.upgrades.unique >= 2 ? 0.78 : 0.58);
    case 'bulldozer':
      return port(1.72, v.upgrades.unique >= 4 ? 1.08 : 0.78);
    case 'crane':
      return port(0.5 + 3.58 * reach, v.upgrades.unique >= 5 ? 2.95 : 2.7, v.toolAngle);
    case 'excavator': {
      // The teeth point back toward the cab from the bucket pin.
      const tip = port(0.3 + (3.25 - 0.65) * reach, 1.64, v.toolAngle);
      return offsetPoint(tip[0], tip[2], v.toolAngle + Math.PI / 2, 0.4, tip[1]);
    }
    default:
      throw new Error('Travelling shots use their flight origin');
  }
}
let initialization: Promise<void> | undefined;
export function initPhysics() {
  return (initialization ??= RAPIER.init());
}
export interface Balloon {
  id: number;
  kind: BalloonKind;
  layer: number;
  maxLayer: number;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  z: number;
  px: number;
  py: number;
  pz: number;
  float: number;
  baseFloat: number;
  spawned: number;
  hitTick: number;
  fleeing: boolean;
  regen: boolean;
  armor: boolean;
  acid: number;
  slowUntil: number;
  lowerUntil: number;
  dx: number;
  dz: number;
  nextTurn: number;
  dodgeUntil: number;
}
export interface SimVehicle extends OwnedVehicle, VehicleMotion {
  px: number;
  pz: number;
  aimAngle: number;
  toolAngle: number;
  ptoolAngle: number;
  target: number;
  attackTick: number;
  firedTick: number;
  pressRetraction: number;
  pendingShots: PendingShot[];
  nextSelect: number;
  nextPath: number;
  path: [number, number][];
  pops: number;
  boostUntil: number;
  overdriveUntil: number;
  activeUntil: number;
  cooldown: number;
  state: 'idle' | 'moving' | 'turning' | 'yielding' | 'attacking' | 'stuck' | 'clearing';
  wait: number;
  blockedTicks: number;
  nextDrivePlan: number;
  driveControl: DriveControl | null;
  driveGoal: [number, number] | null;
  driveFacing: boolean;
  yieldUntil: number;
  blacklist: Record<number, number>;
}
export interface Bale extends Obstacle {
  id: number;
}
export interface PopEvent {
  id: number;
  x: number;
  y: number;
  z: number;
  color: string;
  kind: BalloonKind;
  tick: number;
}
export interface AttackEvent {
  kind: VehicleKind;
  vehicleId: number;
  tick: number;
  from: Point;
  to: Point;
  angle: number;
  ability?: boolean;
  heading: number;
  center: [number, number];
}
type AimPoint = Pick<Balloon, 'x' | 'y' | 'z'>;
type PendingShot = { target: AimPoint; mode: 'aimed' | 'miss' | 'barrage' };
type ImpactMaterial =
  | Obstacle['kind']
  | 'wall'
  | 'ground'
  | 'rubber'
  | 'armor'
  | 'range'
  | 'spent'
  | 'splat'
  | 'crumble';
export interface ImpactEvent {
  kind: VehicleKind;
  vehicleId: number;
  tick: number;
  at: Point;
  direction: Point;
  material: ImpactMaterial;
  radius: number;
  popped: boolean;
}
export interface AirBurst {
  vehicleId: number;
  x: number;
  z: number;
  angle: number;
  range: number;
  halfAngle: number;
  min: number;
  max: number;
  rallyX: number;
  rallyZ: number;
  strength: number;
  started: number;
  until: number;
  vortex: boolean;
}
export type Command = {
  ability: AbilityKind | 'vehicle' | 'finish' | 'targeting' | 'pilot' | 'drive';
  input?: DriverInput;
  targeting?: TargetMode;
  x?: number;
  z?: number;
  dx?: number;
  dz?: number;
  vehicleId?: number;
};
export interface ContractResult {
  id: ContractId;
  title: string;
  met: boolean;
  cash: number;
  lives: number;
}
export interface Summary {
  cleared: boolean;
  reason: 'cleared' | 'timeout' | 'uncovered';
  pops: number;
  popCash: number;
  baseIncome: number;
  bonus: number;
  earned: number;
  livesLost: number;
  seconds: number;
  topVehicle: string;
  bestStreak: number;
  rushes: number;
  contract?: ContractResult;
}
export interface Replay {
  run: Run;
  commands: { tick: number; command: Command }[];
}
export function balloonLives(b: Pick<Balloon, 'kind' | 'layer'>) {
  return b.kind === 'layered' ? b.layer : BALLOONS[b.kind].lives;
}
export { vehicleStats } from './capabilities';
export class Simulation {
  world: RAPIER.World;
  arena: Arena;
  run: Run;
  plan: RoundPlan;
  surgeTick = 0;
  abilitiesUsed = 0;
  tick = 0;
  balloons: Balloon[] = [];
  vehicles: SimVehicle[] = [];
  bales: Bale[] = [];
  hayCrushed = 0;
  hayPushed = 0;
  private pushedHay = new Set<number>();
  private rawPopCash = 0;
  private surgeShifted = false;
  events: PopEvent[] = [];
  attacks: AttackEvent[] = [];
  shots: Shot[] = [];
  impacts: ImpactEvent[] = [];
  winds: AirBurst[] = [];
  summary: Summary | null = null;
  pops = 0;
  popCash = 0;
  rhythm = new PopRhythm();
  spawnIndex = 0;
  wave: Spawn[];
  rng: Random;
  nextId = 100;
  commands: { tick: number; command: Command }[] = [];
  queue: Command[] = [];
  driverId: number | null = null;
  driverInput = neutralDriverInput();
  abilityReady: Record<AbilityKind, number[]> = { gust: [], boost: [], pitchfork: [] };
  gust = { until: 0, dx: 0, dz: 0 };
  clouds: { x: number; z: number; until: number }[] = [];
  private deferred: { s: Spawn; at?: { x: number; y: number; z: number } }[] = [];
  private baleBodies = new Map<number, RAPIER.RigidBody>();
  private bodies = new Map<number, RAPIER.RigidBody>();
  private pool: RAPIER.RigidBody[] = [];
  private vbodies = new Map<number, RAPIER.RigidBody>();
  private yieldRequests = new Map<number, { requester: number; until: number }>();
  private movementProgress = new Map<number, { x: number; z: number; tick: number }>();
  constructor(
    run: Run,
    private readonly looseHay = true,
    surfaces = true,
  ) {
    const arena = arenaFor(run.arena, run.round, run.seed, run.mode);
    if (!looseHay) arena.obstacles = arena.obstacles.filter((o) => !o.loose);
    if (!surfaces) arena.surfaces = [];
    run = {
      ...run,
      fleet: fitFleet(arena, run.fleet),
    };
    this.run = structuredClone(run);
    this.plan = roundPlan(this.run);
    this.surgeTick = this.plan.surgeTick;
    this.arena = arena;
    this.rng = new Random(run.seed + run.round * 331);
    this.wave = waveFor(run.round, run.seed, run.mode, run.contract);
    this.rhythm = new PopRhythm(popRushConfig(this.run));
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;
    const a = this.arena;
    const fixed = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z),
      );
    };
    fixed(a.width / 2, -0.5, a.depth / 2, a.width, 1, a.depth);
    fixed(-0.5, a.ceiling / 2, a.depth / 2, 1, a.ceiling, a.depth);
    fixed(a.width + 0.5, a.ceiling / 2, a.depth / 2, 1, a.ceiling, a.depth);
    fixed(a.width / 2, a.ceiling / 2, -0.5, a.width, a.ceiling, 1);
    fixed(a.width / 2, a.ceiling / 2, a.depth + 0.5, a.width, a.ceiling, 1);
    fixed(a.width / 2, a.ceiling + 0.5, a.depth / 2, a.width, 1, a.depth);
    for (const o of a.obstacles) {
      if (o.loose) this.addHay(o as Bale);
      else fixed(o.x, o.h / 2, o.z, o.w, o.h, o.d);
    }
    for (const owned of run.fleet.filter((v) => v.placed)) {
      const [w, d] = footprint(owned);
      const v: SimVehicle = {
        ...structuredClone(owned),
        x: owned.x + w / 2,
        z: owned.z + d / 2,
        px: owned.x + w / 2,
        pz: owned.z + d / 2,
        ...motionAt(owned.rotation),
        aimAngle: owned.rotation,
        toolAngle: owned.rotation,
        ptoolAngle: owned.rotation,
        target: -1,
        attackTick: 0,
        firedTick: -1000,
        pressRetraction: 0,
        pendingShots: [],
        nextSelect: 0,
        nextPath: 0,
        path: [],
        pops: 0,
        boostUntil: 0,
        overdriveUntil: 0,
        activeUntil: 0,
        cooldown: 0,
        state: 'idle',
        wait: 0,
        blockedTicks: 0,
        nextDrivePlan: 0,
        driveControl: null,
        driveGoal: null,
        driveFacing: false,
        yieldUntil: 0,
        blacklist: {},
      };
      this.vehicles.push(v);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(v.x, 0.6, v.z),
      );
      // The kinematic origin is at the axle. Cover the cab as well as the tracks.
      const half = cabHeight(v) / 2;
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(half, vehicleRadius(v)).setTranslation(0, half - 0.6, 0),
        body,
      );
      this.vbodies.set(v.id, body);
    }
    for (const key of Object.keys(run.abilities) as AbilityKind[])
      this.abilityReady[key] = Array(run.abilities[key] === 2 ? 2 : 1).fill(0);
  }
  dispose() {
    this.world.free();
  }
  enqueue(command: Command) {
    this.queue.push(command);
  }
  get secondsLeft() {
    return Math.max(0, 180 - this.tick / 60);
  }
  get pending() {
    return this.wave.length - this.spawnIndex + this.deferred.length;
  }
  get surgeActive() {
    return this.surgeTick > 0 && this.tick >= this.surgeTick;
  }
  private strategyCtx(): StrategyContext {
    return {
      mode: this.run.mode,
      directives: this.run.directives,
      fleet: this.run.fleet,
      deployed: this.vehicles,
      tick: this.tick,
      contract: this.run.contract,
    };
  }
  private spawn(s: Spawn, at?: { x: number; y: number; z: number }) {
    if (this.balloons.length >= 300) {
      this.deferred.push({ s, at });
      return;
    }
    const a = this.arena;
    const gate = s.gate ?? (this.rng.next() < 0.5 ? 0 : 1);
    let x = at?.x ?? (gate === 0 ? 1.8 : a.width - 1.8);
    let z =
      at?.z ?? (s.lane === undefined ? 2 + this.rng.next() * (a.depth - 4) : s.lane * a.depth);
    if (!at) {
      // Dense packs must enter through an open aisle, with room for an attacking chassis.
      const entryX = gate === 0 ? 3 : a.width - 3;
      const clearEntry = (lane: number) =>
        clearPosition(a, entryX, lane, 1.4) &&
        clearPosition(a, x, lane, BALLOONS[s.kind].radius + 0.1);
      if (!clearEntry(z)) {
        const lanes = Array.from({ length: (a.depth - 4) * 2 + 1 }, (_, i) => 2 + i * 0.5);
        lanes.sort((left, right) => Math.abs(left - z) - Math.abs(right - z));
        z = lanes.find(clearEntry) ?? z;
      }
    }
    const [minHeight, maxHeight] = balloonHeightRange(
      s.kind,
      this.run.round,
      a,
      this.plan.conditions,
      this.run.mode,
    );
    // Fixed-height armor consumes no random draw, preserving seeded replays.
    let height =
      minHeight === maxHeight ? minHeight : minHeight + this.rng.next() * (maxHeight - minHeight);
    const entry = balloonEntry(
      a,
      this.vehicles,
      this.balloons,
      s.kind,
      {
        x,
        y: at?.y ?? height,
        z,
      },
      !at,
    );
    if (!entry) {
      this.deferred.push({ s, at });
      return;
    }
    ({ x, y: height, z } = entry);
    const hp =
      BALLOONS[s.kind].hp *
      (s.kind === 'basic' || s.kind === 'layered'
        ? 1
        : (1 + Math.max(0, this.run.round - 8) * MODES[this.run.mode].toughGrowth) *
          contractHpScale(this.run.mode, this.run.contract)) *
      (this.run.freeplay
        ? 1 + Math.max(0, this.run.round - MODES[this.run.mode].rounds) * 0.02
        : 1);
    const direction = Math.atan2(a.depth / 2 - z + (this.rng.next() - 0.5) * 6, a.width / 2 - x);
    const b: Balloon = {
      id: this.nextId++,
      kind: s.kind,
      layer: s.layer,
      maxLayer: s.layer,
      hp,
      maxHp: hp,
      x,
      y: height,
      z,
      px: x,
      py: height,
      pz: z,
      float: height,
      baseFloat: height,
      spawned: this.tick,
      hitTick: this.tick,
      fleeing: s.fleeing,
      regen: s.regen,
      armor: s.armor || s.kind === 'armored',
      acid: 0,
      slowUntil: 0,
      lowerUntil: 0,
      dx: Math.cos(direction),
      dz: Math.sin(direction),
      nextTurn: this.tick + 180 + Math.floor(this.rng.next() * 121),
      dodgeUntil: 0,
    };
    this.balloons.push(b);
    let body = this.pool.pop();
    if (body) {
      body.setEnabled(true);
      body.setTranslation({ x, y: height, z }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      body.collider(0).setShape(new RAPIER.Ball(BALLOONS[b.kind].radius));
    } else {
      body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(x, height, z)
          .setGravityScale(0)
          .setLinearDamping(0.4)
          .lockRotations(),
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.ball(BALLOONS[b.kind].radius).setDensity(0.2).setRestitution(0.6),
        body,
      );
    }
    this.bodies.set(b.id, body);
  }
  private eligible(v: SimVehicle, b: Balloon, checkBlacklist = true) {
    return (
      canTargetBalloon(v, b.y, b.armor, this.strategyCtx()) &&
      (!checkBlacklist || !(v.blacklist[b.id] > this.tick))
    );
  }
  private clearToolPosition(v: SimVehicle, b: Balloon, x = v.x, z = v.z) {
    return clearToolPath(this.arena, v, b, x, z, this.strategyCtx());
  }
  get canFinishEarly() {
    return (
      this.pending === 0 &&
      this.balloons.length > 0 &&
      this.tick > (this.wave.at(-1)?.tick ?? 0) + 180 &&
      !this.balloons.some((b) => this.vehicles.some((v) => this.eligible(v, b, false)))
    );
  }
  vehicleStatus(v: SimVehicle) {
    if (v.state === 'clearing') return 'Clearing hay';
    if (v.id === this.driverId)
      return v.state === 'stuck' ? 'Obstacle ahead · reverse and steer' : 'Player driving';
    if (v.yieldUntil > this.tick || v.state === 'yielding') return 'Yielding to traffic';
    if (v.state === 'turning') return 'Turning into position';
    if (v.wait > 0) return 'Waiting for traffic';
    const target = this.balloons.find((b) => b.id === v.target);
    if (target && this.eligible(v, target)) {
      if (v.state === 'stuck') return 'Replanning route';
      if (v.speed < -0.1) return `Reversing toward ${BALLOONS[target.kind].name}`;
      return `${v.state === 'attacking' ? 'Attacking' : 'Moving to'} ${BALLOONS[target.kind].name}`;
    }
    if (!this.balloons.length) return this.pending ? 'Waiting for balloons' : 'Wave cleared';
    if (this.balloons.some((b) => this.eligible(v, b, false))) return 'Replanning route';
    const s = vehicleStats(v, this.strategyCtx());
    if (!this.balloons.some((b) => b.y >= s.min - 0.15 && b.y <= s.max + 0.2))
      return `Out of reach · ${s.min}–${s.max} m`;
    return 'Armor needs upgrades';
  }
  private applyCommand(c: Command) {
    if (c.ability === 'pilot') {
      const next = this.vehicles.find((v) => v.id === c.vehicleId);
      if (c.vehicleId !== undefined && !next) return;
      for (const v of this.vehicles.filter((v) => v.id === this.driverId || v === next)) {
        v.target = -1;
        v.path = [];
        v.nextSelect = v.nextPath = v.nextDrivePlan = 0;
        v.yieldUntil = v.wait = v.blockedTicks = 0;
        v.driveControl = v.driveGoal = null;
        v.blacklist = {};
        v.pendingShots = v.pendingShots.filter((shot) => shot.mode === 'barrage');
        this.yieldRequests.delete(v.id);
        this.movementProgress.delete(v.id);
      }
      this.driverId = next?.id ?? null;
      this.driverInput = neutralDriverInput();
      return;
    }
    if (c.ability === 'drive') {
      const vehicle = this.vehicles.find((v) => v.id === this.driverId);
      if (c.vehicleId === this.driverId && c.input && vehicle)
        this.driverInput = sanitizeDriverInput(c.input, vehicle);
      return;
    }
    if (c.ability === 'finish') {
      if (this.canFinishEarly) this.finish('uncovered');
      return;
    }
    const v = this.vehicles.find((v) => v.id === c.vehicleId);
    if (c.ability === 'targeting') {
      if (!v || !c.targeting || !TARGETS.includes(c.targeting)) return;
      v.targeting = c.targeting;
      v.target = -1;
      v.nextSelect = 0;
      v.nextPath = 0;
      v.path = [];
      v.yieldUntil = 0;
      v.blacklist = {};
      // Keep the replay's initial configuration; this change is a timestamped command.
      return;
    }
    if (c.ability === 'vehicle') {
      if (!v || v.upgrades.unique < 3 || v.cooldown > this.tick) return;
      const ctx = this.strategyCtx();
      this.abilitiesUsed++;
      v.cooldown = this.tick + vehicleAbilityCooldownTicks(this.run, v.kind);
      if (v.kind === 'harvester') {
        v.activeUntil = this.tick + 180;
        const eligible = this.balloons.filter((b) => this.eligible(v, b));
        const target = eligible
          .map((b) => ({
            b,
            n: eligible.filter((o) => Math.hypot(o.x - b.x, o.z - b.z) < 3).length,
          }))
          .sort((a, b) => b.n - a.n || a.b.id - b.b.id)[0]?.b;
        if (target) {
          v.target = target.id;
          v.nextSelect = this.tick + 180;
          v.nextPath = 0;
        }
      }
      if (v.kind === 'sprayer') this.clouds.push({ x: v.x, z: v.z, until: this.tick + 360 });
      if (v.kind === 'excavator')
        for (const b of [...this.balloons])
          if (b.y < 2 && Math.hypot(b.x - v.x, b.z - v.z) < 4) this.hit(b, 3, v, true);
      if (v.kind === 'crane') {
        const b = this.balloons.find(
          (b) => Math.hypot(b.x - v.x, b.z - v.z) < vehicleStats(v, ctx).range && b.y > 2,
        );
        if (b) {
          b.lowerUntil = this.tick + 300;
          b.float = 2;
        }
      }
      if (v.kind === 'baler') {
        const target =
          this.balloons.find((b) => b.id === v.target) ??
          this.balloons
            .filter((b) => this.eligible(v, b, false))
            .sort(
              (a, b) =>
                Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z) || a.id - b.id,
            )[0];
        if (target) this.prepareShot(v, target, 'barrage');
      }
      if (v.kind === 'blower') {
        const s = vehicleStats(v, ctx);
        for (const b of this.balloons)
          if (b.y >= s.min && b.y <= s.max && Math.hypot(b.x - v.x, b.z - v.z) <= s.range) {
            b.float = Math.min(b.float, 1.2);
            b.lowerUntil = this.tick + 300;
          }
        this.recordAttack(
          v,
          [v.x, Math.min(this.arena.ceiling, s.max), v.z],
          [v.x, 1.2, v.z],
          v.angle,
          true,
        );
      }
      if (v.kind === 'bulldozer') {
        const s = vehicleStats(v, ctx);
        const victims = this.balloons.filter(
          (b) =>
            this.eligible(v, b, false) &&
            inWindCone(b.x - v.x, b.z - v.z, v.angle, s.range + 0.5, vehicleTool(v, ctx).cone),
        );
        v.firedTick = this.tick;
        for (const b of victims) this.hit(b, 3, v);
        this.recordAttack(
          v,
          [v.x, 1, v.z],
          [v.x + Math.sin(v.angle) * s.range, 1, v.z + Math.cos(v.angle) * s.range],
          v.angle,
          true,
        );
      }
      if (v.kind === 'mixer') {
        const s = vehicleStats(v, ctx);
        const target = this.balloons
          .filter((b) => this.eligible(v, b, false) && Math.hypot(b.x - v.x, b.z - v.z) <= s.range)
          .sort(
            (a, b) =>
              Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z) || a.id - b.id,
          )[0];
        if (target) {
          for (const b of [...this.balloons])
            if (this.eligible(v, b, false) && Math.hypot(b.x - target.x, b.z - target.z) < 2.5)
              this.hit(b, 2.5, v);
          this.recordAttack(
            v,
            [target.x, target.y + 2.5, target.z],
            [target.x, target.y, target.z],
            v.angle,
            true,
          );
        }
      }
      return;
    }
    const charges = this.abilityReady[c.ability],
      i = charges.findIndex((t) => t <= this.tick);
    if (i < 0) return;
    if (c.ability === 'boost' && !v) return;
    this.abilitiesUsed++;
    charges[i] = this.tick + abilityCooldownTicks(this.run, c.ability);
    if (c.ability === 'gust') {
      let dx = c.dx ?? 1,
        dz = c.dz ?? 0;
      const len = Math.hypot(dx, dz) || 1;
      const drop = gustLowerAmount(this.run);
      this.gust = { until: this.tick + 180, dx: dx / len, dz: dz / len };
      for (const b of this.balloons)
        if (b.kind === 'high') {
          b.float = Math.max(2, b.float - drop);
          b.lowerUntil = this.tick + 600;
        }
    }
    if (c.ability === 'boost' && v) {
      v.boostUntil = this.tick + 480;
      v.state = 'idle';
      v.path = [];
      v.yieldUntil = 0;
    }
    if (c.ability === 'pitchfork') {
      const radius = pitchforkRadius(this.run);
      for (const b of [...this.balloons])
        if (Math.hypot(b.x - (c.x ?? 0), b.z - (c.z ?? 0)) < radius) this.hit(b, 3, undefined, true);
    }
  }
  private hit(b: Balloon, amount: number, v?: SimVehicle, bypass = false, source?: Point) {
    if (!this.bodies.has(b.id)) return;
    const ctx = this.strategyCtx();
    const armored = b.armor;
    let factor = 1;
    if (b.armor && !bypass) {
      factor = v ? armorDamageFactor(v, ctx) : 0;
      if (v?.kind === 'sprayer' && v.upgrades.unique >= 4) {
        factor = Math.max(1, factor);
        if (++b.acid >= 3) b.armor = false;
      }
    }
    b.hp -= amount * factor;
    b.hitTick = this.tick;
    if (v?.kind === 'sprayer' && v.upgrades.unique >= 3) b.slowUntil = this.tick + 180;
    if ((v?.kind === 'bulldozer' || v?.kind === 'mixer') && v.upgrades.unique >= 3)
      b.slowUntil = this.tick + 120;
    if (v && factor > 0) {
      const from: Point = source ?? [v.x, 1, v.z];
      const at: Point = [b.x, b.y, b.z];
      // Start fragments on the near skin, where they remain visible on a survivor.
      const distance = Math.hypot(b.x - from[0], b.y - from[1], b.z - from[2]);
      if (distance > BALLOONS[b.kind].radius) {
        const scale = BALLOONS[b.kind].radius / distance;
        for (let i = 0; i < 3; i++) at[i] -= (at[i] - from[i]) * scale;
      }
      this.impact(v, armored ? 'armor' : 'rubber', from, at, 0, b.hp <= 0);
    }
    if (b.hp > 0) return;
    this.pops++;
    if (this.rhythm.pop(this.tick)) {
      // Let the whole fleet feel the ignition immediately, including heavy tools.
      for (const vehicle of this.vehicles)
        vehicle.attackTick = Math.min(vehicle.attackTick, this.tick + 6);
    }
    this.rawPopCash += BALLOONS[b.kind].cash;
    this.popCash = Math.round(this.rawPopCash * popCashFactor(this.run));
    if (v) {
      v.pops++;
      v.overdriveUntil = this.tick + 300;
    }
    this.events.push({
      id: b.id,
      x: b.x,
      y: b.y,
      z: b.z,
      color: b.kind === 'layered' ? LAYER_COLORS[b.layer - 1] : BALLOONS[b.kind].color,
      kind: b.kind,
      tick: this.tick,
    });
    const body = this.bodies.get(b.id)!;
    body.setEnabled(false);
    this.pool.push(body);
    this.bodies.delete(b.id);
    this.balloons = this.balloons.filter((x) => x.id !== b.id);
    if (
      b.kind === 'layered' &&
      b.layer > 1 &&
      !(v?.kind === 'excavator' && v.upgrades.unique === 5)
    ) {
      for (let i = 0; i < 2; i++)
        this.spawn(
          {
            tick: this.tick,
            kind: 'layered',
            layer: b.layer - 1,
            fleeing: b.fleeing,
            regen: b.regen,
            armor: b.armor,
          },
          { x: b.x + (i ? 0.35 : -0.35), y: b.y, z: b.z },
        );
    }
    if (b.kind === 'carrier')
      for (let i = 0; i < 3; i++)
        this.spawn(
          { tick: this.tick, kind: 'basic', layer: 1, fleeing: false, regen: false, armor: false },
          { x: b.x + (i - 1) * 0.5, y: 0.8, z: b.z },
        );
  }
  private prepareShot(v: SimVehicle, target: AimPoint, mode: PendingShot['mode']) {
    // Capture a tap even if the head is still coming around. A barrage may be
    // requested alongside a normal shot, but uses its own ability cooldown.
    if (mode !== 'barrage' && v.pendingShots.some((shot) => shot.mode !== 'barrage')) return;
    v.pendingShots.push({ target: { x: target.x, y: target.y, z: target.z }, mode });
  }
  private releaseShots() {
    const ctx = this.strategyCtx();
    for (const v of this.vehicles) {
      if (!v.pendingShots.length) continue;
      const { target, mode } = v.pendingShots[0];
      const angle = Math.atan2(target.x - v.x, target.z - v.z);
      if (Math.abs(angleDifference(angle, v.toolAngle)) > 0.12) continue;
      v.pendingShots.shift();
      v.toolAngle = angle;
      v.firedTick = this.tick;
      const s = vehicleStats(v, ctx),
        tool = vehicleTool(v, ctx);
      const kind = v.kind === 'baler' ? 'baler' : 'mixer';
      // Motion during a buffered turn cannot extend chassis-based reach.
      const distance = Math.min(s.range, Math.hypot(target.x - v.x, target.z - v.z));
      if (kind === 'baler')
        v.pressRetraction =
          PRESS.reach * toolExtension(v.upgrades.unique) - pressReach(v.upgrades.unique, distance);
      const aim = {
        x: v.x + Math.sin(angle) * distance,
        y: target.y,
        z: v.z + Math.cos(angle) * distance,
      };
      for (const spread of mode === 'barrage' ? [0, -0.22, 0.22] : [0]) {
        const path = flight(v, aim, this.arena.ceiling, spread, v.x, v.z, ctx);
        if (!spread) this.recordAttack(v, path.from, path.to, angle, mode === 'barrage');
        const shot: Shot = {
          ...path,
          kind,
          vehicleId: v.id,
          tick: this.tick,
          damage: kind === 'mixer' && mode === 'miss' ? 0 : s.damage,
          splash: kind === 'mixer' ? (mode === 'miss' ? 0 : tool.splash) : tool.burst,
          pierce: tool.pierce,
          hitIds: [],
        };
        const pivot: Point = [v.x, path.from[1], v.z];
        const blocked = lineBarrier(this.arena, pivot, path.from, path.radius);
        if (blocked) {
          const point = offsetPoint(
            v.x,
            v.z,
            angle,
            Math.hypot(path.from[0] - v.x, path.from[2] - v.z) * blocked.fraction,
            pivot[1],
          );
          this.land(shot, v, pivot, point, blocked.material);
        } else this.shots.push(shot);
      }
      if (mode !== 'barrage') this.recoverTool(v);
    }
  }
  private land(shot: Shot, v: SimVehicle, from: Point, at: Point, material: ImpactMaterial) {
    const radius = shot.splash;
    this.impact(v, material, from, at, radius);
    if (!radius || !shot.damage) return;
    for (const b of [...this.balloons]) {
      if (!splashReaches(this.arena, at, radius, b) || !this.eligible(v, b, false)) continue;
      this.hit(b, shot.damage * (shot.kind === 'baler' ? 0.5 : 1), v, false, at);
    }
  }
  private advanceShots() {
    this.shots = this.shots.filter((shot) => {
      const v = this.vehicles.find((v) => v.id === shot.vehicleId)!;
      const elapsed = this.tick - shot.tick;
      const start = (elapsed - 1) / shot.ticks,
        end = elapsed / shot.ticks;
      const barrier = firstBarrier(this.arena, shot, start, end);
      const from = sample(shot, start),
        to = sample(shot, barrier?.fraction ?? end);
      if (shot.kind === 'baler') {
        const contacts: { b: Balloon; t: number }[] = [];
        for (const b of this.balloons) {
          const t = entryFraction(b, from, to, shot.radius + BALLOONS[b.kind].radius);
          if (
            t <= 1 &&
            !shot.hitIds.includes(b.id) &&
            this.eligible(v, b, false) &&
            !lineBarrier(this.arena, from, [b.x, b.y, b.z])
          )
            contacts.push({ b, t });
        }
        contacts.sort((a, b) => a.t - b.t || a.b.id - b.b.id);
        for (const { b, t } of contacts) {
          shot.hitIds.push(b.id);
          this.hit(b, shot.damage, v, false, from);
          if (--shot.pierce === 0) {
            this.land(
              shot,
              v,
              from,
              sample(shot, start + t * ((barrier?.fraction ?? end) - start)),
              'spent',
            );
            return false;
          }
        }
      }
      if (!barrier && elapsed < shot.ticks) return true;
      const material =
        barrier?.material ??
        (shot.kind === 'baler'
          ? 'range'
          : to[1] <= 0.26
            ? 'ground'
            : !shot.damage
              ? 'crumble'
              : 'splat');
      this.land(shot, v, from, to, material);
      return false;
    });
  }
  private impact(
    v: SimVehicle,
    material: ImpactMaterial,
    from: Point,
    at: Point,
    radius = 0,
    popped = false,
  ) {
    const dx = at[0] - from[0],
      dy = at[1] - from[1],
      dz = at[2] - from[2];
    const length = Math.hypot(dx, dy, dz) || 1;
    this.impacts.push({
      kind: v.kind,
      tick: this.tick,
      vehicleId: v.id,
      at,
      direction: [dx / length, dy / length, dz / length],
      material,
      radius,
      popped,
    });
  }
  private blow(v: SimVehicle, target: Pick<Balloon, 'x' | 'z'>) {
    const ctx = this.strategyCtx();
    const s = vehicleStats(v, ctx);
    const halfAngle = vehicleTool(v, ctx).cone;
    const partner = this.vehicles
      .filter((other) => other.id !== v.id && other.kind !== 'blower')
      .sort(
        (a, b) =>
          Number(b.kind === 'baler') - Number(a.kind === 'baler') ||
          Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z) ||
          a.id - b.id,
      )
      .find(
        (other) =>
          Math.hypot(other.x - target.x, other.z - target.z) <=
          vehicleStats(other, ctx).range + s.range,
      );
    const reach = partner ? vehicleStats(partner, ctx).range * 0.65 : s.range + 2;
    const angle = partner?.aimAngle ?? v.aimAngle;
    this.winds.push({
      vehicleId: v.id,
      x: v.x,
      z: v.z,
      angle: v.aimAngle,
      range: s.range,
      halfAngle,
      min: s.min,
      max: s.max,
      rallyX: (partner?.x ?? v.x) + Math.sin(angle) * reach,
      rallyZ: (partner?.z ?? v.z) + Math.cos(angle) * reach,
      strength: vehicleTool(v, ctx).wind,
      started: this.tick,
      until: this.tick + 24,
      vortex: vehicleTool(v, ctx).vortex,
    });
  }
  private recordAttack(v: SimVehicle, from: Point, to: Point, angle: number, ability = false) {
    this.attacks.push({
      kind: v.kind,
      vehicleId: v.id,
      tick: this.tick,
      from,
      to,
      angle,
      ability,
      heading: v.angle,
      center: [v.x, v.z],
    });
  }

  private activate(v: SimVehicle, target: AimPoint | Balloon) {
    const ctx = this.strategyCtx();
    const miss = !('id' in target);
    if (v.kind === 'baler' || v.kind === 'mixer') {
      this.prepareShot(v, target, miss ? 'miss' : 'aimed');
      return;
    }
    const s = vehicleStats(v, ctx);
    const rear =
      vehicleTool(v, ctx).rear &&
      Math.cos(Math.atan2(target.x - v.x, target.z - v.z) - v.angle) < 0;
    const angle = isContactTool(v.kind) ? v.angle + (rear ? Math.PI : 0) : v.aimAngle;
    const from = toolOrigin(v, angle, rear);
    if (v.kind === 'blower') this.blow(v, target);
    v.firedTick = this.tick;
    this.recordAttack(v, from, [target.x, target.y, target.z], angle);
    if (!miss) {
      const victims = toolVictims(
        v,
        target,
        this.balloons.filter((b) => this.eligible(v, b)),
        v.x,
        v.z,
        isContactTool(v.kind) ? v.angle : angle,
        ctx,
      );
      for (const b of victims.sort((a, b) => a.id - b.id))
        this.hit(b, s.damage * (v.activeUntil > this.tick ? 2 : 1), v, false, [v.x, from[1], v.z]);
    }
    this.recoverTool(v);
  }
  private recoverTool(v: SimVehicle) {
    // Carry a sub-tick remainder across consecutive attacks. Rounding every
    // cooldown made fast tools lose entire upgrades (e.g. 4.4 vs 3.5 ticks).
    // After travelling or turning, start a fresh cooldown instead of banking shots.
    const start = v.attackTick > this.tick - 1 ? v.attackTick : this.tick;
    v.attackTick =
      start + toolIntervalTicks(v, this.boosted(v), this.rhythm.active(this.tick), this.strategyCtx());
  }
  private boosted(v: SimVehicle) {
    return (
      v.boostUntil > this.tick ||
      v.activeUntil > this.tick ||
      v.upgrades.speed === 5 ||
      (v.upgrades.speed >= 4 && v.overdriveUntil > this.tick)
    );
  }
  step() {
    if (this.summary) return;
    this.rhythm.update(this.tick);
    for (const c of this.queue) {
      this.commands.push({ tick: this.tick, command: structuredClone(c) });
      this.applyCommand(c);
    }
    this.queue = [];
    if (this.summary) return;
    // Retry each queued arrival at most once per tick. A blocked one may requeue itself.
    for (let left = this.deferred.length; left > 0 && this.balloons.length < 300; left--) {
      const entry = this.deferred.shift()!;
      this.spawn(entry.s, entry.at);
    }
    // Advance Surge 2 early after a 1.5 s breather if Surge 1 is cleared cleanly.
    if (
      !this.surgeShifted &&
      this.surgeTick > 0 &&
      this.balloons.length === 0 &&
      this.deferred.length === 0 &&
      this.spawnIndex < this.wave.length &&
      this.wave[this.spawnIndex].tick >= this.surgeTick
    ) {
      const shift = this.wave[this.spawnIndex].tick - (this.tick + 90);
      if (shift > 0) {
        for (let i = this.spawnIndex; i < this.wave.length; i++) this.wave[i].tick -= shift;
        this.surgeTick = this.tick + 90;
      }
      this.surgeShifted = true;
    }
    while (this.spawnIndex < this.wave.length && this.wave[this.spawnIndex].tick <= this.tick)
      this.spawn(this.wave[this.spawnIndex++]);
    const ctx = this.strategyCtx();
    const waveDrift =
      MODES[this.run.mode].drift *
      conditionDriftScale(this.run.mode, this.plan.archetype, this.plan.conditions) *
      contractDriftScale(this.run.mode, this.run.contract);
    const ambientWind = crosswindStrength(this.run.mode, this.plan.conditions, this.tick);
    const regenTicks = regenIntervalTicks(this.run.mode, this.plan.conditions);
    for (const b of this.balloons) {
      b.px = b.x;
      b.py = b.y;
      b.pz = b.z;
      const body = this.bodies.get(b.id)!;
      if (this.tick >= b.nextTurn) {
        const heading = chooseBalloonHeading(this.arena, b, this.vehicles, this.rng);
        b.dx = heading.dx;
        b.dz = heading.dz;
        if (heading.dodge) b.dodgeUntil = this.tick + 120;
        b.nextTurn = this.tick + 180 + Math.floor(this.rng.next() * 121);
      }
      if (b.lowerUntil && this.tick === b.lowerUntil) {
        b.float = b.baseFloat;
        b.lowerUntil = 0;
      }
      const driftSpeed =
        BALLOONS[b.kind].speed * waveDrift * (b.fleeing && b.dodgeUntil > this.tick ? 1.35 : 1);
      let dx = b.dx * driftSpeed,
        dz = b.dz * driftSpeed;
      const slow =
        b.slowUntil > this.tick ||
        this.clouds.some((c) => c.until > this.tick && Math.hypot(b.x - c.x, b.z - c.z) < 5);
      if (slow) {
        dx *= 0.4;
        dz *= 0.4;
      }
      if (this.gust.until > this.tick) {
        dx += this.gust.dx * 2;
        dz += this.gust.dz * 2;
      }
      if (ambientWind > 0) {
        const distDownwind = this.plan.windDir > 0 ? this.arena.width - b.x : b.x;
        const wallFade = Math.max(0, Math.min(1, (distDownwind - 2.5) / 3.5));
        const kindWind = b.kind === 'high' ? 1.2 : b.kind === 'armored' ? 0.55 : 1;
        dx += this.plan.windDir * ambientWind * wallFade * kindWind;
      }
      let windX = 0,
        windZ = 0;
      for (const wind of this.winds) {
        if (
          wind.until <= this.tick ||
          b.y < wind.min - 0.15 ||
          b.y > wind.max + 0.2 ||
          !inWindCone(b.x - wind.x, b.z - wind.z, wind.angle, wind.range, wind.halfAngle)
        )
          continue;
        const gathering = wind.vortex && this.tick - wind.started < 12;
        const rallyX = gathering ? wind.x + Math.sin(wind.angle) * wind.range * 0.65 : wind.rallyX;
        const rallyZ = gathering ? wind.z + Math.cos(wind.angle) * wind.range * 0.65 : wind.rallyZ;
        const gap = Math.max(1, Math.hypot(rallyX - b.x, rallyZ - b.z));
        windX += ((rallyX - b.x) / gap) * wind.strength;
        windZ += ((rallyZ - b.z) / gap) * wind.strength;
      }
      // Stacked blowers cannot pin a pack against a wall with unbounded wind speed.
      const windScale = Math.min(1, 6 / Math.max(0.01, Math.hypot(windX, windZ)));
      dx += windX * windScale;
      dz += windZ * windScale;
      for (const v of this.vehicles) {
        if (
          v.kind === 'harvester' &&
          v.upgrades.unique === 5 &&
          Math.hypot(b.x - v.x, b.z - v.z) < 4
        ) {
          dx += (v.x - b.x) * 0.5;
          dz += (v.z - b.z) * 0.5;
        }
        if (
          v.kind === 'crane' &&
          v.upgrades.unique >= 4 &&
          b.kind === 'carrier' &&
          Math.hypot(b.x - v.x, b.z - v.z) <= vehicleStats(v, ctx).range
        ) {
          b.slowUntil = Math.max(b.slowUntil, this.tick + 60);
          if (b.baseFloat > 3) {
            b.baseFloat = 3;
            if (b.lowerUntil <= this.tick) b.float = Math.min(b.float, b.baseFloat);
          }
        }
      }
      const vel = body.linvel();
      body.setLinvel(
        {
          x: vel.x * 0.92 + dx * 0.08,
          y: vel.y * 0.95 + (b.float - b.y) * 0.06,
          z: vel.z * 0.92 + dz * 0.08,
        },
        true,
      );
      if (b.regen && this.tick - b.hitTick >= regenTicks && this.tick % regenTicks === 0) {
        if (b.kind === 'layered' && b.layer < b.maxLayer) b.layer++;
        else b.hp = Math.min(b.maxHp, b.hp + 1);
      }
      if (
        this.looseHay &&
        b.kind === 'carrier' &&
        this.tick > b.spawned &&
        (this.tick - b.spawned) % 1200 === 0 &&
        this.bales.length < 20
      ) {
        const id = this.nextId++;
        const bale: Bale = {
          id,
          x: b.x,
          z: b.z,
          w: 1.4,
          d: 1,
          h: 0.9,
          kind: 'hay',
          loose: true,
          integrity: 1,
        };
        // A carrier cannot drop a bale inside scenery, traffic, existing hay or a low balloon.
        if (
          clearPosition(this.arena, bale.x, bale.z, 0.9) &&
          !this.vehicles.some((v) => touchesHay(bale, v.x, v.z, vehicleRadius(v))) &&
          !this.balloons.some((b) => balloonTouches(bale, BALLOONS[b.kind].radius, b.x, b.y, b.z))
        ) {
          this.arena.obstacles.push(bale);
          this.addHay(bale);
          this.invalidateHayRoutes();
        }
      }
    }
    const traffic = this.vehicles.map((v) => ({
      id: v.id,
      x: v.x,
      z: v.z,
      radius: vehicleRadius(v),
      vehicle: v,
    }));
    const claimed = new Set<number>();
    // A soft reservation avoids several mixers lobbing at the same one-hit
    // target during the flight window. Keep firing if no alternative is near.
    const incoming = this.shots.filter((shot) => shot.kind === 'mixer' && shot.damage > 0);
    const covered = (b: Balloon) =>
      incoming.some(
        (shot) =>
          shot.damage >= b.hp &&
          !b.armor &&
          Math.hypot(b.x - shot.to[0], b.y - shot.to[1], b.z - shot.to[2]) < shot.splash * 0.8,
      );
    // Rotate right of way so insertion order cannot starve the same vehicle forever.
    const priority = Math.floor(this.tick / 90) % Math.max(1, this.vehicles.length);
    const ordered = [...this.vehicles.slice(priority), ...this.vehicles.slice(0, priority)];
    for (const v of ordered) {
      if (!this.movementProgress.has(v.id) || v.state === 'idle' || v.state === 'attacking')
        this.movementProgress.set(v.id, { x: v.x, z: v.z, tick: this.tick });
      v.px = v.x;
      v.pz = v.z;
      beginMotionTick(v);
      v.ptoolAngle = v.toolAngle;
      const s = vehicleStats(v, ctx);
      if (v.id === this.driverId) {
        this.drivePlayer(
          v,
          traffic.find((body) => body.id === v.id)!,
          traffic,
        );
        continue;
      }
      if (
        this.tick >= v.nextSelect ||
        !this.balloons.some((b) => b.id === v.target && this.eligible(v, b))
      ) {
        let candidates = this.balloons.filter((b) => this.eligible(v, b));
        const distances = new Map(candidates.map((b) => [b.id, Math.hypot(b.x - v.x, b.z - v.z)]));
        // In-range targets have zero approach cost and always outrank distant
        // targets. Avoid searching the whole arena while already able to fire.
        const local =
          v.targeting === 'Nearest'
            ? candidates.filter(
                (b) => distances.get(b.id)! <= s.range && this.clearToolPosition(v, b),
              )
            : [];
        if (local.length) {
          const fresh =
            v.kind === 'mixer' && incoming.length ? local.filter((b) => !covered(b)) : local;
          candidates = fresh.length ? fresh : local;
        }
        const costs =
          v.targeting === 'Nearest' && candidates.length > 0 && !local.length
            ? pathCosts(this.arena, v.x, v.z, s.traction, vehicleRadius(v), v, ctx)
            : null;
        // Vehicles need a reachable firing position, not a path onto the balloon's cell.
        const approach = new Map(
          candidates.map((b) => {
            if (!costs || (distances.get(b.id)! <= s.range && this.clearToolPosition(v, b)))
              return [b.id, 0];
            let best = Infinity;
            for (
              let z = Math.max(1, Math.floor(b.z - s.range));
              z < Math.min(this.arena.depth - 1, Math.ceil(b.z + s.range));
              z++
            )
              for (
                let x = Math.max(1, Math.floor(b.x - s.range));
                x < Math.min(this.arena.width - 1, Math.ceil(b.x + s.range));
                x++
              )
                if (
                  costs[z * this.arena.width + x] < best &&
                  Math.hypot(x + 0.5 - b.x, z + 0.5 - b.z) <= s.range - 0.15 &&
                  this.clearToolPosition(v, b, x + 0.5, z + 0.5)
                )
                  best = Math.min(best, costs[z * this.arena.width + x]);
            return [b.id, best];
          }),
        );
        if (costs) candidates = candidates.filter((b) => Number.isFinite(approach.get(b.id)));
        candidates.sort((a, b) => {
          let priority = 0;
          switch (v.targeting) {
            case 'Strongest':
              priority =
                (b.kind === 'layered' ? b.layer : b.hp) - (a.kind === 'layered' ? a.layer : a.hp);
              break;
            case 'Highest':
              priority = b.y - a.y;
              break;
            case 'Oldest':
              priority = a.spawned - b.spawned;
              break;
            case 'Most lives':
              priority = balloonLives(b) - balloonLives(a);
              break;
            default:
              priority = approach.get(a.id)! - approach.get(b.id)!;
          }
          return (
            priority ||
            distances.get(a.id)! - distances.get(b.id)! ||
            Number(claimed.has(a.id)) - Number(claimed.has(b.id)) ||
            a.id - b.id
          );
        });
        const previous = v.target;
        v.target = candidates[0]?.id ?? -1;
        if (previous !== v.target && v.yieldUntil <= this.tick) {
          v.nextPath = 0;
          v.nextDrivePlan = 0;
          v.path = [];
        }
        v.nextSelect = this.tick + (v.upgrades.speed >= 3 ? 8 : 12);
      }
      const target = this.balloons.find((b) => b.id === v.target);
      const body = traffic.find((body) => body.id === v.id)!;
      const request = this.yieldRequests.get(v.id);
      if (request) {
        const requester = this.vehicles.find((other) => other.id === request.requester);
        if (request.until <= this.tick || !requester) {
          this.yieldRequests.delete(v.id);
        } else if (v.yieldUntil <= this.tick) {
          const destination = this.balloons.find((b) => b.id === requester.target);
          const angle = destination
            ? Math.atan2(destination.x - requester.x, destination.z - requester.z)
            : requester.angle;
          const path = yieldPath(this.arena, body, angle, traffic, ctx);
          if (path.length) {
            v.path = path;
            v.yieldUntil = this.tick + 150;
            v.nextPath = v.yieldUntil;
            v.wait = 0;
          }
        }
      }
      const yielding = v.yieldUntil > this.tick && v.path.length > 0;
      if (!target && !yielding) {
        v.state = 'idle';
        v.wait = 0;
        this.moveVehicle(
          v,
          body,
          traffic,
          null,
          0,
          terrainHandlingFactor(v, grip(this.arena, v.x, v.z), ctx),
        );
        continue;
      }
      if (target) {
        claimed.add(target.id);
        v.aimAngle = Math.atan2(target.x - v.x, target.z - v.z);
      }
      // Once we have pulled aside, leave the exit free until the blocker is clear.
      const givingWay = [...this.yieldRequests].some(([id, request]) => {
        const other = this.vehicles.find((vehicle) => vehicle.id === id)!;
        return request.requester === v.id && other.yieldUntil > this.tick && other.path.length > 0;
      });
      if (givingWay && !yielding) {
        v.state = 'yielding';
        v.wait = 1;
        v.nextPath = 0;
        v.path = [];
        stopAtCollision(v);
        finishMotionTick(v, 0, 0);
        this.aimTool(v);
        this.vbodies.get(v.id)!.setNextKinematicTranslation({ x: v.x, y: 0.6, z: v.z });
        continue;
      }
      const dist = target ? Math.hypot(target.x - v.x, target.z - v.z) : Infinity;
      const frontTool = v.kind === 'harvester' || v.kind === 'bulldozer';
      const headerFacing = toolFacing(v, v.aimAngle, v.angle, ctx);
      const clearShot = !target || this.clearToolPosition(v, target);
      if (
        target &&
        dist <= s.range &&
        this.eligible(v, target) &&
        headerFacing &&
        clearShot &&
        !yielding
      ) {
        v.state = 'attacking';
        v.nextDrivePlan = 0;
        v.driveControl = null;
        v.wait = 0;
        v.blockedTicks = 0;
        this.moveVehicle(
          v,
          body,
          traffic,
          null,
          0,
          terrainHandlingFactor(v, grip(this.arena, v.x, v.z), ctx),
        );
        if (
          this.tick >= v.attackTick &&
          toolFacing(v, Math.atan2(target.x - v.x, target.z - v.z), v.angle, ctx)
        )
          this.activate(v, target);
      } else {
        v.state = 'moving';
        if (target && (this.tick >= v.nextPath || !v.path.length) && !yielding) {
          v.path = findPath(
            this.arena,
            v.x,
            v.z,
            target.x,
            target.z,
            s.traction,
            trafficCells(this.arena, body, traffic),
            s.range - 0.15,
            vehicleRadius(v),
            v.kind === 'baler' || v.kind === 'mixer'
              ? (x, z) => this.clearToolPosition(v, target, x, z)
              : undefined,
            v,
            ctx,
          );
          v.nextPath = this.tick + 45;
          const end = v.path.at(-1);
          if (!end || Math.hypot(end[0] - target.x, end[1] - target.z) > s.range)
            this.requestTraffic(v, body, traffic);
        }
        while (
          v.path.length &&
          Math.hypot(v.path[0][0] - v.x, v.path[0][1] - v.z) <
            (v.path.length === 1 ? 0.005 : 0.36) &&
          (v.path.length !== 1 || Math.abs(v.speed) < 0.05)
        )
          v.path.shift();
        // Look through visible waypoints so tires can follow curves instead of every grid corner.
        let point = v.path[0];
        const lookahead = Math.max(3, Math.abs(v.speed) * 0.55);
        let routeCost =
          point && this.arena.surfaces?.length
            ? terrainTravelCost(this.arena, v, v.x, v.z, point[0], point[1], ctx)
            : 0;
        for (let i = 1; i < v.path.length; i++) {
          const candidate = v.path[i];
          if (Math.hypot(candidate[0] - v.x, candidate[1] - v.z) > lookahead) break;
          if (!canTravel(this.arena, body, candidate[0], candidate[1], traffic, ctx)) break;
          if (this.arena.surfaces?.length) {
            const previous = v.path[i - 1];
            routeCost += terrainTravelCost(
              this.arena,
              v,
              previous[0],
              previous[1],
              candidate[0],
              candidate[1],
              ctx,
            );
            // Smoothing must preserve the cheap dry lane selected by A*.
            if (
              terrainTravelCost(this.arena, v, v.x, v.z, candidate[0], candidate[1], ctx) >
              routeCost * 1.05
            )
              break;
          }
          point = candidate;
          v.path.splice(0, i);
          i = 0;
        }
        const aligningHeader = target && frontTool && !yielding && dist <= s.range + 1;
        if (aligningHeader) point = [target.x, target.z];
        if (point) {
          const { speed, traction } = this.movementStats(v, body);
          const wheeled = v.kind !== 'excavator' && v.kind !== 'crane' && v.kind !== 'bulldozer';
          if (
            wheeled &&
            (v.driveFacing !== !!aligningHeader ||
              !v.driveGoal ||
              Math.hypot(point[0] - v.driveGoal[0], point[1] - v.driveGoal[1]) > 1)
          )
            v.nextDrivePlan = 0;
          if (wheeled && this.tick >= v.nextDrivePlan) {
            v.driveGoal = [...point];
            v.driveFacing = !!aligningHeader;
            v.driveControl = chooseDriveControl(
              v,
              v.kind,
              this.arena,
              body,
              traffic,
              {
                x: point[0],
                z: point[1],
                faceDirection:
                  target && v.kind === 'harvester' && !yielding
                    ? { x: target.x, z: target.z }
                    : undefined,
                faceTarget: aligningHeader
                  ? { x: target.x, z: target.z, range: s.range }
                  : undefined,
              },
              speed,
              traction,
              v.driveControl,
              ctx,
            );
            // Finish cruising arcs, but react sooner while lining up the front cutter.
            v.nextDrivePlan = this.tick + (aligningHeader ? HEADER_PLAN_TICKS : DRIVE_PLAN_TICKS);
          }
          const drivingSpeed = wheeled
            ? aligningHeader
              ? speed
              : approachSpeed(speed, Math.hypot(point[0] - v.x, point[1] - v.z), traction)
            : speed;
          if (
            this.moveVehicle(
              v,
              body,
              traffic,
              [point[0] - v.x, point[1] - v.z],
              drivingSpeed,
              traction,
              wheeled ? (v.driveControl ?? undefined) : undefined,
            )
          ) {
            v.wait = 0;
            const progress = this.movementProgress.get(v.id)!;
            if (Math.hypot(v.x - progress.x, v.z - progress.z) > 0.6)
              this.movementProgress.set(v.id, { x: v.x, z: v.z, tick: this.tick });
            else if (wheeled && this.tick - progress.tick >= 180) {
              // Small forward/reverse loops are blocked even when every individual sweep clears.
              this.movementProgress.set(v.id, { x: v.x, z: v.z, tick: this.tick });
              v.nextDrivePlan = 0;
              v.driveControl = null;
              this.requestTraffic(v, body, traffic);
              const escape = yieldPath(this.arena, body, v.angle, traffic, ctx);
              if (escape.length) {
                v.path = escape;
                v.yieldUntil = this.tick + 150;
                v.nextPath = v.yieldUntil;
              }
            }
            if (Math.abs(v.speed) < 0.05 && Math.abs(v.yawRate) > 0.1) v.state = 'turning';
            if (
              !aligningHeader &&
              v.path[0] === point &&
              Math.hypot(point[0] - v.x, point[1] - v.z) < (v.path.length === 1 ? 0.005 : 0.36) &&
              (v.path.length !== 1 || Math.abs(v.speed) < 0.05)
            )
              v.path.shift();
            if (!v.path.length && v.yieldUntil > this.tick) {
              v.yieldUntil = 0;
              v.nextPath = 0;
              this.yieldRequests.delete(v.id);
            }
          } else {
            this.recoverTraffic(v, body, traffic);
          }
        } else {
          this.moveVehicle(
            v,
            body,
            traffic,
            null,
            0,
            terrainHandlingFactor(v, grip(this.arena, v.x, v.z), ctx),
          );
          if (yielding) {
            v.yieldUntil = 0;
            v.nextPath = 0;
            this.yieldRequests.delete(v.id);
          } else this.recoverTraffic(v, body, traffic);
        }
      }
      this.vbodies.get(v.id)!.setNextKinematicTranslation({ x: v.x, y: 0.6, z: v.z });
    }
    this.advanceShots();
    this.releaseShots();
    this.winds = this.winds.filter((wind) => wind.until > this.tick);
    this.world.step();
    for (const b of this.balloons) {
      const body = this.bodies.get(b.id)!;
      let p = body.translation();
      const clear = freePinchedBalloon(this.arena, this.vehicles, b.kind, p);
      if (clear) {
        body.setTranslation(clear, true);
        p = body.translation();
      }
      b.x = p.x;
      b.y = p.y;
      b.z = p.z;
    }
    this.events = this.events.filter((e) => this.tick - e.tick < 72);
    this.attacks = this.attacks.filter((e) => this.tick - e.tick < 30);
    if (this.attacks.length > 192) this.attacks.splice(0, this.attacks.length - 192);
    this.impacts = this.impacts.filter((e) => this.tick - e.tick < 30);
    if (this.impacts.length > 256) this.impacts.splice(0, this.impacts.length - 256);
    this.tick++;
    if (
      this.tick >= 10800 ||
      (this.spawnIndex === this.wave.length && !this.balloons.length && !this.deferred.length)
    ) {
      this.finish(this.balloons.length === 0 && this.pending === 0 ? 'cleared' : 'timeout');
    }
  }
  private addHay(bale: Bale) {
    this.bales.push(bale);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(bale.x, bale.h / 2, bale.z),
    );
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(bale.w / 2, bale.h / 2, bale.d / 2), body);
    this.baleBodies.set(bale.id, body);
  }
  private removeHay(bale: Bale) {
    const body = this.baleBodies.get(bale.id);
    if (body) this.world.removeRigidBody(body);
    this.baleBodies.delete(bale.id);
    this.bales = this.bales.filter((b) => b.id !== bale.id);
    this.arena.obstacles = this.arena.obstacles.filter((o) => o !== bale);
    this.hayCrushed++;
    this.invalidateHayRoutes();
  }
  private invalidateHayRoutes() {
    for (const vehicle of this.vehicles) {
      vehicle.nextPath = vehicle.nextSelect = vehicle.nextDrivePlan = 0;
    }
  }
  private moveVehicle(
    v: SimVehicle,
    body: TrafficBody,
    traffic: TrafficBody[],
    goal: [number, number] | null,
    speed: number,
    traction: number,
    control?: DriveControl,
  ) {
    const ctx = this.strategyCtx();
    let [dx, dz] = driveVehicle(v, v.kind, goal, speed, traction, control);
    const handling = hayHandling(v, ctx);
    if (
      handling.mode === 'push' &&
      this.bales.some((b) => touchesHay(b, v.x + dx, v.z + dz, body.radius))
    ) {
      const scale = Math.min(1, handling.pushSpeed / 60 / Math.max(1e-9, Math.hypot(dx, dz)));
      dx *= scale;
      dz *= scale;
      v.speed *= scale;
      v.vx *= scale;
      v.vz *= scale;
    }
    let clear = canTravel(this.arena, body, v.x + dx, v.z + dz, traffic, ctx);
    const contacts = !clear
      ? null
      : hayOnSweep(this.arena, body, v.x + dx, v.z + dz)
        ? hayContacts(this.arena, body, v.x + dx, v.z + dz, traffic, Math.hypot(dx, dz), ctx)
        : [];
    if (contacts === null) clear = false;
    let clearing = false;
    if (contacts?.length) {
      for (const contact of contacts) {
        const bale = contact.bale as Bale;
        if (handling.mode === 'crush') {
          bale.integrity = Math.max(0, (bale.integrity ?? 1) - handling.crushRate / 60);
          if (bale.integrity <= 0) this.removeHay(bale);
          else clearing = true;
        } else {
          bale.x = contact.x;
          bale.z = contact.z;
          this.baleBodies
            .get(bale.id)
            ?.setTranslation({ x: bale.x, y: bale.h / 2, z: bale.z }, true);
          this.pushedHay.add(bale.id);
          this.hayPushed = this.pushedHay.size;
          // Moving obstacles invalidate other vehicles' route and firing decisions.
          if (this.tick % 15 === 0) this.invalidateHayRoutes();
        }
      }
    }
    if (clear && !clearing) {
      v.x += dx;
      v.z += dz;
      body.x = v.x;
      body.z = v.z;
    } else {
      // Tracks can pivot away from a blocked step. Resetting their yaw every tick
      // leaves them edging into the same obstruction for seconds at a time.
      const pivot = isCrawler(v.kind);
      if (!pivot) v.angle = v.pangle;
      stopAtCollision(v, pivot);
      if (clearing) v.state = 'clearing';
      else v.nextDrivePlan = 0;
    }
    finishMotionTick(v, v.x - v.px, v.z - v.pz);
    this.aimTool(v);
    this.vbodies.get(v.id)!.setNextKinematicTranslation({ x: v.x, y: 0.6, z: v.z });
    return clear;
  }
  private aimTool(v: SimVehicle) {
    const pending = v.pendingShots[0];
    const projectile = v.kind === 'baler' || v.kind === 'mixer';
    if (projectile && this.tick - v.firedTick <= 2) return;
    const desired = pending
      ? Math.atan2(pending.target.x - v.x, pending.target.z - v.z)
      : v.id === this.driverId || v.state === 'attacking'
        ? v.aimAngle
        : v.angle;
    const step = projectile ? 0.32 : (v.kind === 'crane' ? 4 : 7) / 60;
    const turn = angleDifference(desired, v.toolAngle);
    v.toolAngle = angleDifference(v.toolAngle + Math.max(-step, Math.min(step, turn)), 0);
  }
  private movementStats(v: SimVehicle, body: TrafficBody) {
    const ctx = this.strategyCtx();
    const terrain = grip(this.arena, v.x, v.z);
    const multiplier = Math.min(
      2.5,
      (v.boostUntil > this.tick || v.activeUntil > this.tick ? 2 : 1) *
        (this.rhythm.active(this.tick) ? POP_RUSH.move : 1),
    );
    return {
      traction: terrainHandlingFactor(v, terrain, ctx),
      speed: hayDriveSpeed(
        this.arena,
        body,
        vehicleStats(v, ctx).speed * multiplier * terrainSpeedFactor(v, terrain, ctx),
        ctx,
      ),
    };
  }
  private drivePlayer(v: SimVehicle, body: TrafficBody, traffic: TrafficBody[]) {
    const ctx = this.strategyCtx();
    const input = this.driverInput;
    const motion = driverMotionInput(v, input);
    const contactTool = isContactTool(v.kind);
    const s = vehicleStats(v, ctx);
    const { speed, traction } = this.movementStats(v, body);
    v.aimAngle = angleDifference(driverViewAngle(v, input), 0);
    v.state =
      input.fire && !contactTool ? 'attacking' : input.throttle || input.steer ? 'moving' : 'idle';
    const clear = this.moveVehicle(v, body, traffic, null, input.brake ? 0 : speed, traction, {
      direction: motion.throttle < 0 ? -1 : 1,
      throttle: input.brake ? 0 : Math.abs(motion.throttle),
      steer: input.brake ? 0 : motion.steer * MAX_STEER,
    });
    v.wait = clear ? 0 : v.wait + 1;
    if (!clear) v.state = 'stuck';
    v.aimAngle = angleDifference(driverViewAngle(v, input), 0);
    const areaTarget = driverAreaTargets(
      v,
      this.balloons,
      contactTool ? v.angle : v.aimAngle,
      undefined,
      ctx,
    )[0];
    if (contactTool) {
      const contact = areaTarget;
      v.target = contact?.id ?? -1;
      if (contact && this.tick >= v.attackTick) {
        if (clear) v.state = 'attacking';
        this.activate(v, contact);
      }
      return;
    }
    const target = vehicleTool(v, ctx).cone ? areaTarget : driverTarget(v, input, this.balloons);
    v.target = target?.id ?? -1;
    if (
      input.fire &&
      target &&
      this.tick >= v.attackTick &&
      Math.hypot(target.x - v.x, target.z - v.z) <= s.range &&
      this.eligible(v, target, false) &&
      this.clearToolPosition(v, target)
    ) {
      v.state = 'attacking';
      this.activate(v, target);
    } else if (input.fire && this.tick >= v.attackTick) {
      // Tools still respond when you miss; bales and wind travel along your aim.
      // Direct-hit tools only emit feedback, never acquire an off-screen target.
      const angle = v.aimAngle;
      const [, eyeHeight, seat] = driverEye(v.kind);
      const forward = Math.cos(input.yaw) * seat;
      const reach = Math.sqrt(s.range ** 2 - (seat * Math.sin(input.yaw)) ** 2) - forward;
      const slope = Math.tan(input.pitch);
      const travel =
        v.kind === 'mixer' && slope < 0 ? Math.min(reach, (0.25 - eyeHeight) / slope) : reach;
      const point = {
        x: v.x + Math.sin(v.angle) * seat + Math.sin(angle) * travel,
        y: Math.max(0.25, Math.min(this.arena.ceiling - 0.5, eyeHeight + slope * travel)),
        z: v.z + Math.cos(v.angle) * seat + Math.cos(angle) * travel,
      };
      v.state = clear ? 'attacking' : 'stuck';
      this.activate(v, point);
    }
  }
  private requestTraffic(v: SimVehicle, body: TrafficBody, traffic: TrafficBody[]) {
    const ctx = this.strategyCtx();
    const target = this.balloons.find((b) => b.id === v.target);
    if (target) {
      // Ask parked traffic on the unobstructed attack route to pull aside.
      // Keep the request alive while we make room for it to leave a narrow bay.
      const s = vehicleStats(v, ctx);
      const route = findPath(
        this.arena,
        v.x,
        v.z,
        target.x,
        target.z,
        s.traction,
        new Set(),
        s.range - 0.15,
        body.radius,
        undefined,
        v,
        ctx,
      );
      let from = body;
      for (const [x, z] of route) {
        let requested = false;
        for (const other of traffic) {
          if (
            other.id === v.id ||
            !canTravel(this.arena, from, x, z, [from], ctx) ||
            canTravel(this.arena, from, x, z, [from, other], ctx)
          )
            continue;
          const blocker = this.vehicles.find((vehicle) => vehicle.id === other.id)!;
          if (blocker.state === 'idle' || blocker.state === 'attacking') {
            this.yieldRequests.set(other.id, { requester: v.id, until: this.tick + 300 });
            requested = true;
          }
        }
        if (requested) break;
        from = { ...body, x, z };
      }
    }
  }
  private recoverTraffic(v: SimVehicle, body: TrafficBody, traffic: TrafficBody[]) {
    if (isCrawler(v.kind) && Math.abs(v.yawRate) > 0.1) {
      v.state = 'turning';
      return;
    }
    v.wait++;
    v.blockedTicks++;
    v.state = Math.abs(angleDifference(v.angle, v.pangle)) > 0.001 ? 'turning' : 'stuck';
    v.nextDrivePlan = 0;
    if (v.wait > 0 && v.wait % (v.upgrades.traction >= 4 ? 10 : 20) === 0) {
      v.nextPath = 0;
      v.path = [];
      v.yieldUntil = 0;
    }
    if (v.wait >= (v.upgrades.traction >= 4 ? 30 : 60) || v.blockedTicks % 30 === 0) {
      this.requestTraffic(v, body, traffic);
      const path = yieldPath(this.arena, body, v.angle, traffic, this.strategyCtx());
      if (path.length) {
        v.path = path;
        v.yieldUntil = this.tick + 150;
        v.nextPath = v.yieldUntil;
        v.wait = 0;
      } else if (v.wait >= 180) {
        v.blacklist[v.target] = this.tick + 180;
        v.target = -1;
        v.nextSelect = 0;
        v.wait = 0;
      }
    }
  }
  private finish(reason: Summary['reason']) {
    const cleared = reason === 'cleared';
    const seconds = this.tick / 60;
    let bonus = cleared
      ? Math.min(MODES[this.run.mode].clearBonus, Math.floor(this.secondsLeft * 0.65))
      : 0;
    const base = 160 + this.run.round * 2;
    let contract: ContractResult | undefined;
    if (this.run.contract) {
      const id = this.run.contract;
      const deadline = speedClearDeadline(
        this.run.mode,
        this.run.arena,
        this.run.round,
        this.plan.conditions.includes('ambush'),
      );
      const met =
        cleared &&
        (id === 'hazard_pay' ||
          id === 'recovery_order' ||
          (id === 'speed_clear' && seconds <= deadline) ||
          (id === 'compact_crew' &&
            this.vehicles.length <= contractCap(this.run.mode, this.run.round)) ||
          (id === 'iron_discipline' && this.abilitiesUsed === 0));
      if (id === 'speed_clear' && !met) bonus = 0;
      const reward = contractReward(id, this.run.round, this.run.mode);
      contract = {
        id,
        title: contractLabel(id, this.run).name,
        met,
        cash: met ? reward.cash : 0,
        lives: met ? reward.lives : 0,
      };
    }
    const best = [...this.vehicles].sort((a, b) => b.pops - a.pops)[0];
    this.summary = {
      reason,
      cleared,
      pops: this.pops,
      popCash: this.popCash,
      baseIncome: base,
      bonus,
      earned: this.popCash + base + bonus + (contract?.cash ?? 0),
      livesLost:
        this.balloons.reduce((sum, b) => sum + balloonLives(b), 0) +
        this.deferred.reduce((sum, entry) => sum + balloonLives(entry.s), 0) +
        this.wave.slice(this.spawnIndex).reduce((sum, s) => sum + balloonLives(s), 0),
      seconds,
      topVehicle: best ? VEHICLES[best.kind].short : 'None',
      bestStreak: this.rhythm.bestStreak,
      rushes: this.rhythm.rushes,
      ...(contract ? { contract } : {}),
    };
  }
  replay(): Replay {
    return { run: structuredClone(this.run), commands: structuredClone(this.commands) };
  }
}
