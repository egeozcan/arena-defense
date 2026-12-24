import { Euler, Group, MathUtils, Quaternion, Vector3 } from 'three';
import type { VehicleKind } from '../sim/data';
import {
  CHROME,
  CockpitKit,
  CREAM,
  type Finish,
  GOLD,
  GREY,
  INK,
  LAMP,
  LEATHER,
  NIGHT,
  RED,
  RUBBER,
  SATIN,
  seen,
  SILVER,
  STEEL,
} from './cockpit-kit';
import type { Vec } from './vehicle-parts';

// What the driver holds. Wheels steer with a wheel, tracks with two levers, and either way it
// is a duck that does it. Built in the view frame: x to the left, y up, z ahead.

const DOWN = '#f2a200',
  SHINGLES = ['#ffd034', '#ffb90a', '#ffa200'],
  /** Feathers are neither lacquer nor padding, and the roof keeps the sun off them. */
  PLUMAGE: Finish = [0.77, 0, 0.09],
  CLOTH: Finish = [0.92, 0, 0.03],
  GLOVE = '#ead2a4',
  PATCH = '#b9844c',
  CLEFT = '#7d5a36',
  /** Gloves are held in the light, and shine through a little as skin does. */
  WORN: Finish = [0.57, 0, 0.05];

/** What the driver wears: the cloth, its turned up cuff and a band sewn round it. */
type Sleeve = [cloth: string, cuff: string, band: string];
const SLEEVES: Record<VehicleKind, Sleeve> = {
  harvester: ['#3f6da6', '#86aed8', '#e8bb62'],
  sprayer: ['#f0ead8', '#4fae4a', '#4fae4a'],
  excavator: ['#ff6a1f', '#ff8a45', '#e4ecec'],
  crane: ['#2f8f9a', '#e9f3ee', '#ffc53d'],
  baler: ['#c23a33', '#e8d9bd', '#5b1f24'],
  blower: ['#6d4a34', '#e9dcc4', '#4c3226'],
  bulldozer: ['#35588c', '#5f8cc4', '#ff7a2a'],
  mixer: ['#dfe6ea', '#f07a2c', '#f07a2c'],
};

/** Where the hands are and what they do, from full left or back (-1) to full right or ahead (1). */
export interface Hold {
  steer: number;
  throttle: number;
}
export interface Controls {
  root: Group;
  move: (hold: Hold) => void;
}

/** A hand in the frame of the grip it holds: the grip runs along x, the arm comes from `elbow`. */
interface Hand {
  elbow: Vec;
  /** Radius of what it holds. */
  grip: number;
  /** The side the thumb is on, along the grip. */
  thumb: number;
  /** How fast the grip falls away to both sides, if it is the rim of a wheel. */
  bend?: number;
  sleeve: Sleeve;
  /** Colour of the trim round its cuff. */
  guard: string;
}

/** A sleeve that ends in a ruff of feathers, and a padded work glove that holds on to something. */
function gloved(kit: CockpitKit, hand: Hand) {
  const { elbow, grip, sleeve, guard } = hand,
    wrist = new Vector3(0, -0.026, -grip - 0.024),
    arm = new Vector3(...elbow).sub(wrist),
    along = arm.clone().normalize(),
    facing = new Vector3(0, 0, -1).addScaledVector(along, along.z).normalize(),
    across = new Vector3().crossVectors(along, facing);
  /** A point down the arm, to the side and out of its back. */
  const spot = (down: number, side: number, out: number) =>
    wrist
      .clone()
      .addScaledVector(along, down)
      .addScaledVector(across, side)
      .addScaledVector(facing, out)
      .toArray() as Vec;
  glove(kit, spot, hand);
  const upright = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along),
  );
  cuffs(kit, wrist, along, arm.length(), upright, sleeve, guard);
}

type Spot = (down: number, side: number, out: number) => Vec;

/** How far apart two fingers lie on the grip. */
const FINGER = 0.0365;
/** The back of the glove from the knuckles to the wrist: how far down, how wide and how thick. */
const BACK = [
  [-0.022, 0.022, 0.004],
  [-0.019, 0.04, 0.0125],
  [-0.01, 0.0515, 0.0205],
  [0.004, 0.0555, 0.0265],
  [0.019, 0.0535, 0.0295],
  [0.034, 0.047, 0.0298],
  [0.047, 0.041, 0.029],
  [0.058, 0.037, 0.0285],
];

