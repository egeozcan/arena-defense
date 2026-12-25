import { TorusGeometry, type BufferGeometry } from 'three';
import { VEHICLES, type VehicleKind } from '../sim/data';
import { PRESS, SPOUT, toolExtension } from '../sim/projectiles';
import { cabBend } from './cab-shape';
import { Toy, type Vec } from './toy-kit';
import { UPGRADE_COLORS, wheelRadii, type VehicleUpgrades } from './vehicle-appearance';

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

const INK = '#333c59',
  RUBBER = '#343a50',
  STEEL = '#8c9bb3',
  PALE = '#dbe3ec',
  CREAM = '#fff1d6',
  GOLD = '#ffc53d',
  AMBER = '#ff9a1f',
  GLASS = '#2b6386',
  SHINE = '#a5e0f3',
  STRAW = '#f3c65a',
  LAMP = '#fff3bd',
  RED_LAMP = '#e8362f';
const SIDES = [-1, 1];
const KINDS = Object.keys(VEHICLES) as VehicleKind[];
const { attack: RED, speed: YELLOW, traction: GREEN, unique: CYAN } = UPGRADE_COLORS;

/** 0 to 3: what an upgrade path adds from above grows at its first, third and fifth tier. */
const stage = (tier: number) => (tier >= 5 ? 3 : tier >= 3 ? 2 : tier >= 1 ? 1 : 0);

/** Strokes of the digits 1 to 8, as on a pocket calculator: top, middle, foot, then the uprights. */
const DIGITS = [
  '0000110',
  '1110101',
  '1110110',
  '0101110',
  '1111010',
  '1111011',
  '1000110',
  '1111111',
];
/** The vehicle's number, large on a plate on its roof, to be read by whoever faces it. */
function roofNumber(toy: Toy, x: number, y: number, z: number, digit: number) {
  const [w, h, t] = [0.32, 0.52, 0.11];
  toy.box([x, y, z], [w + t + 0.17, 0.07, h + t + 0.15], INK, { round: 0.03 });
  const bar = (dx: number, dz: number, bw: number, bd: number) =>
    toy.box([x + dx, y + 0.045, z + dz], [bw, 0.04, bd], '#ffffff', { round: 0.01 });
  if (digit === 1) {
    bar(0.02, 0, t * 1.15, h + t);
    bar(-0.09, -h * 0.42, 0.14, t);
    return;
  }
  const on = [...DIGITS[digit - 1]].map(Number);
  [-h / 2, 0, h / 2].forEach((dz, i) => on[i] && bar(0, dz, w + t, t));
  // Left upper, right upper, right lower, left lower.
  if (on[3]) bar(-w / 2, -h / 4, t, h / 2 + t);
  if (on[4]) bar(w / 2, -h / 4, t, h / 2 + t);
  if (on[5]) bar(w / 2, h / 4, t, h / 2 + t);
  if (on[6]) bar(-w / 2, h / 4, t, h / 2 + t);
}

function cab(toy: Toy, kind: VehicleKind, [x, y, z]: Vec, width: number, hue: string, tall = 1) {
  const half = width / 2,
    first = toy.count;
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
  // The roof overhead: a dark gasket below it, its number and a bar of lamps in front.
  toy.box([x, y + tall - 0.11, z], [width + 0.12, 0.08, 1.14], INK, { round: 0.03 });
  roofNumber(toy, x, y + tall + 0.105, z + 0.1, KINDS.indexOf(kind) + 1);
  // Rails in the machine's own colour, so that no roof is like the next.
  for (const side of SIDES)
    toy.box([x + side * (half + 0.045), y + tall + 0.09, z], [0.12, 0.08, 1.02], hue, {
      round: 0.03,
    });
  toy.box([x, y + tall + 0.02, z + 0.64], [width * 0.92, 0.17, 0.1], INK, { round: 0.03 });
  for (const u of [-0.32, 0.32])
    toy.box([x + u * width, y + tall + 0.02, z + 0.68], [width * 0.22, 0.12, 0.09], LAMP, {
      round: 0.02,
    });
  for (const side of SIDES) {
    const out = x + side * (half + 0.24);
    toy.rod(
      [x + side * half, y + 0.72 * tall, z + 0.46],
      [out, y + 0.74 * tall, z + 0.56],
      0.035,
      INK,
      0.035,
      6,
    );
    toy.box([out, y + 0.6 * tall, z + 0.56], [0.13, 0.32, 0.07], INK, { round: 0.03 });
  }
  for (const side of SIDES)
    toy.rod(
      [x + side * width * 0.38, y + tall + 0.08, z - 0.44],
      [x + side * width * 0.38, y + tall + 0.27, z - 0.44],
      0.12,
      side < 0 ? AMBER : INK,
      0.09,
    );
  // From so far away a lean has to be stronger to be seen at all.
  toy.bendFrom(first, [x, y, z], cabBend(kind, tall, 1.4));
}

