import { TorusGeometry, type BufferGeometry } from 'three';
import { VEHICLES, type VehicleKind } from '../sim/data';
import { PRESS, SPOUT, toolExtension } from '../sim/projectiles';
import { Toy, type Vec } from './toy-kit';
import { UPGRADE_COLORS, type VehicleUpgrades } from './vehicle-appearance';

/**
 * The fleet as the overview shows it: eight toys of broad solid shapes, each in one body
 * colour, with a cream roof, dark glass and a tool that differs from the body in value.
 * They keep the proportions and joints of the detailed models, which serve every close view.
 */
export interface ToyParts {
  /** Undercarriage and whatever never moves against it. */
  base: BufferGeometry;
  /** One steered wheel, drawn at both ends of `axle`. */
  wheel?: BufferGeometry;
  axle: { x: number; y: number; z: number };
  /** Turns with the tool's heading. */
  upper?: BufferGeometry;
  upperAt: Vec;
  /** Kicks when the tool works. */
  tool?: BufferGeometry;
  toolAt: Vec;
  toolScale: Vec;
  /** Spins: about x for a reel, about z for a fan or a drum. */
  reel?: BufferGeometry;
  reelAt: Vec;
  /** Swings from the head of a boom. */
  load?: BufferGeometry;
  loadAt: Vec;
}

const INK = '#27304c',
  RUBBER = '#2d3348',
  STEEL = '#8c9bb3',
  PALE = '#dbe3ec',
  CREAM = '#fff1d6',
  GOLD = '#ffc53d',
  AMBER = '#ff9a1f',
  GLASS = '#2b6386',
  SHINE = '#a5e0f3',
  STRAW = '#f3c65a';
const SIDES = [-1, 1];
const { attack: RED, speed: YELLOW, traction: GREEN, unique: CYAN } = UPGRADE_COLORS;

/** 0 to 3: what an upgrade path adds from above grows at its first, third and fifth tier. */
const stage = (tier: number) => (tier >= 5 ? 3 : tier >= 3 ? 2 : tier >= 1 ? 1 : 0);

function cab(toy: Toy, x: number, y: number, z: number, width: number, hue: string, tall = 1) {
  const half = width / 2;
  toy.box([x, y + 0.1, z], [width + 0.06, 0.34, 1.1], hue);
  toy.box([x, y + 0.55 * tall, z], [width - 0.06, 0.75 * tall, 0.94], GLASS, { round: 0.05 });
  for (const side of SIDES) {
    toy.box([x + side * (half - 0.06), y + 0.55 * tall, z - 0.42], [0.18, 0.8 * tall, 0.18], hue);
    toy.box([x + side * (half - 0.05), y + 0.55 * tall, z + 0.43], [0.13, 0.8 * tall, 0.13], hue);
    // One broad streak of sky on each pane.
    toy.box([x + side * (half - 0.03), y + 0.58 * tall, z + 0.1], [0.02, 0.52 * tall, 0.2], SHINE, {
      rx: 0.4,
      round: 0.005,
    });
  }
  toy.box([x - width * 0.12, y + 0.58 * tall, z + 0.475], [0.2, 0.5 * tall, 0.02], SHINE, {
    rz: -0.4,
    round: 0.005,
  });
  toy.box([x, y + tall, z], [width + 0.24, 0.2, 1.26], CREAM, { round: 0.09 });
  toy.rod([x, y + tall + 0.08, z - 0.26], [x, y + tall + 0.32, z - 0.26], 0.17, AMBER, 0.13);
}

function wheels(toy: Toy, hue: string, u: VehicleUpgrades, rearSteers: boolean) {
  const grip = stage(u.traction),
    hub = grip ? GREEN : hue,
    width = 0.42 + grip * 0.05,
    [front, back] = [0.6 * (1 + u.traction * 0.035), 0.5 * (1 + u.traction * 0.035)];
  const x = 0.9 + grip * 0.02;
  toy.box([0, 0.62, 0], [1.3, 0.42, 2.2], INK);
  const [r, z] = rearSteers ? [front, 0.78] : [back, -0.76];
  for (const side of SIDES) toy.wheel([side * x, r, z], r, width, RUBBER, hub);
  const radius = rearSteers ? back : front;
  const wheel = new Toy().wheel([0, 0, 0], radius, width, RUBBER, hub).build();
  return { wheel, axle: { x, y: radius, z: rearSteers ? -0.76 : 0.78 } };
}

