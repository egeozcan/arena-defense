import {
  ARCHETYPES,
  hasDirective,
  hazardExtraFraction,
  isLeanActive,
  isLeanOverCap,
  roundPlanFor,
  unitCost,
  type ConditionId,
  type ContractId,
  type DirectiveId,
} from './strategy';

export type VehicleKind =
  'harvester' | 'sprayer' | 'excavator' | 'crane' | 'baler' | 'blower' | 'bulldozer' | 'mixer';
export type BalloonKind = 'basic' | 'layered' | 'armored' | 'high' | 'carrier';
export type Mode = 'easy' | 'medium' | 'hard';
export type ArenaKind = 'barn' | 'yard';
export type TargetMode = 'Nearest' | 'Strongest' | 'Highest' | 'Oldest' | 'Most lives';
export type PathName = 'attack' | 'speed' | 'traction' | 'unique';
export type AbilityKind = 'gust' | 'boost' | 'pitchfork';
export const MODES = {
  easy: {
    lives: 150,
    rounds: 20,
    multiplier: 0.85,
    description: 'Forgiving waves',
    crowd: 1,
    packScale: 1,
    spawnScale: 1,
    drift: 1,
    toughGrowth: 0,
    flee: { start: 15, chance: 0.12 },
    regen: { start: 18, chance: 0.06 },
    armor: { start: 35, chance: 0.1 },
    clearBonus: 100,
  },
  medium: {
    lives: 100,
    rounds: 40,
    multiplier: 1,
    description: 'Build a balanced fleet',
    crowd: 1.15,
    packScale: 1.15,
    spawnScale: 0.9,
    drift: 1.1,
    toughGrowth: 0.01,
    flee: { start: 12, chance: 0.18 },
    regen: { start: 16, chance: 0.1 },
    armor: { start: 30, chance: 0.15 },
    clearBonus: 85,
  },
  hard: {
    lives: 50,
    rounds: 60,
    multiplier: 1.08,
    description: 'Upgrade and use abilities',
    crowd: 1.35,
    packScale: 1.35,
    spawnScale: 0.78,
    drift: 1.2,
    toughGrowth: 0.018,
    flee: { start: 10, chance: 0.24 },
    regen: { start: 14, chance: 0.16 },
    armor: { start: 22, chance: 0.22 },
    clearBonus: 70,
  },
};
export const VEHICLES = {
  harvester: {
    name: 'Combine harvester',
    short: 'Harvester',
    role: 'Ground-level swarm control',
    cost: 400,
    color: '#e84332',
    speed: 7.8,
    traction: 0.5,
    min: 0,
    max: 1.5,
    range: 2.2,
    damage: 1,
    interval: 0.17,
    footprint: [2, 3],
    unique: 'Header',
    tool: 'CUT',
    description: 'Cuts low balloons. Cannot damage armor without upgrades.',
  },
  sprayer: {
    name: 'Crop sprayer',
    short: 'Sprayer',
    role: 'Mid-height crowd control',
    cost: 450,
    color: '#65ae3a',
    speed: 8.8,
    traction: 0.3,
    min: 0,
    max: 4,
    range: 5,
    damage: 1,
    interval: 0.34,
    footprint: [2, 2],
    unique: 'Chemicals',
    tool: 'SPRAY',
    description: 'Hits balloons in a cone. Chemicals upgrades add slowing and armor damage.',
  },
  excavator: {
    name: 'Excavator',
    short: 'Excavator',
    role: 'Armor breaker',
    cost: 550,
    color: '#ffcf1c',
    speed: 5.2,
    traction: 0.8,
    min: 0,
    max: 5,
    range: 5,
    damage: 4,
    interval: 0.52,
    footprint: [2, 2],
    unique: 'Hydraulics',
    tool: 'CRUSH',
    description: 'Deals full damage to armor. Hydraulics upgrades add splash damage.',
  },
  crane: {
    name: 'Mobile crane',
    short: 'Crane',
    role: 'High-altitude specialist',
    cost: 700,
    color: '#ff6b1e',
    speed: 4.6,
    traction: 0.6,
    min: 3,
    max: 12,
    range: 6,
    damage: 3,
    interval: 0.46,
    footprint: [2, 3],
    unique: 'Boom',
    tool: 'PIERCE',
    description: 'Reaches high balloons; cannot hit below 3 m. Boom upgrades add splash damage.',
  },
  baler: {
    name: 'Hay baler',
    short: 'Baler',
    role: 'Piercing ranged damage',
    cost: 500,
    color: '#8a55dc',
    speed: 6.8,
    traction: 0.55,
    min: 0,
    max: 4,
    range: 7,
    damage: 2,
    interval: 0.75,
    footprint: [2, 3],
    unique: 'Bale Press',
    tool: 'BALE',
    description: 'Launches travelling bales through lined-up balloons. Weak against armor.',
  },
  blower: {
    name: 'Blower truck',
    short: 'Blower',
    role: 'Balloon herding & support',
    cost: 600,
    color: '#39b8c9',
    speed: 7.2,
    traction: 0.45,
    min: 1.5,
    max: 12,
    range: 6,
    damage: 0.5,
    interval: 0.4,
    footprint: [2, 2],
    unique: 'Airflow',
    tool: 'GUST',
    description: 'Air bursts herd packs toward teammates. Cannot damage armor without upgrades.',
  },
  bulldozer: {
    name: 'Bulldozer',
    short: 'Dozer',
    role: 'Armored ground swarms',
    cost: 575,
    color: '#fbb81a',
    speed: 5.8,
    traction: 0.75,
    min: 0,
    max: 1.8,
    range: 2.8,
    damage: 1.5,
    interval: 0.35,
    footprint: [2, 3],
    unique: 'Blade',
    tool: 'PLOW',
    description:
      'Sweeps low packs with a broad blade. Deals 75% damage to armor, but has short reach.',
  },
  mixer: {
    name: 'Concrete mixer',
    short: 'Mixer',
    role: 'Mid-height area damage',
    cost: 675,
    color: '#3f86e0',
    speed: 6.2,
    traction: 0.55,
    min: 0,
    max: 5,
    range: 7,
    damage: 2,
    interval: 0.9,
    footprint: [2, 3],
    unique: 'Drum',
    tool: 'SPLAT',
    description: 'Lobs concrete into a small area. Slow firing and half damage to armor.',
  },
} satisfies Record<
  VehicleKind,
  {
    name: string;
    short: string;
    role: string;
    cost: number;
    color: string;
    speed: number;
    traction: number;
    min: number;
    max: number;
    range: number;
    damage: number;
    interval: number;
    footprint: number[];
    unique: string;
    tool: string;
    description: string;
  }