function wheels(toy: Toy, kind: VehicleKind, hue: string, u: VehicleUpgrades) {
  const rearSteers = kind === 'harvester',
    own = wheelRadii(kind, u.traction);
  const grip = stage(u.traction),
    hub = grip ? GREEN : hue,
    width = 0.42 + grip * 0.05,
    [front, back] = [own.front + 0.02, own.rear + 0.05];
  const x = 0.9 + grip * 0.02;
  toy.box([0, 0.62, 0], [1.3, 0.42, 2.2], INK);
  const [r, z] = rearSteers ? [front, 0.78] : [back, -0.76];
  for (const side of SIDES) toy.wheel([side * x, r, z], r, width, RUBBER, hub);
  const radius = rearSteers ? back : front;
  const wheel = new Toy().wheel([0, 0, 0], radius, width, RUBBER, hub).build();
  for (const side of SIDES) steps(toy, side * 0.86, 0.02);
  return { wheel, axle: { x, y: radius, z: rearSteers ? -0.76 : 0.78 } };
}

function fenders(
  toy: Toy,
  kind: VehicleKind,
  hue: string,
  front = wheelRadii(kind).front * 2 + 0.11,
  back = wheelRadii(kind).rear * 2 + 0.2,
) {
  for (const side of SIDES) {
    toy.box([side * 0.94, front, 0.78], [0.62, 0.24, 1.1], hue, { round: 0.11 });
    toy.box([side * 0.94, back, -0.78], [0.6, 0.22, 1.0], hue, { round: 0.1 });
    toy.box([side * 0.98, front, 1.29], [0.34, 0.2, 0.12], LAMP, { round: 0.05 });
    toy.box([side * 0.98, back, -1.26], [0.3, 0.16, 0.1], RED_LAMP, { round: 0.04 });
  }
}
/** Dark slats set into a panel that faces up or forward. */
function louvres(
  toy: Toy,
  at: Vec,
  [w, h]: [number, number],
  { count = 4, rx = 0, hue = STEEL } = {},
) {
  // The slats run across; `rx` tips the panel back from upright.
  const [s, c] = [Math.sin(rx), Math.cos(rx)];
  toy.box(at, [w, h, 0.05], INK, { rx, round: 0.02 });
  for (let i = 0; i < count; i++) {
    const v = ((i + 0.5) / count - 0.5) * h * 0.9;
    toy.box(
      [at[0], at[1] + c * v - s * 0.03, at[2] + s * v + c * 0.03],
      [w * 0.86, (h / count) * 0.42, 0.06],
      hue,
      { rx, round: 0.015 },
    );
  }
}
/** Yellow and black, for whatever may crush a toe. */
function hazard(toy: Toy, from: Vec, to: Vec, count: number, size: Vec) {
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    toy.box(from.map((v, k) => v + (to[k] - v) * t) as Vec, size, i % 2 ? GOLD : INK, {
      round: 0.01,
    });
  }
}
/** Ladder rungs below the door. */
function steps(toy: Toy, x: number, z: number) {
  for (const y of [0.42, 0.68]) toy.box([x, y, z], [0.26, 0.07, 0.36], STEEL, { round: 0.02 });
}
/** An exhaust, for as long as the engine has no better one. */
function stack(toy: Toy, u: VehicleUpgrades, x: number, y: number, z: number) {
  if (stage(u.speed)) return;
  toy.rod([x, y, z], [x, y + 0.62, z], 0.1, INK);
  toy.rod([x, y + 0.6, z], [x, y + 0.86, z], 0.07, PALE);
}