function fenders(toy: Toy, hue: string, front = 1.27, back = 1.08) {
  for (const side of SIDES) {
    toy.box([side * 0.92, front, 0.78], [0.56, 0.18, 1.02], hue);
    toy.box([side * 0.92, back, -0.78], [0.54, 0.16, 0.92], hue);
  }
}

function tracks(toy: Toy, u: VehicleUpgrades) {
  const width = 0.52 + stage(u.traction) * 0.06;
  for (const side of SIDES) {
    toy.belt(side, side * 0.84, width, 0.85, 0.39, RUBBER);
    const face = side * (0.84 + width / 2);
    toy.box([face, 0.39, 0], [0.08, 0.26, 1.72], stage(u.traction) ? GREEN : STEEL, {
      round: 0.03,
    });
    for (const z of [-0.85, 0.85])
      toy.rod([face - side * 0.05, 0.39, z], [face + side * 0.05, 0.39, z], 0.23, PALE);
  }
  toy.box([0, 0.56, 0], [1.2, 0.36, 1.9], INK);
}

/** Engine upgrades: a pair of bright stacks, later a wing across the tail. */
function engine(toy: Toy, u: VehicleUpgrades, y: number, z: number, x = 0.62) {
  const power = stage(u.speed);
  if (!power) return;
  for (const side of SIDES)
    toy.rod([side * x, y, z], [side * x, y + 0.5 + power * 0.14, z], 0.1 + power * 0.015, YELLOW);
  if (power === 3) toy.box([0, y + 0.95, z - 0.12], [1.9, 0.13, 0.42], YELLOW, { rx: -0.25 });
}

function harvester(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    tool = new Toy(),
    reel = new Toy();
  const { wheel, axle } = wheels(base, hue, u, true);
  fenders(base, hue);
  base.box([0, 1.06, -0.32], [1.42, 0.7, 1.66], hue);
  base.box([0, 1.12, 0.72], [1.12, 0.42, 1.2], hue, { rx: 0.4 });
  base.box([0, 1.33, 0.74], [0.74, 0.06, 0.72], INK, { rx: 0.4, round: 0.02 });
  cab(base, -0.05, 1.33, -0.4, 1.18, hue);
  // The unloading auger, folded along the side.
  base.rod([0.86, 1.45, -1.0], [0.86, 1.86, -1.0], 0.17, INK);
  base.rod([0.86, 1.86, -1.15], [1.0, 1.98, 0.62], 0.17, hue);
  base.rod([0.985, 1.965, 0.42], [1.0, 1.99, 0.74], 0.21, INK);
  engine(base, u, 1.3, -1.15, 0.45);
  const w = 1.62;
  tool.box([0, 0.12, -0.08], [w * 2, 0.5, 0.26], hue);
  tool.box([0, -0.18, 0.32], [w * 2, 0.14, 0.86], INK);
  // The knife is one bright edge: from up here teeth would only be a jagged line.
  tool.box([0, -0.16, 0.92], [w * 2 - 0.1, 0.16, 0.38], u.attack ? RED : CREAM);
  for (const side of SIDES)
    tool.plate(
      side * (w + 0.04),
      0.26,
      [
        [-0.24, -0.3],
        [-0.24, 0.42],
        [0.12, 0.58],
        [0.62, 0.42],
        [1.2, -0.1],
        [1.12, -0.32],
      ],
      u.unique >= 3 ? CYAN : hue,
    );
  if (u.unique >= 4) tool.box([0, 0.86, 0.02], [w * 2 + 0.2, 0.2, 0.22], CYAN);
  reel.rod([-w + 0.1, 0, 0], [w - 0.1, 0, 0], 0.11, GOLD);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    reel.box(
      [0, Math.sin(a) * 0.33, Math.cos(a) * 0.33],
      [w * 2 - 0.32, 0.12, 0.12],
      i % 2 ? PALE : GOLD,
      { rx: -a, round: 0.03 },
    );
  }
  return {
    base: base.build(),
    wheel,
    axle,
    upperAt: [0, 0, 0],
    tool: tool.build(),
    toolAt: [0, u.unique >= 2 ? 0.78 : 0.58, 1.45],
    toolScale: [1 + u.attack * 0.04, 1, 1],
    reel: reel.build(),
    reelAt: [0, 0.36, 0.42],
    loadAt: [0, 0, 0],
  };
}