/**
 * The glove of a duck in a cartoon: a stuffed hand whose three fat fingers leave the knuckles one
 * by one, go over the grip and hold it from the far side, while the thumb lies along the near one.
 * A patch of darker hide is sewn on where the work rubs.
 */
function glove(kit: CockpitKit, spot: Spot, { grip, thumb, bend = 0 }: Hand) {
  // The back of the hand: a cushion that ends at the knuckles and is narrow at the wrist.
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.88,
    steps = 40;
  kit.skin(
    BACK.map(([down, wide, thick]) =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const a = (i / steps) * Math.PI * 2;
        return spot(down, round(Math.cos(a)) * wide, round(Math.sin(a)) * thick);
      }),
    ),
    GLOVE,
    WORN,
    true,
  );
  /** A point on that cushion, or a little above it. */
  const upon = (down: number, side: number, over: number) => {
    const n = Math.max(
        1,
        BACK.findIndex(([d]) => d >= down),
      ),
      [low, high] = [BACK[n - 1], BACK[n]],
      t = (down - low[0]) / (high[0] - low[0]),
      wide = low[1] + (high[1] - low[1]) * t,
      thick = low[2] + (high[2] - low[2]) * t,
      cos = (Math.abs(side) / wide) ** (1 / 0.88);
    return spot(down, side, Math.sqrt(Math.max(0, 1 - cos * cos)) ** 0.88 * thick + over);
  };
  // The patch: a round-cornered square, a little narrower toward the wrist, with a sewn hem.
  const hem = (a: number, size: number): [number, number] => {
    const corner = (v: number) => Math.sign(v) * Math.abs(v) ** 0.5,
      down = 0.029 + corner(Math.sin(a)) * 0.0165 * size;
    return [down, corner(Math.cos(a)) * (0.036 - (down - 0.012) * 0.25) * size];
  };
  const outline = (size: number, over: number) =>
    Array.from({ length: steps + 1 }, (_, i) =>
      upon(...hem((i / steps) * Math.PI * 2, size), over),
    );
  kit.skin(
    [
      outline(1.01, -0.002),
      outline(1, 0.0016),
      outline(0.94, 0.0027),
      outline(0.6, 0.0029),
      outline(0.05, 0.003),
    ],
    PATCH,
    LEATHER,
  );
  for (let i = 0; i < 22; i++)
    kit.bar(
      upon(...hem(((i + 0.2) / 22) * Math.PI * 2, 0.85), 0.0029),
      upon(...hem(((i + 0.8) / 22) * Math.PI * 2, 0.85), 0.0029),
      0.0011,
      CREAM,
      WORN,
      0.0011,
      6,
    );
  // Around the grip, by angle: from behind it over the top and down on the far side.
  const curl = (x: number, degrees: number, off: number): Vec => {
    const a = (degrees * Math.PI) / 180,
      r = grip + off;
    return [x, Math.sin(a) * r - bend * x * x, -Math.cos(a) * r];
  };
  for (const i of [-1, 0, 1]) {
    const x = i * FINGER,
      far = i ? 0 : 0.004;
    // Fuller over the knuckle and at the tip than at the joint between them.
    kit.limb(
      [
        spot(0.016, i * 0.031, 0.008),
        spot(-0.006 - far, i * 0.035, 0.0185),
        curl(x, 34, 0.0265 + far),
        curl(x, 78, 0.0195 + far * 0.6),
        curl(x, 124, 0.0158),
        curl(x, 176, 0.0155),
      ],
      (t) => 0.0172 + 0.0016 * Math.cos((t - 0.24) * Math.PI * 4),
      GLOVE,
      WORN,
      [1, 0, 0],
    );
  }
  // It is dark where two fingers part.
  for (const i of [-0.5, 0.5])
    kit.limb(
      [
        spot(0.014, i * 0.031, 0.013),
        spot(-0.008, i * 0.0345, 0.0235),
        curl(i * FINGER, 34, 0.0245),
        curl(i * FINGER, 78, 0.018),
        curl(i * FINGER, 124, 0.013),
        curl(i * FINGER, 160, 0.012),
      ],
      (t) => 0.0032 + 0.003 * Math.min(1, t * 4),
      CLEFT,
      WORN,
    );
  // The thumb leaves the wrist on its side and lies along the grip, its tip pressed on it.
  const along = (x: number, y: number, z: number): Vec => [thumb * x, y - bend * x * x, -grip - z];
  kit.limb(
    [
      along(0.026, -0.05, 0.016),
      along(0.052, -0.034, 0.022),
      along(0.073, -0.012, 0.0195),
      along(0.093, 0.003, 0.0135),
      along(0.111, 0.008, 0.0105),
    ],
    (t) => 0.0202 - 0.0026 * t + 0.001 * Math.cos((t - 0.45) * Math.PI * 4),
    GLOVE,
    WORN,
    [0.45, 0, 0],
  );
}