function tracks(toy: Toy, u: VehicleUpgrades) {
  const width = 0.52 + stage(u.traction) * 0.06;
  for (const side of SIDES) {
    toy.belt(side, side * 0.84, width, 0.85, 0.39, RUBBER);
    const face = side * (0.84 + width / 2);
    toy.box([face, 0.39, 0], [0.08, 0.26, 1.72], stage(u.traction) ? GREEN : STEEL, {
      round: 0.03,
    });
    for (const z of [-0.85, 0.85]) {
      toy.rod([face - side * 0.05, 0.39, z], [face + side * 0.05, 0.39, z], 0.25, PALE);
      toy.rod(
        [face, 0.39, z],
        [face + side * 0.09, 0.39, z],
        0.11,
        stage(u.traction) ? GREEN : GOLD,
      );
    }
    for (const z of [-0.42, 0, 0.42])
      toy.rod([face, 0.29, z], [face + side * 0.07, 0.29, z], 0.13, INK);
    // From the third tier spuds bite, from the fifth a guard runs over the links.
    if (u.traction >= 3)
      for (let i = 0; i < 6; i++)
        toy.box([side * 0.84, 0.8, -0.85 + i * 0.34], [width + 0.1, 0.1, 0.1], GREEN, {
          round: 0.02,
        });
    if (u.traction >= 5)
      toy.box([side * (0.86 + width / 2), 0.78, 0], [0.14, 0.12, 2.1], GREEN, { round: 0.03 });
  }
  toy.box([0, 0.56, 0], [1.2, 0.36, 1.9], INK);
}

/** Engine upgrades: a pair of bright stacks, later a wing across the tail. */
function engine(toy: Toy, u: VehicleUpgrades, y: number, z: number, x = 0.62) {
  const power = stage(u.speed);
  if (!power) return;
  for (const side of SIDES) {
    const top = y + 0.5 + power * 0.14,
      wide = 0.1 + power * 0.015;
    toy.rod([side * x, y, z], [side * x, top, z], wide, PALE);
    toy.rod([side * x, y + 0.12, z], [side * x, y + 0.34, z], wide + 0.05, YELLOW);
    toy.rod([side * x, top - 0.02, z], [side * x, top + 0.1, z], wide + 0.02, INK, wide + 0.06);
  }
  if (power >= 2) toy.box([0, y + 0.16, z], [x * 1.3, 0.3, 0.34], INK);
  if (power >= 2) toy.box([0, y + 0.33, z], [x * 1.1, 0.08, 0.26], YELLOW, { round: 0.02 });
  if (power === 3) {
    toy.box([0, y + 0.95, z - 0.12], [1.9, 0.11, 0.42], YELLOW, { rx: -0.25 });
    toy.box([0, y + 1.03, z - 0.3], [1.9, 0.09, 0.1], INK, { rx: -0.25, round: 0.02 });
    for (const side of SIDES)
      toy.box([side * 0.96, y + 0.94, z - 0.14], [0.07, 0.34, 0.56], INK, { round: 0.03 });
  }
}