function sprayer(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    tool = new Toy();
  const { wheel, axle } = wheels(base, hue, u, false);
  fenders(base, hue);
  base.box([0, 1.02, -0.1], [1.42, 0.62, 2.1], hue);
  cab(base, 0, 1.33, -0.52, 1.2, hue);
  engine(base, u, 1.25, -1.1);
  tool.turned(
    [0, 1.5, 0.72],
    [
      [0, -0.62],
      [0.4, -0.56],
      [0.56, -0.4],
      [0.58, 0],
      [0.56, 0.4],
      [0.4, 0.56],
      [0, 0.62],
    ],
    CREAM,
  );
  tool.turned(
    [0, 1.5, 0.72],
    [
      [0.5, -0.17],
      [0.63, -0.17],
      [0.63, 0.17],
      [0.5, 0.17],
    ],
    u.unique ? CYAN : hue,
  );
  tool.rod([0, 2.0, 0.72], [0, 2.2, 0.72], 0.2, INK);
  for (const side of SIDES) tool.box([side * 0.4, 1.12, 1.3], [0.16, 0.16, 0.6], INK);
  tool.box([0, 1.2, 1.58], [4.9, 0.24, 0.2], hue);
  for (const x of [-2, -1, 0, 1, 2]) {
    tool.rod([x, 1.16, 1.58], [x, 0.86, 1.62], 0.13, u.attack ? RED : GOLD, 0.2);
  }
  for (const side of SIDES) tool.box([side * 2.42, 1.2, 1.58], [0.24, 0.42, 0.34], INK);
  if (u.attack >= 5)
    for (const side of SIDES) tool.rod([side * 0.98, 1.2, 0.3], [side * 0.98, 1.2, 1.1], 0.27, RED);
  return {
    base: base.build(),
    wheel,
    axle,
    upperAt: [0, 0, 0],
    tool: tool.build(),
    toolAt: [0, 0, 0],
    toolScale: [toolExtension(u.unique), 1, 1],
    reelAt: [0, 0, 0],
    loadAt: [0, 0, 0],
  };
}

function baler(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    upper = new Toy(),
    tool = new Toy(),
    reel = new Toy();
  const { wheel, axle } = wheels(base, hue, u, false);
  fenders(base, hue);
  base.box([0, 1.04, 0.3], [1.42, 0.66, 2.3], hue);
  base.box([0, 1.4, 0.86], [1.2, 0.12, 1.1], CREAM);
  cab(base, 0, 1.3, -0.62, 1.2, hue, 0.86);
  base.box([0, 1.85, 0.3], [0.62, 0.9, 0.52], INK);
  base.box([0, 0.42, 1.6], [1.9, 0.2, 0.62], hue);
  for (const side of SIDES) base.box([side * 0.92, 0.66, 1.6], [0.2, 0.56, 0.6], hue);
  engine(base, u, 1.25, -1.1);
  reel.rod([-0.8, 0, 0], [0.8, 0, 0], 0.2, INK);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    reel.box([0, Math.sin(a) * 0.2, Math.cos(a) * 0.2], [1.6, 0.1, 0.1], GOLD, { round: 0.02 });
  }
  upper.rod([0, -0.6, 0], [0, -0.44, 0], 0.5, STEEL);
  tool.box([0, 0, 0.02], [1.24, 0.96, 1.24], hue, { round: 0.13 });
  tool.box([0, 0.5, -0.02], [0.66, 0.1, 0.74], INK);
  tool.box([0, 0, 0.7], [1.36, 1.06, 0.26], u.attack ? RED : CREAM, { round: 0.1 });
  tool.box([0, 0, 0.82], [1.06, 0.78, 0.14], INK, { round: 0.03 });
  tool.box([0, 0, 0.9], [0.8, 0.56, 0.34], STRAW, { round: 0.05 });
  tool.box([0, 0, 0.9], [0.14, 0.6, 0.38], '#9c6330', { round: 0.02 });
  if (u.unique) {
    const long = 0.3 + stage(u.unique) * 0.2;
    for (const side of SIDES)
      tool.box([side * 0.68, 0, -0.1], [0.2, 0.36 + stage(u.unique) * 0.1, long * 1.4], CYAN);
    if (u.unique >= 5) tool.box([0, 0.6, -0.2], [1.1, 0.2, 0.5], CYAN);
  }
  return {
    base: base.build(),
    wheel,
    axle,
    upper: upper.build(),
    upperAt: [0, PRESS.height, 0],
    tool: tool.build(),
    toolAt: [0, 0, 0],
    toolScale: [1 + u.attack * 0.03, 1, toolExtension(u.unique)],
    reel: reel.build(),
    reelAt: [0, 0.72, 1.62],
    loadAt: [0, 0, 0],
  };
}