function cuffs(
  kit: CockpitKit,
  wrist: Vector3,
  along: Vector3,
  length: number,
  upright: Euler,
  [cloth, cuff, band]: Sleeve,
  trim: string,
) {
  const at = (down: number) => wrist.clone().addScaledVector(along, down).toArray() as Vec,
    rot: Vec = [upright.x, upright.y, upright.z];
  // The glove opens into a stiff cuff with a fat hem in the colour of the machine.
  kit.turned(
    [
      [0.03, 0.036],
      [0.037, 0.04],
      [0.0385, 0.047],
      [0.044, 0.06],
      [0.052, 0.078],
      [0.05, 0.082],
      [0.034, 0.07],
    ],
    at(0),
    GLOVE,
    { rot, finish: WORN },
  );
  kit.turned(
    [
      [0.044, 0.07],
      [0.0545, 0.0715],
      [0.0585, 0.076],
      [0.0595, 0.082],
      [0.058, 0.088],
      [0.0535, 0.0915],
      [0.044, 0.091],
    ],
    at(0),
    trim,
    { rot, finish: SATIN },
  );
  // Feathers stick out between the glove and the sleeve, one ring over the other.
  kit.bar(at(0.05), at(length), 0.032, DOWN, PLUMAGE, 0.05, 20);
  kit.at(at(0), rot, () => {
    for (let ring = 0; ring < 3; ring++)
      for (let i = 0; i < 13; i++) {
        const a = ((i + ring * 0.5) / 13) * Math.PI * 2,
          r = 0.047 + (ring % 2) * 0.004;
        kit.ball(
          0.013,
          [Math.cos(a) * r, 0.099 + ring * 0.012, Math.sin(a) * r],
          SHINGLES[(ring + i) % 3],
          { rot: [Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5], finish: PLUMAGE },
          [0.78, 1.5, 0.78],
        );
      }
  });
  const start = 0.122,
    long = length - start;
  if (long < 0.03) return;
  // The sleeve is rolled up to the elbow and falls into folds behind its cuff.
  const worn = { rot, finish: CLOTH };
  const folds: [number, number][] = [[0.044, 0.004]];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    folds.push([0.058 + 0.02 * t + 0.0026 * Math.sin(i * 1.9), 0.004 + t * long * 0.9]);
  }
  kit.turned(folds, at(start), cloth, worn);
  const turned = (y: number, r: number, wide: number, hue: string) =>
    kit.turned(
      [
        [r - 0.012, y],
        [r - 0.002, y + 0.001],
        [r, y + wide * 0.25],
        [r, y + wide * 0.75],
        [r - 0.002, y + wide - 0.001],
        [r - 0.012, y + wide],
      ],
      at(start),
      hue,
      worn,
    );
  turned(-0.004, 0.0655, 0.034, cuff);
  turned(0.054, 0.0645, 0.017, band);
}

/** The hand at a grip that is turned by `lean` around z; its elbow is given in the outer frame. */
function hold(kit: CockpitKit, at: Vec, lean: number, hand: Hand) {
  const elbow = new Vector3(...hand.elbow)
    .sub(new Vector3(...at))
    .applyAxisAngle(new Vector3(0, 0, 1), -lean)
    .toArray();
  kit.at(at, [0, 0, lean], () => gloved(kit, { ...hand, elbow }));
}

const HUB = seen(0.5, 1.085, 0.57),
  LEAN = 0.52,
  RIM = 0.222;