function harvester(hue: string, u: VehicleUpgrades): ToyParts {
  const base = new Toy(),
    tool = new Toy(),
    reel = new Toy();
  const { wheel, axle } = wheels(base, 'harvester', hue, u);
  fenders(base, 'harvester', hue);
  base.box([0, 1.06, -0.32], [1.42, 0.7, 1.66], hue);
  base.box([0, 1.12, 0.72], [1.12, 0.42, 1.2], hue, { rx: 0.4 });
  louvres(base, [0, 1.33, 0.76], [0.74, 0.72], { rx: 0.4 - Math.PI / 2, count: 5 });
  for (const side of SIDES)
    base.box([side * 0.46, 1.34, 0.74], [0.08, 0.05, 1.0], CREAM, { rx: 0.4, round: 0.015 });
  cab(base, 'harvester', [-0.05, 1.33, -0.4], 1.18, hue);
  stack(base, u, -0.62, 1.3, -1.05);
  // The unloading auger, folded along the side.
  base.rod([0.86, 1.45, -1.0], [0.86, 1.86, -1.0], 0.17, INK);
  base.rod([0.86, 1.86, -1.15], [1.0, 1.98, 0.62], 0.17, hue);
  base.rod([0.985, 1.965, 0.42], [1.0, 1.99, 0.74], 0.21, INK);
  base.box([0.94, 1.93, -0.3], [0.38, 0.4, 0.1], CREAM, { round: 0.03 });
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
  for (let i = 0; i < 9; i++)
    tool.box([(i - 4) * 0.36, -0.12, 1.14], [0.13, 0.09, 0.2], u.attack ? CREAM : STEEL, {
      round: 0.02,
    });
  for (const side of SIDES) {
    // Reel drives, then the upright bars and the fans that the garage bolts on.
    tool.rod([side * (w + 0.04), 0.36, 0.42], [side * (w + 0.28), 0.36, 0.42], 0.2, GOLD, 0.16);
    if (u.unique >= 1) {
      tool.box([side * (w + 0.36), -0.12, 0.7], [0.4, 0.34, 1.1], hue);
      tool.rod([side * (w + 0.36), -0.12, 1.2], [side * (w + 0.36), -0.18, 1.7], 0.17, CYAN, 0.03);
    }
    if (u.unique >= 4) {
      tool.box([side * (w + 0.3), 0.95, 0.1], [0.14, 1.7, 0.18], hue);
      for (let i = 0; i < 5; i++)
        tool.box([side * (w + 0.3), 0.42 + i * 0.3, 0.26], [0.1, 0.16, 0.2], PALE, { round: 0.02 });
      tool.box([side * (w + 0.3), 1.84, 0.12], [0.2, 0.12, 0.26], CYAN);
    }
    if (u.unique >= 5) {
      tool.rod([side * 0.82, 0.95, -0.24], [side * 0.82, 0.95, 0.16], 0.46, hue, 0.5, 20);
      tool.hoop([side * 0.82, 0.95, 0.18], 0.45, 0.08, CYAN);
      tool.rod([side * 0.82, 0.95, 0.1], [side * 0.82, 0.95, 0.18], 0.38, INK, 0.38, 20);
      for (let i = 0; i < 3; i++)
        tool.box([side * 0.82, 0.95, 0.2], [0.13, 0.7, 0.04], PALE, { rz: (i * Math.PI) / 3 });
      tool.rod([side * 0.82, 0.95, 0.16], [side * 0.82, 0.95, 0.3], 0.13, CYAN, 0.06);
    }
    if (u.attack >= 3)
      tool.rod(
        [side * (w + 0.16), -0.1, 0.96],
        [side * (w + 0.24), -0.1, 0.96],
        0.34,
        PALE,
        0.34,
        18,
      );
  }
  if (u.attack >= 4) tool.box([0, 0.72, -0.12], [w * 2, 0.16, 0.24], RED);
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
  const { wheel, axle } = wheels(base, 'sprayer', hue, u);
  fenders(base, 'sprayer', hue);
  base.box([0, 1.02, -0.1], [1.42, 0.62, 2.1], hue);
  cab(base, 'sprayer', [0, 1.33, -0.52], 1.2, hue);
  stack(base, u, 0.7, 1.2, -0.98);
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
  if (u.unique < 5) tool.rod([0, 2.0, 0.72], [0, 2.2, 0.72], 0.2, INK);
  // A gauge on the end of the tank, and hoses down to the boom.
  tool.rod([0, 1.5, 1.24], [0, 1.5, 1.38], 0.3, INK, 0.3, 20);
  tool.rod([0, 1.5, 1.34], [0, 1.5, 1.41], 0.23, CREAM, 0.23, 20);
  tool.box([0.05, 1.55, 1.42], [0.05, 0.22, 0.03], RED_LAMP, { rz: -0.6, round: 0.01 });
  for (const side of SIDES)
    tool.rod([side * 0.5, 1.62, 0.9], [side * 0.86, 1.28, 1.52], 0.055, INK, 0.055, 8);
  for (const side of SIDES) tool.box([side * 0.4, 1.12, 1.3], [0.16, 0.16, 0.6], INK);
  tool.box([0, 1.32, 1.56], [4.9, 0.12, 0.16], hue);
  tool.rod([-2.42, 1.08, 1.6], [2.42, 1.08, 1.6], 0.075, INK);
  for (let i = 0; i < 12; i++)
    tool.box([-2.2 + i * 0.4, 1.2, 1.58], [0.28, 0.06, 0.07], hue, {
      rz: i % 2 ? 0.75 : -0.75,
      round: 0.015,
    });
  for (const x of [-2, -1, 0, 1, 2]) {
    tool.rod([x, 1.16, 1.58], [x, 0.86, 1.62], 0.13, u.attack ? RED : GOLD, 0.2);
  }
  for (const side of SIDES) tool.box([side * 2.42, 1.2, 1.58], [0.24, 0.42, 0.34], INK);
  if (u.attack >= 5)
    for (const side of SIDES) {
      tool.rod([side * 0.98, 1.5, 0.3], [side * 0.98, 1.5, 1.1], 0.25, RED);
      tool.rod([side * 0.98, 1.5, 1.05], [side * 0.98, 1.5, 1.5], 0.16, INK, 0.21);
    }
  // Bottles beside the tank, a glowing column, and a head of nozzles on top.
  if (u.unique >= 3)
    for (const side of SIDES) {
      tool.rod([side * 0.86, 1.3, 0.3], [side * 0.86, 2.0, 0.3], 0.21, GOLD);
      tool.rod([side * 0.86, 1.56, 0.3], [side * 0.86, 1.72, 0.3], 0.235, CYAN);
    }
  if (u.unique >= 4) {
    tool.rod([0, 2.0, 0.72], [0, 2.62, 0.72], 0.24, '#c9f53a');
    for (const y of [2.04, 2.6]) tool.rod([0, y, 0.72], [0, y + 0.09, 0.72], 0.3, INK);
  }
  if (u.unique >= 5) {
    tool.rod([0, 2.64, 0.72], [0, 2.92, 0.72], 0.5, hue, 0.3, 18);
    tool.rod([0, 2.9, 0.72], [0, 3.04, 0.72], 0.17, CYAN);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        [c, d] = [Math.cos(a), Math.sin(a)];
      tool.rod(
        [c * 0.4, 2.76, 0.72 + d * 0.4],
        [c * 0.8, 2.78, 0.72 + d * 0.8],
        0.09,
        INK,
        0.13,
        10,
      );
    }
  }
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
  const { wheel, axle } = wheels(base, 'baler', hue, u);
  fenders(base, 'baler', hue);
  base.box([0, 1.04, -0.1], [1.42, 0.66, 1.9], hue);
  // The belly: a drum on its side with straw behind the spokes.
  base.rod([-0.62, 1.27, 0.7], [0.62, 1.27, 0.7], 0.8, hue, 0.8, 26);
  for (const side of SIDES) {
    base.rod([side * 0.3, 1.27, 0.7], [side * 0.42, 1.27, 0.7], 0.83, CREAM, 0.83, 26);
    base.rod([side * 0.6, 1.27, 0.7], [side * 0.7, 1.27, 0.7], 0.8, INK, 0.74, 26);
    base.rod([side * 0.66, 1.27, 0.7], [side * 0.72, 1.27, 0.7], 0.66, STRAW, 0.66, 26);
    base.rod([side * 0.66, 1.27, 0.7], [side * 0.78, 1.27, 0.7], 0.2, GOLD);
    for (let i = 0; i < 3; i++)
      base.box([side * 0.73, 1.27, 0.7], [0.06, 1.44, 0.11], hue, { rx: (i * Math.PI) / 3 });
  }
  // The jaw, with its teeth.
  base.box([0, 1.0, 1.5], [1.56, 0.36, 0.5], hue, { round: 0.12 });
  for (let i = 0; i < 5; i++)
    base.box([(i - 2) * 0.28, 0.84, 1.74], [0.19, 0.24, 0.1], CREAM, { round: 0.03 });
  stack(base, u, 0.72, 1.16, -1.0);
  cab(base, 'baler', [0, 1.3, -0.74], 1.2, hue, 0.86);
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
  tool.box([0, 0, 0.16], [1.24, 0.96, 0.96], hue, { round: 0.13 });
  tool.turned(
    [0, 0, 0],
    [
      [0, -0.62],
      [0.3, -0.6],
      [0.52, -0.46],
      [0.62, -0.22],
      [0.6, 0],
    ],
    hue,
  );
  tool.box([0, 0, -0.22], [1.32, 1.04, 0.2], CREAM, { round: 0.09 });
  tool.rod([0, 0, -0.58], [0, 0, -0.96], 0.2, PALE, 0.15);
  tool.rod([0, 0, -0.94], [0, 0, -1.04], 0.24, GOLD);
  tool.box([0, 0.5, 0.2], [0.66, 0.1, 0.5], INK);
  tool.box([0, 0.545, 0.2], [0.5, 0.05, 0.12], GOLD, { round: 0.015 });
  for (const side of SIDES) {
    tool.rod([side * 0.6, 0.04, 0], [side * 0.68, 0.04, 0], 0.3, INK, 0.3, 20);
    tool.rod([side * 0.64, 0.04, 0], [side * 0.7, 0.04, 0], 0.22, GOLD, 0.22, 20);
    for (const y of [-0.4, 0.4])
      tool.rod([side * 0.58, y, 0.76], [side * 0.58, y, 0.88], 0.07, PALE, 0.07, 8);
  }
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
  if (u.attack >= 3)
    for (const side of SIDES)
      for (const y of [-0.34, 0, 0.34])
        tool.rod([side * 0.62, y, 0.8], [side * 0.62, y, 1.16], 0.08, PALE, 0.02, 8);
  if (u.attack >= 4) {
    tool.box([0, 0.62, 0.5], [1.4, 0.14, 0.7], RED);
    for (const side of SIDES) tool.box([side * 0.76, 0, 0.3], [0.13, 0.8, 0.9], hue);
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
  const { wheel, axle } = wheels(base, 'blower', hue, u);
  fenders(base, 'blower', hue);
  base.box([0, 1.04, 0.1], [1.42, 0.64, 2.36], hue);
  louvres(base, [0, 1.04, 1.29], [1.0, 0.4], { count: 4 });
  stack(base, u, 0.74, 1.16, -1.0);
  cab(base, 'blower', [0, 1.33, -0.62], 1.2, hue);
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
  for (let i = 0; i < 6; i++) {
    // Spokes of the guard, and the bolts that hold it.
    const a = (i * Math.PI) / 3 + 0.26,
      [c, d] = [Math.cos(a), Math.sin(a)];
    tool.rod([c * 0.2, d * 0.2, 0.46], [c * 0.86, d * 0.86, 0.44], 0.03, INK, 0.03, 6);
    tool.rod([c * 0.88, d * 0.88, 0.44], [c * 0.88, d * 0.88, 0.54], 0.07, GOLD, 0.07, 8);
  }
  if (u.unique >= 3)
    for (const side of SIDES) {
      tool.rod([side * 0.86, 0.94, -0.16], [side * 0.86, 0.94, 0.18], 0.27, hue, 0.3, 18);
      tool.hoop([side * 0.86, 0.94, 0.2], 0.27, 0.06, CYAN);
      tool.rod([side * 0.86, 0.94, 0.14], [side * 0.86, 0.94, 0.2], 0.22, INK, 0.22, 16);
      tool.rod([side * 0.86, 0.94, 0.18], [side * 0.86, 0.94, 0.28], 0.08, PALE, 0.04);
    }
  if (u.unique >= 5) {
    tool.hoop([0, 0, 0.66], 1.12, 0.07, CYAN);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      tool.box([Math.sin(a) * 1.02, Math.cos(a) * 1.02, 0.52], [0.34, 0.08, 0.3], hue, { rz: -a });
    }
  }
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
  louvres(upper, [0.42, 1.6, -0.66], [0.56, 0.52], { rx: -Math.PI / 2, count: 4 });
  hazard(upper, [-0.84, 1.18, -1.385], [0.84, 1.18, -1.385], 8, [0.17, 0.2, 0.04]);
  for (const side of SIDES) upper.box([side * 0.66, 1.18, 0.74], [0.24, 0.17, 0.07], LAMP);
  upper.box([0.5, 1.4, 0.3], [0.6, 0.06, 0.56], STEEL, { round: 0.02 });
  stack(upper, u, 0.7, 1.55, -1.0);
  cab(upper, 'excavator', [-0.42, 1.38, -0.28], 0.9, hue);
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
    '#e0a008',
  );
  for (const side of SIDES) tool.rod([side * 0.3, 0.1, 0.62], [side * 0.3, 1.5, 1.42], 0.1, PALE);
  for (const side of SIDES) {
    tool.rod([side * 0.3, 0.1, 0.62], [side * 0.3, 0.86, 1.05], 0.14, INK);
    hazard(tool, [side * 0.225, 1.72, 0.92], [side * 0.225, 2.2, 1.7], 6, [0.03, 0.17, 0.14]);
    tool.rod([side * 0.05, 0.02, 0], [side * 0.34, 0.02, 0], 0.2, GOLD);
  }
  tool.rod([0, 2.6, 1.5], [0, 2.72, 2.3], 0.13, INK);
  tool.rod([0, 2.72, 2.2], [0, 1.3, 3.5], 0.075, PALE);
  tool.rod([-0.34, 2.3, 2.04], [0.34, 2.3, 2.04], 0.24, INK);
  tool.rod([-0.38, 2.3, 2.04], [0.38, 2.3, 2.04], 0.12, GOLD);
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
  for (const side of SIDES)
    tool.box([side * (width / 2 + 0.01), 0.42, 3.4], [0.05, 0.24, 0.36], GOLD, { round: 0.02 });
  if (u.attack >= 4)
    for (const x of [-0.4, 0, 0.4]) tool.box([x, 0.5, 3.7], [0.16, 0.9, 0.12], RED, { rx: -0.2 });
  if (u.attack >= 5) {
    // The thumb that closes over the bucket.
    for (const side of SIDES)
      tool.rod([side * 0.34, 1.34, 3.02], [side * 0.34, 0.5, 2.4], 0.12, RED, 0.06);
    tool.rod([-0.4, 1.3, 3.04], [0.4, 1.3, 3.04], 0.13, INK);
  }
  if (u.unique >= 4) tool.rod([-0.5, 1.6, 3.3], [0.5, 1.6, 3.3], 0.2, CYAN);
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
  hazard(upper, [-0.86, 1.5, -1.685], [0.86, 1.5, -1.685], 8, [0.18, 0.22, 0.04]);
  for (const side of SIDES) upper.box([side * 0.66, 1.2, 0.74], [0.24, 0.17, 0.07], LAMP);
  upper.box([0.46, 1.42, -0.72], [0.74, 0.2, 0.7], hue);
  louvres(upper, [0.46, 1.53, -0.72], [0.52, 0.46], { rx: -Math.PI / 2, count: 4 });
  stack(upper, u, 0.74, 1.36, -1.04);
  cab(upper, 'crane', [-0.42, 1.38, -0.36], 0.9, hue);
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
  for (const side of SIDES) {
    // Plates let into the boom, a ram under it and a pin at its foot.
    for (const s of [0.2, 0.32, 0.44, 0.56])
      tool.box(along(s, side * 0.31), [0.03, length * 0.07, 0.34], '#c8501c', { rx: lean });
    for (const s of [0.72, 0.82, 0.92])
      tool.box(along(s, side * 0.21), [0.03, length * 0.055, 0.24], '#e5a82c', { rx: lean });
    tool.rod([side * 0.24, 0.0, 0.5], along(0.4, side * 0.24, 0.46), 0.1, PALE);
    tool.rod([side * 0.24, 0.0, 0.5], along(0.2, side * 0.24, 0.6), 0.14, INK);
    tool.rod([side * 0.36, 0.06, 0], [side * 0.46, 0.06, 0], 0.2, GOLD);
  }
  tool.box(along(0.64, 0, -0.02), [0.75, 0.09, 0.73], GOLD, { rx: lean });
  tool.rod([-0.36, HEAD[1], HEAD[2]], [0.36, HEAD[1], HEAD[2]], 0.36, INK);
  tool.rod([-0.42, HEAD[1], HEAD[2]], [0.42, HEAD[1], HEAD[2]], 0.14, GOLD);
  tool.rod([-0.42, 1.62, -0.4], [0.42, 1.62, -0.4], 0.28, INK);
  for (const x of [-0.24, -0.08, 0.08, 0.24])
    tool.rod([x - 0.05, 1.62, -0.4], [x + 0.05, 1.62, -0.4], 0.32, STEEL);
  for (const side of SIDES)
    tool.rod([side * 0.38, 1.62, -0.4], [side * 0.45, 1.62, -0.4], 0.4, u.speed ? YELLOW : GOLD);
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
  for (const side of SIDES) load.rod([side * 0.36, -3.4, 0], [side * 0.42, -3.4, 0], 0.17, INK);
  for (const z of [-0.255, 0.255])
    for (const x of [-0.18, 0.06, 0.3])
      load.box([x - 0.06, -3.45, z], [0.1, 0.44, 0.03], INK, { rz: -0.45, round: 0.01 });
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
  louvres(base, [0, 1.36, 0.66], [0.8, 0.72], { rx: -Math.PI / 2, count: 5 });
  for (const side of SIDES) {
    louvres(base, [side * 0.61, 1.06, 0.6], [0.04, 0.3], { count: 2 });
    base.box([side * 0.44, 1.36, 0.66], [0.08, 0.05, 1.1], CREAM, { round: 0.015 });
    base.box([side * 0.72, 1.28, -0.42], [0.26, 0.05, 0.7], STEEL, { round: 0.02 });
  }
  stack(base, u, 0.46, 1.3, 0.14);
  // The ripper at the back.
  base.box([0, 0.86, -1.32], [1.3, 0.24, 0.3], INK);
  for (const x of [-0.42, 0, 0.42])
    base.box([x, 0.55, -1.42], [0.13, 0.62, 0.17], STEEL, { rx: 0.25 });
  base.box([0, 1.04, -0.5], [1.76, 0.44, 1.2], hue);
  cab(base, 'bulldozer', [0, 1.33, -0.46], 1.2, hue);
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
  hazard(tool, [-wide * 0.9, 0.73 + tall, 0.12], [wide * 0.9, 0.73 + tall, 0.12], 12, [
    wide * 0.15,
    0.03,
    0.26,
  ]);
  for (const side of SIDES) {
    tool.rod([side * 0.52, 0.42, -0.24], [side * 0.5, 0.62, -0.95], 0.08, PALE);
    tool.rod([side * 0.52, 0.52, -0.6], [side * 0.5, 0.64, -1.05], 0.12, INK);
    if (u.traction >= 3) tool.box([side * wide * 0.62, 0.86 + tall, 0.02], [0.5, 0.2, 0.36], hue);
  }
  for (let i = 0; i < 6; i++)
    tool.rod(
      [(i - 2.5) * wide * 0.33, -0.5, 0.52],
      [(i - 2.5) * wide * 0.33, -0.48, 0.6],
      0.06,
      PALE,
      0.06,
      8,
    );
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
  if (u.attack >= 3)
    for (let i = 0; i < 7; i++)
      tool.rod(
        [(i - 3) * wide * 0.29, -0.5, 0.5],
        [(i - 3) * wide * 0.29, -0.52, 0.98],
        0.1,
        CREAM,
        0.02,
        8,
      );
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
  const { wheel, axle } = wheels(base, 'mixer', hue, u);
  fenders(base, 'mixer', hue);
  base.box([0, 0.98, 1.08], [1.46, 0.62, 1.16], hue);
  louvres(base, [0, 0.95, 1.67], [0.86, 0.38], { count: 4, hue: PALE });
  for (const side of SIDES) {
    base.box([side * 0.62, 0.95, 1.66], [0.22, 0.24, 0.1], LAMP);
    base.box([side * 0.8, 1.0, -0.2], [0.24, 0.42, 0.56], INK);
    base.box([side * 0.81, 1.36, -0.7], [0.08, 0.1, 1.9], hue, { round: 0.03 });
  }
  hazard(base, [-0.76, 1.16, -1.69], [0.76, 1.16, -1.69], 8, [0.15, 0.2, 0.05]);
  stack(base, u, 0.74, 1.3, 0.36);
  base.box([0, 0.66, 1.68], [1.76, 0.22, 0.22], INK);
  base.box([0, 1.24, -0.62], [1.6, 0.26, 2.1], STEEL);
  cab(base, 'mixer', [0, 1.2, 1.06], 1.28, hue, 0.84);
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
  tool.rod([0, 0.28, 0], [0, 0.46, 0], 0.22, hue, 0.34);
  tool.rod([0, 0.44, 0], [0, 0.5, 0], 0.37, INK);
  tool.rod([0, 0.48, 0], [0, 0.53, 0], 0.29, '#c4c0b4');
  if (u.unique >= 3) tool.box([0, 0.34, 0.42], [0.6, 0.16, 0.36], CYAN);
  for (const side of SIDES) {
    tool.rod([side * 0.38, 0, 0.1], [side * 0.48, 0, 0.1], 0.2, INK);
    tool.rod([side * 0.44, 0, 0.1], [side * 0.5, 0, 0.1], 0.12, GOLD);
    if (u.attack >= 3) tool.rod([side * 0.36, 0.3, 0.1], [side * 0.36, 0.3, 1.0], 0.12, RED, 0.14);
    if (u.unique >= 5) tool.rod([side * 0.56, 0.1, -0.5], [side * 0.56, 0.1, 0.3], 0.2, CYAN);
  }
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