function blower(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    upper = new Toy(),
    tool = new Toy(),
    reel = new Toy();
  const { wheel, axle } = wheels(base, hue, u, false);
  fenders(base, hue);
  base.box([0, 1.04, 0.1], [1.42, 0.64, 2.36], hue);
  base.box([0, 1.02, 1.29], [1.0, 0.36, 0.1], INK);
  cab(base, 0, 1.33, -0.62, 1.2, hue);
  engine(base, u, 1.25, -1.1);
  upper.rod([0, -0.36, 0.05], [0, -0.16, 0.05], 0.54, INK);
  for (const side of SIDES) {
    upper.box([side * 1.0, 0.2, 0.1], [0.2, 0.96, 0.32], INK);
    upper.rod([side * 0.9, 0.64, 0.1], [side * 1.16, 0.64, 0.1], 0.2, GOLD);
  }
  upper.box([0, -0.2, 0.1], [2.1, 0.2, 0.36], INK);
  tool.turned(
    [0, 0, 0],
    [
      [0, -0.4],
      [0.6, -0.38],
      [0.9, 0.36],
      [0.8, 0.36],
      [0.6, 0.1],
      [0, 0.1],
    ],
    hue,
  );
  tool.rod([0, 0, 0.02], [0, 0, 0.2], 0.68, INK, 0.76, 24);
  tool.hoop([0, 0, 0.38], 0.88, 0.13, CREAM);
  if (u.unique) tool.hoop([0, 0, -0.1], 0.82, 0.09 + stage(u.unique) * 0.03, GOLD);
  if (u.attack >= 3) tool.hoop([0, 0, 0.12], 0.92, 0.1, RED);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    reel.box([Math.sin(a) * 0.44, Math.cos(a) * 0.44, 0], [0.32, 0.62, 0.07], CREAM, {
      rz: -a,
      round: 0.03,
    });
  }
  reel.rod([0, 0, -0.1], [0, 0, 0.16], 0.24, GOLD, 0.2);
  return {
    base: base.build(),
    wheel,
    axle,
    upper: upper.build(),
    upperAt: [0, 1.7, 0.65],
    tool: tool.build(),
    toolAt: [0, 0.64, 0.1],
    toolScale: [1, 1, 1],
    reel: reel.build(),
    reelAt: [0, 0, 0.26],
    loadAt: [0, 0, 0],
  };
}