function steeringWheel(kind: VehicleKind, paint: string): Controls {
  const root = new Group(),
    kit = new CockpitKit(kind);
  kit.ring(RIM, 0.0155, [0, 0, 0], INK, { finish: SATIN });
  // Leather sewn round the rim where it is held, between two painted bands.
  for (const s of [-1, 1]) {
    const from = Math.PI / 2 + s * 0.8 - 0.42;
    kit.ring(RIM, 0.0182, [0, 0, 0], '#4b3426', { rot: [0, 0, from], finish: LEATHER }, 0.84);
    for (const a of [from, from + 0.84])
      kit.at([0, 0, 0], [0, 0, a], () =>
        kit.at([RIM, 0, 0], [0, 0, 0], () =>
          kit.turned(
            [
              [0.0165, -0.006],
              [0.0208, -0.005],
              [0.0208, 0.005],
              [0.0165, 0.006],
            ],
            [0, 0, 0],
            paint,
          ),
        ),
      );
  }
  // Pressed spokes with holes in them, and the crew's mark on the horn.
  for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2])
    kit.at([0, 0, 0], [0, 0, a], () => {
      kit.block(
        [RIM - 0.05, 0.034, 0.012],
        [RIM * 0.6, 0, 0.012],
        SILVER,
        { finish: STEEL },
        0.005,
      );
      for (let i = 0; i < 3; i++)
        kit.ring(0.0085 - i * 0.001, 0.0024, [0.098 + i * 0.034, 0, 0.0055], GREY, {
          finish: CHROME,
        });
    });
  kit.turned(
    [
      [0, -0.03],
      [0.05, -0.024],
      [0.064, -0.008],
      [0.066, 0.02],
      [0, 0.03],
    ],
    [0, 0, 0],
    INK,
    { rot: [Math.PI / 2, 0, 0], finish: SATIN },
    36,
  );
  kit.disc('sticker', 0.043, [0, 0, -0.0315]);
  kit.ring(0.046, 0.004, [0, 0, -0.027], SILVER, { finish: CHROME });
  kit.bar([0, 0, 0.02], [0, -0.02, 0.3], 0.03, INK, SATIN);
  for (const s of [-1, 1])
    hold(kit, [-s * Math.sin(0.86) * RIM, Math.cos(0.86) * RIM, 0], s * 0.86, {
      elbow: [-s * 0.34, -0.16, -0.2],
      grip: 0.0182,
      thumb: s,
      bend: 0.5 / RIM,
      sleeve: SLEEVES[kind],
      guard: paint,
    });
  const wheel = new Group(),
    turn = new Group();
  wheel.position.set(...HUB);
  wheel.rotation.x = LEAN;
  turn.add(kit.build());
  wheel.add(turn);
  root.add(wheel);
  return { root, move: ({ steer }) => void (turn.rotation.z = steer * 0.62) };
}

/** Two levers in rubber boots, one for each track, with a thumb button on top. */
function trackLevers(kind: VehicleKind, paint: string): Controls {
  const root = new Group();
  const levers = [-1, 1].map((s) => {
    const kit = new CockpitKit(kind),
      lever = new Group();
    const boot: [number, number][] = [[0, -0.05]];
    for (let i = 0; i < 5; i++)
      boot.push([0.062 - i * 0.0085, -0.05 + i * 0.022], [0.05 - i * 0.0075, -0.04 + i * 0.022]);
    boot.push([0, 0.06]);
    kit.turned(boot, [0, 0, 0], NIGHT, { finish: RUBBER });
    kit.bar([0, 0, 0], [0, 0.15, 0], 0.0115, SILVER, CHROME);
    // A moulded grip with a painted cap.
    kit.turned(
      [
        [0, 0.112],
        [0.019, 0.114],
        [0.024, 0.128],
        [0.0205, 0.15],
        [0.0225, 0.176],
        [0.028, 0.206],
        [0.03, 0.228],
        [0, 0.23],
      ],
      [0, 0, 0],
      INK,
      { finish: SATIN },
    );
    kit.turned(
      [
        [0.0305, 0.224],
        [0.032, 0.23],
        [0.0285, 0.241],
        [0.013, 0.247],
        [0, 0.248],
      ],
      [0, 0, 0],
      paint,
    );
    // A ball crowns it, where the thumb can lie against it.
    kit.turned(
      [
        [0.0135, 0.24],
        [0.0185, 0.243],
        [0.0185, 0.25],
        [0.0135, 0.254],
      ],
      [0, 0, 0],
      SILVER,
      { finish: CHROME },
    );
    kit.ball(0.0315, [0, 0.279, 0], s < 0 ? RED : '#27a572');
    // The grip stands up, so the hand lies on its side around it.
    hold(kit, [0, 0.168, -0.002], s * 1.2, {
      elbow: [s * 0.13, -0.13, -0.17],
      grip: 0.022,
      thumb: s,
      sleeve: SLEEVES[kind],
      guard: paint,
    });
    lever.position.set(...seen(0.5 - s * 0.128, 1.06, 0.6));
    lever.rotation.order = 'YXZ';
    lever.add(kit.build());
    root.add(lever);
    return { lever, s };
  });
  return {
    root,
    move: ({ steer, throttle }) => {
      for (const { lever, s } of levers) {
        // A turn pushes one ahead and pulls the other back.
        const push = Math.max(-1, Math.min(1, throttle * 0.7 + steer * s * 0.75));
        lever.rotation.set(0.16 + push * 0.24, 0, s * 0.1);
      }
    },
  };
}