>;
export const BALLOONS = {
  basic: { name: 'Basic', hp: 1, radius: 0.4, color: '#fa3b46', lives: 1, cash: 1, speed: 0.95 },
  layered: { name: 'Layered', hp: 1, radius: 0.6, color: '#6f35dc', lives: 2, cash: 1, speed: 0.8 },
  armored: {
    name: 'Armored',
    hp: 6,
    radius: 0.7,
    color: '#5d718d',
    lives: 3,
    cash: 4,
    speed: 0.32,
  },
  high: {
    name: 'High-flyer',
    hp: 2,
    radius: 0.4,
    color: '#20bdf2',
    lives: 2,
    cash: 3,
    speed: 0.75,
  },
  carrier: {
    name: 'Hay carrier',
    hp: 4,
    radius: 0.9,
    color: '#ffc52b',
    lives: 5,
    cash: 5,
    speed: 0.5,
  },
};
// From the last layer to the outermost: a sunset, clear of the high-flyers' blue and of green.
export const LAYER_COLORS = ['#ffe95c', '#ff8f1f', '#e532b4', '#6f35dc'];
export const TARGETS: TargetMode[] = ['Nearest', 'Strongest', 'Highest', 'Oldest', 'Most lives'];
export const PATHS: PathName[] = ['attack', 'speed', 'traction', 'unique'];
// Mobility and terrain upgrades compete with buying another tool. Price them
// for their utility, rather than charging a damage-capstone price for grip.
export const PATH_COSTS: Record<PathName, number[]> = {
  attack: [0.3, 0.5, 0.9, 2, 4],
  speed: [0.2, 0.35, 0.7, 1.4, 2.5],
  traction: [0.15, 0.25, 0.5, 0.9, 1.6],
  unique: [0.3, 0.5, 1.2, 2.4, 4.5],
};
export function vehiclePrice(
  run: Pick<Run, 'mode' | 'directives'>,
  kind: VehicleKind,
): number {
  let factor = 1;
  if (hasDirective(run, 'fleet_logistics')) factor *= 0.8;
  if (
    run.mode !== 'easy' &&
    hasDirective(run, 'air_superiority') &&
    (kind === 'harvester' || kind === 'bulldozer')
  )
    factor *= run.mode === 'hard' ? 1.18 : 1.12;
  if (
    run.mode !== 'easy' &&
    hasDirective(run, 'heavy_artillery') &&
    (kind === 'baler' || kind === 'mixer' || kind === 'crane')
  )
    factor *= run.mode === 'hard' ? 1.15 : 1.1;
  return price(run, VEHICLES[kind].cost * factor);
}
export function upgradePrice(
  run: Run,
  v: OwnedVehicle,
  path: PathName,
  tier = v.upgrades[path] + 1,
) {
  let factor = 1;
  if (isLeanActive(run)) factor *= 0.85;
  else if (isLeanOverCap(run)) factor *= run.mode === 'hard' ? 1.2 : 1.15;
  if (hasDirective(run, 'fleet_logistics')) {
    if (tier <= 3) factor *= 0.85;
    else if (run.mode !== 'easy') factor *= run.mode === 'hard' ? 1.18 : 1.12;
  }
  if (
    run.mode !== 'easy' &&
    hasDirective(run, 'air_superiority') &&
    (v.kind === 'harvester' || v.kind === 'bulldozer')
  )
    factor *= run.mode === 'hard' ? 1.18 : 1.12;
  if (
    run.mode !== 'easy' &&
    hasDirective(run, 'heavy_artillery') &&
    (v.kind === 'baler' || v.kind === 'mixer' || v.kind === 'crane')
  )
    factor *= run.mode === 'hard' ? 1.15 : 1.1;
  return price(run, VEHICLES[v.kind].cost * PATH_COSTS[path][tier - 1] * factor);
}
export const SHARED_EFFECTS = {
  attack: [
    '25% more damage + 10% faster tool',
    '20% shorter attack interval',
    'Ignores half of armor',
    'Double damage + 10% faster tool',
    'Signature tool transformation',
  ],
  speed: [
    '15% faster movement',
    '15% faster tool',
    '30% faster movement',
    '5 s overdrive after a pop',
    'Permanent overdrive + 15% drive speed',
  ],
  traction: [
    '+0.1 traction',
    '+0.1 traction',
    '+0.2 mud/rough grip; pushes hay',
    '+0.1 oil grip, stronger hay pushing + traffic recovery',
    'Full grip + 20% drive speed',
  ],
};
export const UNIQUE_EFFECTS: Record<VehicleKind, string[]> = {
  baler: [
    'Shots reach 9 m',
    'Pierces 8 balloons',
    'Faster press + Bale barrage',
    'Wide bales pierce 12 balloons',
    'Straw-burst mega bales',
  ],
  blower: [
    'Air reaches 7 m',
    'Wider gust cone',
    'Stronger push + Downburst',
    '9 m air range + 14 m height',
    'Gathering vortex',
  ],
  harvester: [
    'Wider header',
    'Reaches 2 m',
    'Rear header + Full throttle',
    'Raised header reaches 3 m',
    'Thresher pulls balloons in',
  ],
  sprayer: [
    'Spray reaches 6 m',
    '60° spray cone',
    'Sticky spray + Sticky cloud',
    'Acid strips armor',
    '360° fog cannon',
  ],
  excavator: [
    'Arm reaches 6 m',
    'Splash damage within 1 m',
    'Arm reaches 7 m + Ground slam',
    'Ground shockwave',
    'Demolisher removes every layer',
  ],
  crane: [
    '+2 m boom reach',
    'Faster hook swing',
    'Wrecking ball + Hook yank',
    'Magnet slows and lowers carriers',
    'Mobile tower: 2 splash hooks',
  ],
  bulldozer: [
    'Blade reaches 3.3 m',
    'Wider blade sweep',
    'Sticky rubble + Blade sweep; crushes hay',
    'Raised blade reaches 2.8 m high',
    'Wide 4 m demolition blade',
  ],
  mixer: [
    'Concrete reaches 8 m',
    'Splash grows to 1.75 m',
    'Wet concrete + Slab drop',
    'Reinforced mix damages armor fully',
    'Splash grows to 2.5 m',
  ],
};
export const VEHICLE_ABILITIES: Record<VehicleKind, { name: string; cooldown: number }> = {
  harvester: { name: 'Full throttle', cooldown: 24 },
  sprayer: { name: 'Sticky cloud', cooldown: 30 },
  excavator: { name: 'Ground slam', cooldown: 36 },
  crane: { name: 'Hook yank', cooldown: 28 },
  baler: { name: 'Bale barrage', cooldown: 26 },
  blower: { name: 'Downburst', cooldown: 30 },
  bulldozer: { name: 'Blade sweep', cooldown: 30 },
  mixer: { name: 'Slab drop', cooldown: 34 },
};
export const ABILITIES = {
  gust: {
    name: 'Gust of wind',
    price: 200,
    cooldown: 30,
    description: 'Drag across the arena to push balloons. Pulls high-flyers down 3 m.',
  },
  boost: {
    name: 'Emergency boost',
    price: 300,
    cooldown: 40,
    description: 'Click a vehicle to double its movement and tool speed for 8 s.',
  },
  pitchfork: {
    name: 'Pitchfork',
    price: 450,
    cooldown: 45,
    description: 'Click the arena to deal 3 damage in a 1.5 m radius.',
  },
};
export interface OwnedVehicle {
  id: number;
  kind: VehicleKind;
  upgrades: Record<PathName, number>;
  spent: number;
  placed: boolean;
  x: number;
  z: number;
  rotation: number;
  targeting: TargetMode;
}
export interface Run {
  version: 1;
  mode: Mode;
  arena: ArenaKind;
  round: number;
  cash: number;
  lives: number;
  seed: number;
  fleet: OwnedVehicle[];
  abilities: Partial<Record<AbilityKind, number>>;
  freeplay: boolean;
  nextId: number;
  directives?: DirectiveId[];
  skippedDirectives?: number;
  contract?: ContractId;
}
export function newRun(mode: Mode = 'easy', arena: ArenaKind = 'barn', seed = 73429): Run {
  return {
    version: 1,
    mode,
    arena,
    round: 1,
    cash: 650,
    lives: MODES[mode].lives,
    seed,
    fleet: [],
    abilities: {},
    freeplay: false,
    nextId: 1,
  };
}
export function price(run: Pick<Run, 'mode'>, value: number) {
  return Math.round(value * MODES[run.mode].multiplier);
}
export function upgradeAllowed(v: OwnedVehicle, path: PathName) {
  const used = PATHS.filter((p) => v.upgrades[p] > 0);
  return (
    v.upgrades[path] < 5 &&
    !(used.length >= 2 && !used.includes(path)) &&
    !(PATHS.some((p) => p !== path && v.upgrades[p] >= 3) && v.upgrades[path] >= 2)
  );
}
export interface Obstacle {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: 'hay' | 'stall' | 'pile' | 'platform';
  // Loose bales are round terrain; stacked scenery remains fixed.
  loose?: boolean;
  id?: number;
  integrity?: number;
}
export interface Arena {
  kind: ArenaKind;
  width: number;
  depth: number;
  ceiling: number;
  obstacles: Obstacle[];
  // Optional for older fixtures/saves; surfaces are regenerated from the round seed.
  surfaces?: SurfacePatch[];
}
export interface SurfacePatch {
  kind: 'oil' | 'rough';
  x: number;
  z: number;
  w: number;
  d: number;
}
export const SURFACE_GRIP = { oil: 0.18, rough: 0.32 } as const;
export function arenaFor(kind: ArenaKind, round = 1, seed = 73429, mode?: Mode): Arena {
  const arena: Arena =
    kind === 'barn'
      ? {
          kind,
          width: 48,
          depth: 36,
          ceiling: 9,
          obstacles: [
            { x: 3, z: 4, w: 3, d: 2, h: 1.5, kind: 'hay' },
            { x: 3, z: 11, w: 3, d: 2, h: 2, kind: 'hay' },
            { x: 3, z: 21, w: 3, d: 2, h: 2, kind: 'hay' },
            { x: 3, z: 29, w: 3, d: 2, h: 2, kind: 'hay' },
            { x: 45, z: 6, w: 3, d: 3, h: 1.5, kind: 'hay' },
            { x: 45, z: 29, w: 3, d: 3, h: 2, kind: 'hay' },
            { x: 16, z: 31, w: 5, d: 2, h: 2, kind: 'stall' },
            { x: 34, z: 31, w: 4, d: 2, h: 1.5, kind: 'hay' },
          ],
        }
      : {
          kind,
          width: 64,
          depth: 48,
          ceiling: 14,
          obstacles: [
            { x: 5, z: 6, w: 4, d: 3, h: 1.4, kind: 'pile' },
            { x: 58, z: 7, w: 4, d: 3, h: 2, kind: 'pile' },
            { x: 58, z: 39, w: 4, d: 4, h: 2, kind: 'platform' },
            { x: 6, z: 40, w: 3, d: 3, h: 1.5, kind: 'pile' },
            { x: 33, z: 7, w: 4, d: 3, h: 1.2, kind: 'platform' },
            { x: 38, z: 40, w: 5, d: 2, h: 1.5, kind: 'pile' },
          ],
        };
  // A clear opening, then alternating clear and hay rounds. Keep both gates open.
  const plan = mode && mode !== 'easy' ? roundPlanFor(mode, round, seed) : null;
  const hayfield = !!plan?.conditions.includes('hayfield');
  if ((round >= 4 && (round - 4) % 3 === 0) || hayfield) {
    const rng = new Random(seed + round * 271 + (kind === 'yard' ? 811 : 0));
    const count = hayfield
      ? Math.min(7, 5 + Math.floor(round / 18))
      : Math.min(8, 4 + Math.floor(round / 12));
    for (let i = 0; i < count; i++) {
      const x = hayfield
        ? arena.width * (0.28 + (i % 3) * 0.22) + (rng.next() - 0.5) * 1.8
        : arena.width * (0.22 + (i % 3) * 0.26) + (rng.next() - 0.5) * 2;
      const z = hayfield
        ? arena.depth * (0.3 + Math.floor(i / 3) * 0.2) + (rng.next() - 0.5) * 1.8
        : arena.depth * (0.4 + Math.floor(i / 3) * 0.18) + (rng.next() - 0.5) * 2;
      arena.obstacles.push({
        x,
        z,
        w: 1.4,
        d: 1,
        h: 0.9,
        kind: 'hay',
        loose: true,
        id: -i - 1,
        integrity: 1,
      });
    }
  }
  // Teach rough ground before oil. Rounds ending in 1, 4, 6, and 9 stay surface-free;
  // later mixed rounds ask players to balance routing, handling, and firepower.
  const rough = round >= 5 && round % 5 === 0;
  const oil = round >= 7 && round % 5 === 2;
  const mixed = round >= 12 && round % 5 === 3;
  const slick = !!plan?.conditions.includes('slick');
  arena.surfaces = [];
  if (rough || oil || mixed || slick) {
    const rng = new Random(seed + round * 547 + (kind === 'yard' ? 1297 : 0));
    const count = mixed || slick ? 4 : 3;
    const slickOnly = slick && !rough && !oil && !mixed;
    for (let i = 0; i < count; i++) {
      const rawX = arena.width * (0.27 + (i % 2) * 0.43) + (rng.next() - 0.5) * 2;
      const rawZ = arena.depth * (0.36 + Math.floor(i / 2) * 0.27) + (rng.next() - 0.5) * 2;
      const w = 6 + rng.next() * 2,
        d = 4 + rng.next() * 2;
      arena.surfaces.push({
        kind: mixed || slick ? (i % 2 ? 'oil' : 'rough') : oil ? 'oil' : 'rough',
        x: slickOnly
          ? Math.max(5.5 + w / 2, Math.min(arena.width - 5.5 - w / 2, rawX))
          : rawX,
        z: slickOnly
          ? Math.max(5.5 + d / 2, Math.min(arena.depth - 5.5 - d / 2, rawZ))
          : rawZ,
        w,
        d,
      });
    }
  }
  return arena;
}
export function blocked(a: Arena, x: number, z: number) {
  return (
    x < 1 ||
    z < 1 ||
    x >= a.width - 1 ||
    z >= a.depth - 1 ||
    a.obstacles.some(
      (o) => Math.abs(x + 0.5 - o.x) < o.w / 2 + 0.45 && Math.abs(z + 0.5 - o.z) < o.d / 2 + 0.45,
    )
  );
}
export function grip(a: Arena, x: number, z: number) {
  let surface = 1;
  for (const p of a.surfaces ?? [])
    if (Math.abs(x - p.x) <= p.w / 2 && Math.abs(z - p.z) <= p.d / 2)
      surface = Math.min(surface, SURFACE_GRIP[p.kind]);
  if (surface < 1) return surface;
  if (a.kind === 'barn')
    return z > a.depth - 6 ? 0.6 : x > a.width * 0.34 && x < a.width * 0.57 && z < 5 ? 0.4 : 0.9;
  return x > a.width * 0.38 && x < a.width * 0.62 && z > a.depth * 0.58 ? 0.4 : z < 9 ? 1 : 0.75;
}
/** Ground contact used in aisles, against scenery, and when handling hay. */
export function vehicleRadius(v: Pick<OwnedVehicle, 'kind'>) {
  return v.kind === 'harvester' ||
    v.kind === 'crane' ||
    v.kind === 'baler' ||
    v.kind === 'bulldozer' ||
    v.kind === 'mixer'
    ? 1.12
    : 0.95;
}
/** Two passing vehicles need room to turn their bodies above the running gear.
 * The tools can work over an adjacent lane and do not reserve it for driving. */