function excavator(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    upper = new Toy(),
    tool = new Toy();
  tracks(base, u);
  base.rod([0, 0.7, -0.1], [0, 0.9, -0.1], 0.66, STEEL);
  upper.box([0, 1.12, -0.22], [1.8, 0.52, 1.9], hue);
  upper.box([0, 1.16, -1.16], [1.7, 0.62, 0.42], INK);
  upper.box([0.42, 1.44, -0.66], [0.82, 0.3, 0.86], hue);
  cab(upper, -0.42, 1.38, -0.28, 0.9, hue);
  engine(upper, u, 1.5, -1.1, 0.72);
  tool.plate(
    0,
    0.44,
    [
      [-0.3, 0.06],
      [0.22, -0.2],
      [1.04, 1.46],
      [2.06, 1.96],
      [2.2, 2.3],
      [1.94, 2.56],
      [0.68, 2.16],
    ],
    hue,
  );
  tool.plate(
    0,
    0.36,
    [
      [1.78, 2.42],
      [2.12, 2.72],
      [2.4, 2.6],
      [3.52, 0.86],
      [3.14, 0.66],
      [2.06, 1.96],
    ],
    // The stick a tone deeper than the boom, so that the elbow reads.
    '#f08a16',
  );
  for (const side of SIDES) tool.rod([side * 0.3, 0.1, 0.62], [side * 0.3, 1.5, 1.42], 0.1, PALE);
  tool.rod([-0.34, 2.3, 2.04], [0.34, 2.3, 2.04], 0.24, INK);
  const width = 1.24 + stage(u.attack) * 0.08;
  tool.plate(
    0,
    width,
    [
      [3.52, 1.02],
      [3.72, 0.62],
      [3.62, 0.2],
      [3.3, -0.04],
      [2.86, 0.02],
      [2.74, 0.2],
      [3.16, 0.32],
      [3.12, 0.86],
    ],
    u.unique >= 3 ? CYAN : INK,
  );
  tool.box([0, 0.08, 2.92], [width + 0.04, 0.2, 0.3], u.attack ? RED : STEEL);
  for (let i = 0; i < 4; i++)
    tool.box([(i - 1.5) * width * 0.27, 0.08, 2.66], [0.17, 0.14, 0.34], CREAM, { round: 0.03 });
  return {
    base: base.build(),
    axle: { x: 0, y: 0, z: 0 },
    upper: upper.build(),
    upperAt: [0, 0, 0],
    tool: tool.build(),
    toolAt: [0.42, 1.3, 0.3],
    toolScale: [1, 1, toolExtension(u.unique)],
    reelAt: [0, 0, 0],
    loadAt: [0, 0, 0],
  };
}

/** An open crook, seen from the side. */
const hook = () => new TorusGeometry(0.22, 0.1, 7, 14, Math.PI * 1.45).rotateZ(2.4);