export const buildControls = (kind: VehicleKind, paint: string): Controls =>
  kind === 'excavator' || kind === 'crane' || kind === 'bulldozer'
    ? trackLevers(kind, paint)
    : steeringWheel(kind, paint);

/** A slot plate with a lever in it, its knob pushed most of the way up. */
function quadrant(kit: CockpitKit, knob: string, marks: string[]) {
  kit.block([0.062, 0.098, 0.014], [0, 0, 0.006], SILVER, { finish: STEEL }, 0.006);
  kit.block([0.011, 0.078, 0.012], [-0.008, 0, 0.0005], NIGHT, { finish: RUBBER }, 0.005);
  marks.forEach((hue, i) =>
    kit.block(
      [0.015, 0.0075, 0.004],
      [0.0145, 0.03 - (i * 0.06) / (marks.length - 1), -0.001],
      hue,
      {
        finish: LAMP,
      },
    ),
  );
  kit.bar([-0.008, -0.004, 0.004], [-0.008, 0.026, -0.05], 0.0048, SILVER, CHROME);
  kit.ball(0.0165, [-0.008, 0.03, -0.056], knob);
}

/** Water, milk or air in a glass tube, between two brass caps. */
function tube(kit: CockpitKit, x: number, hue: string, full: number) {
  kit.block([0.03, 0.108, 0.01], [x, 0, 0.012], INK, { finish: SATIN }, 0.004);
  kit.bar([x, -0.044, -0.002], [x, -0.044 + 0.088 * full, -0.002], 0.0082, hue, LAMP);
  kit.bar([x, -0.044, -0.001], [x, 0.044, -0.001], 0.0074, '#dff2f4', CHROME);
  for (const y of [-0.047, 0.047])
    kit.bar([x, y - 0.007, -0.002], [x, y + 0.007, -0.002], 0.0125, GOLD, STEEL);
  for (let i = 0; i < 5; i++)
    kit.block([0.007, 0.0022, 0.003], [x - 0.013, -0.03 + i * 0.015, 0.0065], CREAM);
}