export function trafficRadius(v: Pick<OwnedVehicle, 'kind'>) {
  return VEHICLES[v.kind].footprint[1] === 3 ? 1.6 : 1.45;
}

/** Height of the solid part of the chassis, up to the cab roof. */
export function cabHeight(v: Pick<OwnedVehicle, 'kind'>) {
  return v.kind === 'mixer' ? 3 : 2.45;
}
export const OBSTACLE_GAP = 0.08;
export function touchesObstacle(o: Obstacle, x: number, z: number, radius: number) {
  const dx = Math.max(0, Math.abs(x - o.x) - o.w / 2);
  const dz = Math.max(0, Math.abs(z - o.z) - o.d / 2);
  return Math.hypot(dx, dz) < radius + OBSTACLE_GAP;
}
export function insideArena(a: Arena, x: number, z: number, radius: number) {
  const edge = radius + 0.1;
  return x >= edge && z >= edge && x <= a.width - edge && z <= a.depth - edge;
}
export function clearPosition(a: Arena, x: number, z: number, radius: number) {
  return insideArena(a, x, z, radius) && !a.obstacles.some((o) => touchesObstacle(o, x, z, radius));
}
export function footprint(v: OwnedVehicle) {
  const [w, d] = VEHICLES[v.kind].footprint;
  return Math.round(v.rotation / (Math.PI / 2)) % 2 ? [d, w] : [w, d];
}
export function canPlace(
  a: Arena,
  fleet: OwnedVehicle[],
  vehicle: OwnedVehicle,
  x: number,
  z: number,
) {
  const [w, d] = footprint(vehicle);
  const cx = x + w / 2,
    cz = z + d / 2;
  if (!clearPosition(a, cx, cz, vehicleRadius(vehicle))) return false;
  if (
    fleet.some((v) => {
      if (!v.placed || v.id === vehicle.id) return false;
      const [vw, vd] = footprint(v);
      return (
        Math.hypot(cx - v.x - vw / 2, cz - v.z - vd / 2) <
        trafficRadius(v) + trafficRadius(vehicle) + 0.04
      );
    })
  )
    return false;
  for (let xx = x; xx < x + w; xx++)
    for (let zz = z; zz < z + d; zz++) {
      if (blocked(a, xx, zz)) return false;
      if (
        fleet.some((v) => {
          if (v.id === vehicle.id || !v.placed) return false;
          const [vw, vd] = footprint(v);
          return xx >= v.x && xx < v.x + vw && zz >= v.z && zz < v.z + vd;
        })
      )
        return false;
    }
  return true;
}
// Keep existing deployments where possible when loading an older arena layout.
export function fitFleet(a: Arena, fleet: OwnedVehicle[]) {
  const fitted: OwnedVehicle[] = [];
  for (const owned of fleet) {
    const v = { ...owned };
    if (v.placed && !canPlace(a, fitted, v, v.x, v.z)) {
      const cells: [number, number][] = [];
      for (let z = 1; z < a.depth - 1; z++)
        for (let x = 1; x < a.width - 1; x++) cells.push([x, z]);
      cells.sort((p, q) => Math.hypot(p[0] - v.x, p[1] - v.z) - Math.hypot(q[0] - v.x, q[1] - v.z));
      const next = cells.find(([x, z]) => canPlace(a, fitted, v, x, z));
      if (next) [v.x, v.z] = next;
      else v.placed = false;
    }
    fitted.push(v);
  }
  return fitted;
}
export class Random {
  constructor(public state: number) {}
  next() {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
const SCRIPTS: [BalloonKind, number][][] = [
  [['basic', 14]],
  [['basic', 22]],
  [['basic', 30]],
  [
    ['basic', 22],
    ['layered', 6],
  ],
  [
    ['basic', 26],
    ['layered', 10],
  ],
  [
    ['basic', 25],
    ['armored', 5],
  ],
  [
    ['layered', 14],
    ['armored', 8],
  ],
  [
    ['basic', 30],
    ['high', 8],
  ],
  [
    ['layered', 18],
    ['high', 12],
  ],
  [
    ['basic', 24],
    ['armored', 10],
    ['carrier', 4],
  ],
  [
    ['layered', 20],
    ['high', 10],
    ['carrier', 6],
  ],
  [
    ['basic', 36],
    ['layered', 16],
    ['armored', 12],
  ],
  [
    ['layered', 25],
    ['armored', 12],
    ['high', 15],
  ],
  [
    ['basic', 30],
    ['layered', 20],
    ['carrier', 8],
  ],
  [
    ['layered', 30],
    ['high', 18],
    ['armored', 12],
  ],
  [
    ['basic', 40],
    ['layered', 26],
    ['carrier', 10],
  ],
  [
    ['armored', 20],
    ['high', 22],
    ['layered', 30],
  ],
  [
    ['basic', 45],
    ['layered', 32],
    ['carrier', 12],
  ],
  [
    ['layered', 36],
    ['armored', 22],
    ['high', 24],
  ],
  [
    ['basic', 40],
    ['layered', 36],
    ['armored', 20],
    ['high', 22],
    ['carrier', 12],
  ],
];
export interface Spawn {
  tick: number;
  gate?: 0 | 1;
  lane?: number;
  kind: BalloonKind;
  layer: number;
  fleeing: boolean;
  regen: boolean;
  armor: boolean;
}
const ALL_BALLOON_KINDS: readonly BalloonKind[] = ['basic', 'layered', 'armored', 'high', 'carrier'];

export function waveFor(
  round: number,
  seed: number,
  mode: Mode = 'easy',
  contract?: ContractId,
): Spawn[] {
  const rng = new Random(seed + round * 919);
  const difficulty = MODES[mode];
  const plan = roundPlanFor(mode, round, seed, contract);
  const baseEntries: [BalloonKind, number][] =
    round <= 20
      ? SCRIPTS[round - 1]
      : ALL_BALLOON_KINDS.map(
          (k, i) =>
            [k, Math.floor((18 + round * 1.5) * [1.2, 0.8, 0.45, 0.45, 0.18][i])] as [
              BalloonKind,
              number,
            ],
        );
  const baseCounts = new Map<BalloonKind, number>();
  for (const [k, n] of baseEntries)
    baseCounts.set(k, Math.ceil((round === 1 ? 30 : Math.ceil(n * 1.8)) * difficulty.crowd));

  let counts = baseCounts;
  if (plan.archetype !== 'standard' && round >= 11) {
    const meta = ARCHETYPES[plan.archetype];
    const alpha = mode === 'easy' ? 0.55 : 0.75;
    let baseTotal = 0,
      baseBudget = 0;
    for (const [k, n] of baseCounts) {
      baseTotal += n;
      baseBudget += n * unitCost(k, round);
    }
    const unlocked = (k: BalloonKind) =>
      k === 'basic' ||
      (k === 'layered' && round >= 4) ||
      (k === 'armored' && round >= 6) ||
      (k === 'high' && round >= 8) ||
      (k === 'carrier' && round >= 10);
    const weights: Record<BalloonKind, number> = {
      basic: 0,
      layered: 0,
      armored: 0,
      high: 0,
      carrier: 0,
    };
    let wSum = 0;
    for (const k of ALL_BALLOON_KINDS) {
      if (!unlocked(k)) continue;
      const baseShare = baseTotal > 0 ? (baseCounts.get(k) ?? 0) / baseTotal : 0;
      weights[k] = alpha * meta.weights[k] + (1 - alpha) * baseShare;
      wSum += weights[k];
    }
    if (wSum > 0) for (const k of ALL_BALLOON_KINDS) weights[k] /= wSum;
    let avgCost = 0;
    for (const k of ALL_BALLOON_KINDS) avgCost += weights[k] * unitCost(k, round);
    const targetBudget = baseBudget * meta.budgetScale;
    const totalCount = Math.max(12, Math.round(targetBudget / Math.max(0.5, avgCost)));
    counts = new Map<BalloonKind, number>();
    for (const k of ALL_BALLOON_KINDS) {
      let c = Math.round(totalCount * weights[k]);
      // Keep high-flyers present on R11+ and carriers on Easy R11/R14 tutorial milestones.
      if (k === 'high' && round >= 11 && c < 3 && weights[k] > 0) c = 3;
      if (k === 'carrier' && mode === 'easy' && (round === 11 || round === 14) && c < 4) c = 4;
      if (c > 0) counts.set(k, c);
    }
  }

  if (contract === 'hazard_pay') {
    const scale = 1 + hazardExtraFraction(mode);
    const scaled = new Map<BalloonKind, number>();
    for (const [k, n] of counts) scaled.set(k, Math.max(1, Math.round(n * scale)));
    counts = scaled;
  }

  const kinds = [...counts.entries()].flatMap(([k, n]) => Array<BalloonKind>(n).fill(k));
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  // Carrier Siege pushes half of its carriers into the early packs so hay & cargo pressure starts immediately.
  if (plan.archetype === 'siege') {
    const carriers: BalloonKind[] = [];
    const rest: BalloonKind[] = [];
    for (const k of kinds) (k === 'carrier' ? carriers : rest).push(k);
    const early = Math.ceil(carriers.length * 0.55);
    const front = carriers.slice(0, early);
    const tail = [...carriers.slice(early), ...rest];
    for (let i = tail.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [tail[i], tail[j]] = [tail[j], tail[i]];
    }
    kinds.length = 0;
    const stride = Math.max(2, Math.floor(tail.length / Math.max(1, front.length * 2)));
    let fi = 0,
      ti = 0;
    while (fi < front.length || ti < tail.length) {
      if (fi < front.length) kinds.push(front[fi++]);
      for (let s = 0; s < stride && ti < tail.length; s++) kinds.push(tail[ti++]);
    }
  }

  // Packs create bursts of combat with a short breathing space between entrances.
  const packMult =
    plan.archetype === 'stampede' ? 1.35 : plan.archetype === 'cascade' ? 1.25 : 1;
  const packSize = Math.max(
    6,
    Math.round((round < 6 ? 10 : round < 15 ? 13 : 16) * difficulty.packScale * packMult),
  );
  const packs = Math.ceil(kinds.length / packSize);
  const baseDuration = Math.min(11, 4.2 + round * 0.17) * difficulty.spawnScale;
  const duration =
    plan.archetype === 'stampede'
      ? baseDuration * 0.65
      : plan.archetype === 'cascade'
        ? baseDuration * 1.15
        : baseDuration;
  const lanes = Array.from({ length: packs }, () =>
    round === 1 ? 0.18 + rng.next() * 0.08 : 0.35 + rng.next() * 0.3,
  );
  const ambush = plan.conditions.includes('ambush');
  const regrowth = plan.conditions.includes('regrowth');
  const surgeSplit = ambush ? Math.ceil(packs * 0.55) : packs;
  const primaryGate: 0 | 1 = plan.flankGate;
  const otherGate: 0 | 1 = primaryGate === 0 ? 1 : 0;
  const fleeChance =
    round >= difficulty.flee.start
      ? Math.min(0.75, difficulty.flee.chance + (plan.archetype === 'flank' ? 0.15 : 0))
      : 0;
  const regenChance =
    round >= difficulty.regen.start
      ? Math.min(
          0.75,
          difficulty.regen.chance +
            (plan.archetype === 'cascade' ? 0.1 : 0) +
            (regrowth ? (mode === 'hard' ? 0.26 : 0.18) : 0),
        )
      : regrowth
        ? mode === 'hard'
          ? 0.26
          : 0.18
        : 0;
  const baseArmorChance =
    round >= difficulty.armor.start
      ? Math.min(0.7, difficulty.armor.chance + (plan.archetype === 'convoy' ? 0.12 : 0))
      : 0;

  return kinds
    .map((kind, i) => {
      const pack = Math.floor(i / packSize),
        slot = i % packSize;
      let tick: number;
      let gate: 0 | 1;
      if (ambush) {
        const surge2 = pack >= surgeSplit;
        if (!surge2) {
          const frac = surgeSplit > 1 ? pack / (surgeSplit - 1) : 0;
          tick = Math.floor((frac * Math.min(7, duration) + slot * 0.04) * 60);
          gate = pack % 4 === 3 ? otherGate : primaryGate;
        } else {
          const secondPacks = Math.max(1, packs - surgeSplit);
          const sp = pack - surgeSplit;
          const frac = secondPacks > 1 ? sp / (secondPacks - 1) : 0;
          tick = plan.surgeTick + Math.floor((frac * 6.5 + slot * 0.04) * 60);
          gate = sp % 4 === 3 ? primaryGate : otherGate;
        }
      } else {
        tick = Math.floor(((pack / Math.max(1, packs - 1)) * duration + slot * 0.04) * 60);
        if (round === 1) gate = 0;
        else if (plan.archetype === 'flank') {
          // 85% through the assaulted flank gate; remaining ~15% keep the other gate honest.
          gate = i % 7 === 6 ? otherGate : primaryGate;
        } else {
          gate = (pack % 2) as 0 | 1;
        }
      }
      const baseLayer = kind === 'layered' ? Math.min(4, 2 + Math.floor(round / 10)) : 1;
      const layer =
        kind === 'layered' &&
        plan.archetype === 'cascade' &&
        mode !== 'easy' &&
        baseLayer < 4 &&
        rng.next() < 0.35
          ? Math.min(4, baseLayer + 1)
          : baseLayer;
      const armorChance =
        kind === 'high' && plan.archetype === 'skyraid' && mode === 'hard' && round >= 26
          ? Math.min(0.7, baseArmorChance + 0.05)
          : baseArmorChance;
      return {
        tick,
        gate,
        lane: lanes[pack] + (slot - (packSize - 1) / 2) * 0.02,
        kind,
        layer,
        fleeing: fleeChance > 0 && rng.next() < fleeChance,
        regen: regenChance > 0 && rng.next() < regenChance,
        armor: armorChance > 0 && kind !== 'armored' && rng.next() < armorChance,
      };
    })
    .sort((a, b) => a.tick - b.tick);
}

// Initial flight bands, shared by spawning and the player's wave forecast.
export function balloonHeightRange(
  kind: BalloonKind,
  round: number,
  arena: Arena,
  conditions?: readonly ConditionId[],
  mode: Mode = 'medium',
): [number, number] {
  const updraft = !!conditions?.includes('updraft');
  if (kind === 'high') return [6, Math.min(arena.ceiling - 0.6, VEHICLES.crane.max - 0.2)];
  if (kind === 'armored') return [0.7, 0.7];
  if (kind === 'carrier') {
    if (!updraft) return [2.5, 3.5];
    const lift = mode === 'hard' ? 0.5 : 0.45;
    return [2.5 + lift, Math.min(arena.ceiling - 0.6, 3.5 + lift)];
  }
  const low = 0.6;
  const high = round <= 3 ? 1.2 : 2.8;
  if (!updraft) return [low, high];
  const lift = mode === 'hard' ? 0.95 : 0.65;
  return [
    Math.min(arena.ceiling - 1, low + lift),
    Math.min(arena.ceiling - 0.6, high + lift),
  ];
}