/** Where the ropes leave the boom, in the space of the tool. */
const HEAD: Vec = [0, 5.44, 3.58];
function crane(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    upper = new Toy(),
    tool = new Toy(),
    load = new Toy();
  tracks(base, u);
  base.rod([0, 0.7, -0.1], [0, 0.9, -0.1], 0.66, STEEL);
  const tower = u.unique >= 5;
  if (tower)
    for (const side of SIDES)
      for (const z of [-0.95, 0.95]) {
        base.box([side * 1.2, 0.5, z], [1.1, 0.2, 0.26], CYAN);
        base.rod([side * 1.72, 0, z], [side * 1.72, 0.6, z], 0.2, INK);
      }
  upper.box([0, 1.12, -0.32], [1.8, 0.5, 2.1], hue);
  upper.box([0, 1.36, -1.42], [1.86, 0.8, 0.5], INK);
  cab(upper, -0.42, 1.38, -0.36, 0.9, hue);
  engine(upper, u, 1.5, -1.1, 0.72);
  // The boom leans forward from its foot: thick, then a slimmer bright second stage.
  const along = (s: number, x = 0, lift = 0): Vec => [
    x,
    s * HEAD[1] - lift * 0.55,
    s * HEAD[2] + lift * 0.83,
  ];
  const lean = Math.atan2(HEAD[2], HEAD[1]),
    length = Math.hypot(HEAD[1], HEAD[2]);
  tool.box(along(0.34), [0.62, length * 0.62, 0.6], hue, { rx: lean });
  tool.box(along(0.8), [0.42, length * 0.44, 0.42], '#ffd45c', { rx: lean });
  tool.box(along(0.64), [0.72, 0.26, 0.7], INK, { rx: lean });
  tool.box(along(0.06), [0.8, 0.6, 0.72], INK, { rx: lean });
  tool.rod([-0.36, HEAD[1], HEAD[2]], [0.36, HEAD[1], HEAD[2]], 0.36, INK);
  tool.rod([-0.42, HEAD[1], HEAD[2]], [0.42, HEAD[1], HEAD[2]], 0.14, GOLD);
  tool.rod([-0.42, 1.62, -0.4], [0.42, 1.62, -0.4], 0.34, u.speed ? YELLOW : STEEL);
  for (const side of SIDES)
    tool.rod([side * 0.36, 0.9, 0.55], [side * 0.36, 1.62, -0.4], 0.09, INK);
  tool.rod([0, 1.9, -0.5], [0, HEAD[1] + 0.26, HEAD[2] - 0.2], 0.055, INK, 0.055, 6);
  if (tower) {
    tool.box([0, HEAD[1] + 0.3, HEAD[2] + 0.5], [0.44, 0.34, 2.3], CYAN);
    tool.rod([0, HEAD[1] + 0.2, HEAD[2] + 1.45], [0, HEAD[1] - 2.3, HEAD[2] + 1.45], 0.05, INK);
    tool.box([0, HEAD[1] - 2.4, HEAD[2] + 1.45], [0.42, 0.44, 0.36], CYAN);
  } else if (u.unique) {
    tool.box(along(0.93), [0.56, 0.34 * stage(u.unique), 0.56], CYAN, { rx: lean });
  }
  for (const side of SIDES)
    load.rod([side * 0.17, 0, 0], [side * 0.17, -3.3, 0], 0.045, INK, 0.045, 6);
  load.box([0, -3.45, 0], [0.76, 0.56, 0.5], u.attack ? RED : GOLD, { round: 0.12 });
  if (u.attack >= 5) load.ball([0, -4.1, 0], 0.62, INK);
  else {
    load.rod([0, -3.7, 0], [0, -4.0, 0], 0.12, INK);
    load.add(hook(), INK, [0, -4.2, 0]);
  }
  return {
    base: base.build(),
    axle: { x: 0, y: 0, z: 0 },
    upper: upper.build(),
    upperAt: [0, 0, 0],
    tool: tool.build(),
    toolAt: [0, 1.3, 0.5],
    toolScale: [1, tower ? 1.12 : 1, toolExtension(u.unique)],
    reelAt: [0, 0, 0],
    load: load.build(),
    loadAt: HEAD,
  };
}

function bulldozer(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    tool = new Toy();
  tracks(base, u);
  base.box([0, 1.0, 0.1], [1.2, 0.56, 2.3], hue);
  base.box([0, 1.16, 0.62], [1.2, 0.36, 1.24], hue);
  base.box([0, 1.37, 0.66], [0.8, 0.06, 0.72], INK, { round: 0.02 });
  base.box([0, 1.04, -0.5], [1.76, 0.44, 1.2], hue);
  cab(base, 0, 1.33, -0.46, 1.2, hue);
  engine(base, u, 1.25, -1.05, 0.72);
  const wide = 1.46 + (u.unique >= 5 ? 0.4 : stage(u.unique) * 0.1);
  const tall = u.unique >= 4 ? 0.25 : 0;
  // A bright curved face in a heavy painted frame.
  tool.plate(
    0,
    wide * 2,
    [
      [0.0, 0.56 + tall],
      [0.2, 0.56 + tall],
      [0.12, 0.1],
      [0.2, -0.2],
      [0.44, -0.5],
      [0.1, -0.54],
      [-0.1, -0.16],
    ],
    PALE,
  );
  tool.box([0, 0.6 + tall, 0.1], [wide * 2 + 0.1, 0.24, 0.36], hue);
  tool.box([0, 0, -0.16], [wide * 1.7, 0.7, 0.18], hue);
  tool.box([0, -0.52, 0.42], [wide * 2 + 0.06, 0.18, 0.3], u.attack ? RED : INK);
  for (const side of SIDES) {
    tool.plate(
      side * wide,
      0.2,
      [
        [-0.2, 0.6 + tall],
        [0.3, 0.6 + tall],
        [0.68, -0.44],
        [0.5, -0.62],
        [-0.1, -0.58],
        [-0.28, -0.1],
      ],
      u.unique ? CYAN : hue,
    );
    tool.box([side * 0.84, -0.2, -0.72], [0.24, 0.26, 1.3], INK);
  }
  if (u.attack >= 5) tool.box([0, 0.05, 0.3], [wide * 1.7, 0.2, 0.2], RED);
  return {
    base: base.build(),
    axle: { x: 0, y: 0, z: 0 },
    upperAt: [0, 0, 0],
    tool: tool.build(),
    toolAt: [0, u.unique >= 4 ? 0.95 : 0.78, 1.5],
    toolScale: [1 + u.attack * 0.03, 1, 1],
    reelAt: [0, 0, 0],
    loadAt: [0, 0, 0],
  };
}