/** The one instrument that no other crew has. It faces the driver and is a hand wide. */
export function buildSignature(kit: CockpitKit, kind: VehicleKind, paint: string) {
  if (kind === 'harvester') quadrant(kit, RED, ['#57dba0', '#ffc53d', '#f2553c']);
  else if (kind === 'baler') {
    // A counter for bales, wheel by wheel, under a spool of twine.
    kit.block([0.092, 0.044, 0.02], [0, -0.024, 0.008], INK, { finish: SATIN }, 0.007);
    for (let i = 0; i < 3; i++) {
      kit.bar(
        [-0.038 + i * 0.026, -0.024, 0.006],
        [-0.014 + i * 0.026, -0.024, 0.006],
        0.0175,
        CREAM,
      );
      kit.block([0.004, 0.017, 0.002], [-0.026 + i * 0.026, -0.024, -0.0125], NIGHT);
      if (i) kit.block([0.012, 0.0036, 0.002], [-0.026 + i * 0.026, -0.0165, -0.0122], NIGHT);
    }
    kit.bar([-0.036, 0.026, 0.004], [0.036, 0.026, 0.004], 0.02, '#e9a54a', RUBBER);
    for (let i = 0; i < 7; i++)
      kit.at([-0.024 + i * 0.008, 0.026, 0.004], [0, Math.PI / 2, 0], () =>
        kit.ring(0.0202, 0.0032, [0, 0, 0], i % 2 ? '#f4bd63' : '#d98f36', { finish: RUBBER }),
      );
    for (const s of [-1, 1])
      kit.bar([s * 0.034, 0.026, 0.004], [s * 0.041, 0.026, 0.004], 0.027, paint);
  } else if (kind === 'sprayer') {
    tube(kit, 0.026, '#58d66a', 0.72);
    // The valve beside the tube: a small red handwheel.
    kit.bar([-0.022, 0, 0.02], [-0.022, 0, -0.024], 0.0055, SILVER, CHROME);
    kit.ring(0.026, 0.0058, [-0.022, 0, -0.024], RED);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.4;
      kit.bar(
        [-0.022, 0, -0.024],
        [-0.022 + Math.cos(a) * 0.025, Math.sin(a) * 0.025, -0.024],
        0.0034,
        RED,
        undefined,
        0.0034,
        8,
      );
    }
    kit.ball(0.0075, [-0.022, 0, -0.027], SILVER, { finish: CHROME });
  } else if (kind === 'blower') {
    // The throttle of something that flew once: a slotted brass arc and two T handles.
    kit.block([0.094, 0.096, 0.012], [0, 0, 0.01], INK, { finish: SATIN }, 0.005);
    for (const [s, y] of [
      [-1, 0.028],
      [1, 0.012],
    ]) {
      const x = s * 0.021;
      kit.block([0.0095, 0.08, 0.006], [x, 0, 0.003], NIGHT, { finish: RUBBER }, 0.002);
      kit.block([0.0145, 0.086, 0.004], [x, 0, 0.0045], GOLD, { finish: STEEL }, 0.002);
      kit.bar([x, y - 0.02, 0.004], [x, y, -0.044], 0.0042, SILVER, CHROME);
      kit.bar([x - 0.019, y, -0.047], [x + 0.019, y, -0.047], 0.0098, s < 0 ? CREAM : RED);
    }
  } else if (kind === 'excavator') {
    // A ball in a bent glass tells whether it stands level.
    kit.block([0.104, 0.05, 0.016], [0, 0.012, 0.009], paint, {}, 0.007);
    kit.block([0.09, 0.03, 0.008], [0, 0.012, 0.0005], NIGHT, { finish: SATIN }, 0.003);
    kit.pipe(
      [
        [-0.038, 0.019, -0.004],
        [0, 0.007, -0.004],
        [0.038, 0.019, -0.004],
      ],
      0.0082,
      '#cfe6c2',
      CHROME,
    );
    kit.ball(0.0092, [0.006, 0.0078, -0.007], NIGHT, { finish: CHROME });
    for (const x of [-0.013, 0.013]) kit.block([0.0024, 0.024, 0.004], [x, 0.011, -0.0115], RED);
    for (let i = 0; i < 3; i++)
      kit.ball(0.009, [-0.03 + i * 0.03, -0.034, 0.002], ['#57dba0', '#ffc53d', '#f2553c'][i], {
        finish: LAMP,
      });
  } else if (kind === 'crane') {
    // How much of its strength the load takes, lamp by lamp.
    kit.block([0.108, 0.084, 0.016], [0, 0, 0.01], INK, { finish: SATIN }, 0.007);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.93 - i * 0.1433);
      kit.at([-Math.cos(a) * 0.041, Math.sin(a) * 0.041 - 0.018, 0.0005], [0, 0, a - 1.571], () =>
        kit.block(
          [0.012, 0.0165, 0.006],
          [0, 0, 0],
          i > 5 ? '#6d3a34' : i > 3 ? '#ffc53d' : '#57dba0',
          { finish: i > 5 ? SATIN : LAMP },
          0.002,
        ),
      );
    }
    kit.bar([0, -0.02, -0.003], [-0.012, 0.008, -0.003], 0.0026, CREAM, SATIN, 0.0014, 8);
    kit.ball(0.0085, [0, -0.02, -0.002], SILVER, { finish: CHROME });
  } else if (kind === 'bulldozer') quadrant(kit, '#ffd23f', [CREAM, CREAM, CREAM, CREAM]);
  else {
    tube(kit, 0.028, '#5fc6ea', 0.6);
    // The drum's speed: a fat knob with a pointer.
    kit.turned(
      [
        [0, 0.02],
        [0.034, 0.02],
        [0.034, 0.012],
        [0.025, 0.008],
        [0.0225, -0.018],
        [0.018, -0.022],
        [0, -0.022],
      ],
      [-0.02, 0, 0],
      INK,
      { rot: [Math.PI / 2, 0, 0], finish: SATIN },
      12,
    );
    kit.block([0.006, 0.026, 0.004], [-0.02, 0.006, -0.022], CREAM, { rot: [0, 0, 0] });
  }
}