const DRUM: [number, number][] = [
  [0, -1.05],
  [0.42, -1.02],
  [0.62, -0.72],
  [0.9, -0.24],
  [0.93, 0.18],
  [0.8, 0.58],
  [0.5, 0.92],
  [0, 0.96],
];
function mixer(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    upper = new Toy(),
    tool = new Toy(),
    reel = new Toy();
  const { wheel, axle } = wheels(base, hue, u, false);
  fenders(base, hue, 1.27, 1.1);
  base.box([0, 0.98, 1.08], [1.46, 0.62, 1.16], hue);
  base.box([0, 0.94, 1.67], [0.86, 0.34, 0.08], INK);
  base.box([0, 0.66, 1.68], [1.76, 0.22, 0.22], INK);
  base.box([0, 1.24, -0.62], [1.6, 0.26, 2.1], STEEL);
  cab(base, 0, 1.2, 1.06, 1.28, hue, 0.84);
  engine(base, u, 1.3, -1.5);
  for (const side of SIDES) base.box([side * 0.62, 1.7, -1.5], [0.2, 1.1, 0.24], INK, { rx: 0.1 });
  // Staves of two colours wound round the drum show that it turns.
  for (let i = 0; i < 6; i++)
    reel.stave(DRUM, i, 6, 1.1, i % 2 ? CREAM : u.unique ? CYAN : '#f0702a');
  reel.hoop([0, 0, 0.42], 0.86, 0.09, INK);
  reel.hoop([0, 0, -0.55], 0.74, 0.09, INK);
  upper.rod([0, -0.62, 0], [0, -0.2, 0], 0.34, INK);
  for (const side of SIDES) base.rod([side * 0.72, 1.3, 0.24], [side * 0.36, 2.98, 0.06], 0.1, hue);
  tool.box([0, 0, 0.22], [0.8, 0.62, 1.1], hue);
  tool.rod([0, 0, 0.7], [0, 0, 0.96], 0.42, u.attack ? RED : INK);
  tool.rod([0, 0, 0.9], [0, 0, 1.0], 0.28, '#131a2e');
  tool.hoop([0, 0, 0.96], 0.36, 0.08, PALE);
  if (u.unique >= 3) tool.box([0, 0.36, 0.1], [0.6, 0.2, 0.7], CYAN);
  return {
    base: base.build(),
    wheel,
    axle,
    upper: upper.build(),
    upperAt: [0, SPOUT.height, 0],
    tool: tool.build(),
    toolAt: [0, 0, 0],
    toolScale: [1 + u.attack * 0.03, 1, 1],
    reel: reel.build(),
    reelAt: [0, 2.2, -0.53],
    loadAt: [0, 0, 0],
  };
}

const BUILD: Record<VehicleKind, (hue: string, u: VehicleUpgrades) => ToyParts> = {
  harvester,
  sprayer,
  baler,
  blower,
  excavator,
  crane,
  bulldozer,
  mixer,
};
const made = new Map<string, ToyParts>();

/** Vehicles of one kind with the same upgrades share their shapes. */
export function toyParts(kind: VehicleKind, u: VehicleUpgrades): ToyParts {
  const key = `${kind}${u.attack}${u.speed}${u.traction}${u.unique}`;
  let parts = made.get(key);
  if (!parts) made.set(key, (parts = BUILD[kind](VEHICLES[kind].color, u)));
  return parts;
}
